import { Pool } from "pg";
import { kinds, statuses } from "./admin-data.ts";
import { db } from "./db.ts";

const timeZone = "America/Sao_Paulo";
const timeOffset = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" });
const pageSize = 25;
const exportBatchSize = 500;

type ReportRow = {
  id: string;
  kind: string;
  status: string;
  created_at: string | Date;
  cursor_at: string;
  name: string | null;
  email: string | null;
  phone: string | null;
};

type Query = <T extends Record<string, unknown>>(sql: string, values: unknown[]) => Promise<{ rows: T[] }>;
type Filters = ReturnType<typeof reportFilters>;

const shared = globalThis as typeof globalThis & {
  daytradeReportPool?: Pool;
  daytradeReportPoolKey?: string;
};

export function reportPostgres(connectionString: string) {
  if (!/^postgres(?:ql)?:\/\//i.test(connectionString)) {
    throw new Error("Invalid admin report database scheme.");
  }
  const config = {
    connectionString,
    max: 4,
    connectionTimeoutMillis: 5_000,
    query_timeout: 15_000,
  };
  const key = JSON.stringify(config);
  const previous = shared.daytradeReportPool;
  // Next's development reload can preserve a pool built with old options.
  if (previous && !previous.ending && shared.daytradeReportPoolKey === key) return previous;

  const pool = new Pool(config);
  pool.on("error", () => console.error("[admin-report] Conexão ociosa ao PostgreSQL interrompida."));
  shared.daytradeReportPool = pool;
  shared.daytradeReportPoolKey = key;
  if (previous && !previous.ending) {
    void previous.end().catch(() => console.error("[admin-report] Falha ao encerrar o pool anterior."));
  }
  return pool;
}

function reportSource(): { query: Query; from: string; like: string; name: string } {
  const bankSchema = process.env.ADMIN_REPORT_SCHEMA?.trim();
  const connectionString = process.env.ADMIN_REPORT_DATABASE_URL?.trim();
  if (bankSchema || !connectionString) {
    return {
      query: db.query,
      from: `(SELECT id,kind,status,created_at,
        CAST(data->>'nome' AS text) AS name,CAST(data->>'email' AS text) AS email,
        CAST(data->>'telefone' AS text) AS phone FROM submissions)`,
      like: "LIKE",
      name: "Cadastros do site",
    };
  }

  const view = process.env.ADMIN_REPORT_VIEW?.trim() || "public.admin_submissions";
  if (!/^[a-z_][a-z0-9_]{0,62}\.[a-z_][a-z0-9_]{0,62}$/.test(view)) {
    throw new Error("Invalid admin report view name.");
  }
  const pool = reportPostgres(connectionString);
  return {
    query: pool.query.bind(pool),
    from: view.split(".").map(part => `"${part}"`).join("."),
    like: "ILIKE",
    name: "Banco PostgreSQL",
  };
}

function dateParam(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? "" : value;
}

function utcOffset(timestamp: number) {
  const offset = timeOffset.formatToParts(timestamp).find(part => part.type === "timeZoneName")?.value;
  const match = offset?.match(/^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return 0;
  const [, sign, hours, minutes, seconds = "0"] = match;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000;
}

function localDateBoundary(date: string, nextDay = false) {
  const midnight = Date.parse(`${date}T00:00:00Z`) + (nextDay ? 86_400_000 : 0);
  const candidate = midnight - utcOffset(midnight);
  // Brasília's historical midnight DST transitions can skip or delay midnight.
  return new Date(Math.max(candidate, midnight - utcOffset(candidate))).toISOString();
}

export function reportFilters(params: Record<string, string | string[] | undefined> | URLSearchParams) {
  function read(key: string) {
    const value = params instanceof URLSearchParams ? params.getAll(key) : params[key];
    if (Array.isArray(value)) return value.length === 1 ? value[0] : "";
    return value ?? "";
  }
  const tipo = read("tipo");
  const status = read("status");
  const inicio = read("inicio");
  const fim = read("fim");
  const from = dateParam(inicio);
  const to = dateParam(fim);

  return {
    tipo: Object.hasOwn(kinds, tipo) ? tipo : "",
    status: Object.hasOwn(statuses, status) ? status : "",
    busca: read("busca").trim().slice(0, 200),
    inicio: from,
    fim: to,
    periodError: Boolean((inicio && !from) || (fim && !to) || (from && to && from > to)),
  };
}

export function reportSearchParams(filters: Filters) {
  const { tipo, status, busca, inicio, fim } = filters;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ tipo, status, busca, inicio, fim })) {
    if (value) params.set(key, value);
  }
  return params;
}

