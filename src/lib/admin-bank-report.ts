import { createHash } from "node:crypto";
import { reportPostgres } from "./admin-report.ts";
import { db } from "./db.ts";

type BankAccount = {
  instituicao: string | null;
  agencia: string | null;
  conta: string | null;
};

type Statement = BankAccount & {
  id: string;
  arquivo: string | null;
  razao_social_truncada: boolean | null;
  importado_em: Date | null;
  saldo: string | null;
};

type Movement = BankAccount & {
  id: string;
  transacao_id: string | null;
  data: string | null;
  descricao: string | null;
  valor: string | null;
};

const companyName = "COALESCE(NULLIF(btrim(extrato.razao_social), ''), NULLIF(btrim(extrato.razao_social_pdf), ''))";

export function bankReportEnabled() {
  return Boolean(process.env.ADMIN_REPORT_SCHEMA?.trim() && process.env.ADMIN_REPORT_DATABASE_URL?.trim());
}

function bankSource() {
  const schema = process.env.ADMIN_REPORT_SCHEMA?.trim() || "";
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) throw new Error("Invalid bank report schema.");
  const connectionString = process.env.ADMIN_REPORT_DATABASE_URL?.trim() || "";
  const url = new URL(connectionString);
  const identity = [url.hostname.toLowerCase(), url.port || "5432", decodeURIComponent(url.pathname), schema];
  const key = createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  const pool = reportPostgres(connectionString);
  return { pool, schema: `"${schema}"`, key };
}

export async function listBankCompanies() {
  const { pool, schema } = bankSource();
  const { rows } = await pool.query<{ name: string }>(
    `SELECT DISTINCT ${companyName} AS name
     FROM ${schema}.extratos AS extrato
     WHERE ${companyName} IS NOT NULL`,
  );
  return rows.map(row => row.name).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export async function readBankCompany(company: string) {
  const { pool, schema, key } = bankSource();
  const [statements, movements] = await Promise.all([
    pool.query<Statement>(
      `SELECT id, arquivo, razao_social_truncada, importado_em, instituicao, agencia, conta, saldo::text
       FROM ${schema}.extratos AS extrato
       WHERE ${companyName} = $1
       ORDER BY importado_em DESC NULLS LAST, id DESC`,
      [company],
    ),
    pool.query<Movement>(
      `SELECT movimento.id, movimento.transacao_id, to_char(movimento.data, 'DD/MM/YYYY') AS data, movimento.descricao,
              movimento.instituicao, movimento.agencia, movimento.conta, movimento.valor::text
       FROM ${schema}.movimentacoes AS movimento
       WHERE EXISTS (
         SELECT 1 FROM ${schema}.extrato_movimentacoes AS vinculo
         JOIN ${schema}.extratos AS extrato ON extrato.id = vinculo.extrato_id
         WHERE vinculo.movimentacao_id = movimento.id AND ${companyName} = $1
       )
       ORDER BY movimento.data DESC NULLS LAST, movimento.id DESC`,
      [company],
    ),
  ]);
  const checks = await db.query<{ movement_id: string }>(
    `SELECT movement_id FROM bank_movement_checks
     WHERE bank_source=$1 AND movement_id IN (SELECT value FROM json_each($2))`,
    [key, movements.rows.map(movement => movement.id)],
  );
  const checked = new Set(checks.rows.map(row => row.movement_id));
  const prefix = company.replace(/(?:…|\.{3})$/, "").trim();
  const fullNames = new Set<string>();
  if (prefix) {
    for (const statement of statements.rows) {
      if (!statement.razao_social_truncada || !statement.arquivo) continue;
      const filename = statement.arquivo.split(/[\\/]/).at(-1) ?? "";
      const name = filename.match(/^(.+) - [\d.-]+\.pdf$/i)?.[1].trim();
      if (name && !/(?:…|\.{3})$/.test(name) && name.length > prefix.length
        && name.toUpperCase().startsWith(prefix.toUpperCase())) fullNames.add(name);
    }
  }
  return {
    legalName: fullNames.size === 1 ? [...fullNames][0] : company,
    statements: statements.rows,
    movements: movements.rows.map(movement => ({ ...movement, checked: checked.has(movement.id) })),
  };
}

export async function setBankMovementChecked(id: string, checked: boolean) {
  if (!/^(?:0|-?[1-9]\d{0,18})$/.test(id)) return false;
  const value = BigInt(id);
  if (BigInt.asIntN(64, value) !== value) return false;

  const { pool, schema, key } = bankSource();
  const movement = await pool.query(`SELECT 1 FROM ${schema}.movimentacoes WHERE id=$1`, [id]);
  if (!movement.rowCount) return false;

  if (checked) {
    await db.query(
      "INSERT INTO bank_movement_checks(bank_source,movement_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [key, id],
    );
  } else {
    await db.query("DELETE FROM bank_movement_checks WHERE bank_source=$1 AND movement_id=$2", [key, id]);
  }
  return true;
}
