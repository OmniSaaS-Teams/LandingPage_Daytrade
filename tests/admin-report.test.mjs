import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { Pool } from "pg";
import { databaseFixture } from "./helpers/database.mjs";
import { exportAdminReport, readAdminReport, reportFilters, reportPostgres } from "../src/lib/admin-report.ts";
import { readBankCompany, setBankMovementChecked } from "../src/lib/admin-bank-report.ts";
import { db } from "../src/lib/db.ts";

databaseFixture();
const originalUrl = process.env.ADMIN_REPORT_DATABASE_URL;
before(() => { delete process.env.ADMIN_REPORT_DATABASE_URL; });
after(() => {
  if (originalUrl !== undefined) process.env.ADMIN_REPORT_DATABASE_URL = originalUrl;
});

test("PostgreSQL replaces a pool kept by a development reload and reuses the current configuration", async t => {
  const url = "postgresql://test@localhost/report";
  const stale = new Pool({ connectionString: url, statement_timeout: 15_000 });
  globalThis.daytradeReportPool = stale;
  t.after(async () => {
    await globalThis.daytradeReportPool?.end();
    delete globalThis.daytradeReportPool;
    delete globalThis.daytradeReportPoolKey;
  });

  const current = reportPostgres(url);
  assert.notEqual(current, stale);
  assert.equal(stale.ending, true);
  assert.equal(current.options.statement_timeout, undefined);
  assert.equal(reportPostgres(url), current);

  const withNewCredentials = reportPostgres("postgresql://test:updated@localhost/report");
  assert.notEqual(withNewCredentials, current);
  assert.equal(current.ending, true);
});

test("movement checks survive reads and are isolated by bank source and movement", async t => {
  const originalSchema = process.env.ADMIN_REPORT_SCHEMA;
  process.env.ADMIN_REPORT_SCHEMA = "first_bank";
  process.env.ADMIN_REPORT_DATABASE_URL = "postgresql://test@localhost/report";
  t.after(async () => {
    if (originalSchema === undefined) delete process.env.ADMIN_REPORT_SCHEMA;
    else process.env.ADMIN_REPORT_SCHEMA = originalSchema;
    delete process.env.ADMIN_REPORT_DATABASE_URL;
    await globalThis.daytradeReportPool?.end();
    delete globalThis.daytradeReportPool;
    delete globalThis.daytradeReportPoolKey;
  });

  t.mock.method(Pool.prototype, "query", async (sql, values) => {
    if (sql.startsWith("SELECT 1")) return { rowCount: ["42", "43"].includes(values[0]) ? 1 : 0 };
    if (sql.includes("FROM") && sql.includes("AS movimento")) {
      return { rows: [{ id: "42", transacao_id: "duplicate" }, { id: "43", transacao_id: "duplicate" }] };
    }
    return { rows: [] };
  });

  const states = async () => (await readBankCompany("Empresa")).movements.map(row => row.checked);
  assert.deepEqual(await states(), [false, false]);
  assert.deepEqual(await Promise.all([setBankMovementChecked("42", true), setBankMovementChecked("42", true)]), [true, true]);
  assert.deepEqual(await states(), [true, false]);
  process.env.ADMIN_REPORT_SCHEMA = "second_bank";
  assert.deepEqual(await states(), [false, false]);
  process.env.ADMIN_REPORT_SCHEMA = "first_bank";
  assert.equal(await setBankMovementChecked("45", true), false);
  assert.equal(await setBankMovementChecked("9223372036854775808", true), false);
  assert.equal(await setBankMovementChecked("42", false), true);
  assert.deepEqual(await states(), [false, false]);
});

function addSubmission(id, name, date, kind = "partner", status = "novo") {
  return db.query(
    "INSERT INTO submissions(id,kind,status,created_at,data) VALUES($1,$2,$3,$4,$5)",
    [id, kind, status, date, { nome: name, email: "contato@example.test" }],
  );
}

test("table and CSV share filters, treating markup in search as text and including the entire local end date", async () => {
  await addSubmission("before", "CRÉDITO_10%", "2026-12-11T02:59:59.999Z");
  await addSubmission("start", "CRÉDITO_10%", "2026-12-11T03:00:00.000Z");
  await addSubmission("end", "CRÉDITO_10%", "2026-12-12T02:59:59.999Z");
  await addSubmission("after", "CRÉDITO_10%", "2026-12-12T03:00:00.000Z");
  await addSubmission("wildcard", "CRÉDITO.100", "2026-12-11T03:00:00.000Z");
  await addSubmission("kind", "CRÉDITO_10%", "2026-12-11T03:00:00.000Z", "lead");
  await addSubmission("status", "CRÉDITO_10%", "2026-12-11T03:00:00.000Z", "partner", "concluido");

  const filters = reportFilters(new URLSearchParams({
    tipo: "partner", status: "novo", busca: "crÉdito_10%", inicio: "2026-12-11", fim: "2026-12-11",
  }));
  const report = await readAdminReport(filters, 1);
  assert.equal(report.total, 2);
  assert.equal(report.countByStatus.get("novo"), 2);
  assert.deepEqual(report.rows.map(row => row.id), ["end", "start"]);

  const csv = await new Response(await exportAdminReport(filters)).text();
  assert.deepEqual(csv.trimEnd().split("\r\n").slice(1).map(line => line.split(";")[0]), ['"end"', '"start"']);
  assert.equal((await readAdminReport(reportFilters({ busca: "' OR 1=1 --" }), 1)).total, 0);
});

test("report rejects invalid calendar dates and honors a historical midnight DST change", async () => {
  assert.equal(reportFilters({ inicio: "2026-02-30" }).periodError, true);
  assert.equal(reportFilters({ inicio: "2026-12-12", fim: "2026-12-11" }).periodError, true);
  await addSubmission("before", "Anterior", "2018-11-04T02:59:59.999Z");
  await addSubmission("during", "No período", "2018-11-04T03:00:00.000Z");
  const report = await readAdminReport(reportFilters({ inicio: "2018-11-04", fim: "2018-11-04" }), 1);
  assert.deepEqual(report.rows.map(row => row.id), ["during"]);
});

test("CSV exports every page across batches with a shared timestamp and escapes spreadsheet cells", async () => {
  const date = "2026-12-11T17:00:00.000Z";
  await db.transaction(async tx => {
    for (let i = 0; i < 501; i++) {
      const id = String(i).padStart(3, "0");
      const name = i === 500 ? '=HYPERLINK("exemplo";"link")' : "Cadastro";
      await tx.query("INSERT INTO submissions(id,kind,created_at,data) VALUES($1,'lead',$2,$3)", [id, date, { nome: name }]);
    }
  });

  const filters = reportFilters({});
  const report = await readAdminReport(filters, 99);
  assert.equal(report.total, 501);
  assert.equal(report.page, 21);
  assert.deepEqual(report.rows.map(row => row.id), ["000"]);

  const bytes = new Uint8Array(await new Response(await exportAdminReport(filters)).arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [239, 187, 191]);
  const lines = new TextDecoder().decode(bytes).trimEnd().split("\r\n");
  assert.equal(lines.length, 502);
  assert.match(lines[1], /^"500";"'=HYPERLINK\(""exemplo"";""link""\)";/);
  assert.equal(new Set(lines.slice(1).map(line => line.split(";")[0])).size, 501);
  assert.match(lines.at(-1), /^"000";/);
});