function filteredReport(filters: Filters) {
  const source = reportSource();
  const values: unknown[] = [];
  const bind = (value: unknown) => `$${values.push(value)}`;
  const conditions: string[] = [];
  if (filters.tipo) conditions.push(`report.kind = ${bind(filters.tipo)}`);
  if (filters.status) conditions.push(`report.status = ${bind(filters.status)}`);
  if (filters.inicio) conditions.push(`report.created_at >= ${bind(localDateBoundary(filters.inicio))}`);
  if (filters.fim && filters.fim !== "9999-12-31") conditions.push(`report.created_at < ${bind(localDateBoundary(filters.fim, true))}`);
  if (filters.busca) {
    const pattern = bind(`%${filters.busca.replace(/[!%_]/g, "!$&")}%`);
    const fields = ["name", "email", "phone"].map(field => `report.${field} ${source.like} ${pattern} ESCAPE '!'`);
    conditions.push(`(${fields.join(" OR ")})`);
  }

  const from = `FROM ${source.from} AS report`;
  const where = (clauses: string[]) => clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  return {
    source: source.name,
    async counts() {
      const { rows } = await source.query<{ status: string; total: number | string }>(
        `SELECT status, count(*) AS total ${from} ${where(conditions)} GROUP BY status`, values,
      );
      return rows;
    },
    async rows(limit: number, offset = 0, after?: ReportRow) {
      const args = [...values];
      const clauses = [...conditions];
      const param = (value: unknown) => `$${args.push(value)}`;
      if (after) clauses.push(`(report.created_at,report.id) < (${param(after.cursor_at)},${param(after.id)})`);
      const { rows } = await source.query<ReportRow>(
        `SELECT id,kind,status,created_at,name,email,phone,CAST(created_at AS text) AS cursor_at
         ${from} ${where(clauses)} ORDER BY report.created_at DESC,report.id DESC LIMIT ${param(limit)} OFFSET ${param(offset)}`,
        args,
      );
      return rows;
    },
  };
}

export async function readAdminReport(filters: Filters, requestedPage: number) {
  const report = filteredReport(filters);
  const counts = await report.counts();
  const total = counts.reduce((sum, item) => sum + Number(item.total), 0);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const rows = total ? await report.rows(pageSize, (page - 1) * pageSize) : [];
  const countByStatus = new Map(counts.map(item => [item.status, Number(item.total)]));
  return { source: report.source, rows, total, page, pageCount, countByStatus };
}

function csvLine(values: (string | null)[]) {
  return values.map(value => {
    let cell = value ?? "";
    if (/^[\t\r\n]|^\s*[=+@\-＝＋＠－]/u.test(cell)) cell = `'${cell}`;
    return `"${cell.replaceAll('"', '""')}"`;
  }).join(";") + "\r\n";
}

export async function exportAdminReport(filters: Filters) {
  const report = filteredReport(filters);
  const encoder = new TextEncoder();
  let rows = await report.rows(exportBatchSize);

  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode("\uFEFF" + csvLine([
        "ID", "Nome", "E-mail", "Telefone", "Formulário", "Status", "Recebido em (UTC)",
      ])));
    },
    async pull(controller) {
      if (rows.length) {
        controller.enqueue(encoder.encode(rows.map(row => csvLine([
          row.id, row.name, row.email, row.phone,
          Object.hasOwn(kinds, row.kind) ? kinds[row.kind] : row.kind,
          Object.hasOwn(statuses, row.status) ? statuses[row.status] : row.status,
          new Date(row.created_at).toISOString(),
        ])).join("")));
      }
      if (rows.length < exportBatchSize) controller.close();
      else rows = await report.rows(exportBatchSize, 0, rows[rows.length - 1]);
    },
  });
}
