import { dateLabel } from "../../lib/admin-data.ts";
import { listBankCompanies, readBankCompany } from "../../lib/admin-bank-report.ts";
import styles from "../../app/admin/admin.module.css";
import { BankCompanySelect } from "./BankCompanySelect";
import { BankMovementCheck } from "./BankMovementCheck";
import { BankPrintButton } from "./BankPrintButton";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  useGrouping: "always",
});

function accountLabel({ instituicao, agencia, conta }: {
  instituicao: string | null; agencia: string | null; conta: string | null;
}) {
  return [instituicao, agencia && `Ag. ${agencia}`, conta].filter(Boolean).join(" · ") || "—";
}

function amountLabel(amount: string | null) {
  if (amount === null || !/^-?\d+(?:\.\d+)?$/.test(amount)) return "—";
  return brl.format(amount as `${number}`);
}

function movementAmountClass(amount: string | null) {
  const value = amount === null ? 0 : Number(amount);
  if (!Number.isFinite(value) || value === 0) return styles.bankAmount;
  return `${styles.bankAmount} ${value > 0 ? styles.bankCredit : styles.bankDebit}`;
}

function reportUnavailable(error: unknown) {
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    && /^[A-Z0-9_]{1,40}$/.test(error.code) ? error.code : "SEM_CODIGO";
  console.error("[admin-bank-report] Falha ao consultar dados bancários (%s).", code);
  return null;
}

export async function BankReport({ company }: { company: string }) {
  const companies = await listBankCompanies().catch(reportUnavailable);
  const selected = companies?.includes(company) ? company : "";
  const report = selected ? await readBankCompany(selected).catch(reportUnavailable) : null;
  const dates = report?.movements.flatMap(movement => movement.data ? [movement.data] : []) ?? [];
  const firstDate = dates.at(-1);
  const lastDate = dates[0];

  return (
    <>
      <div className={styles.bankScreenOnly}>
        <h1>Consulta de dados</h1>
        {companies?.length ? (
          <div className={styles.bankReportToolbar}>
            <BankCompanySelect companies={companies} company={selected} />
            {report && <BankPrintButton />}
          </div>
        ) : (
          <p className={companies ? styles.muted : styles.alert}>
            {companies ? "Nenhuma empresa com extratos." : "Não foi possível carregar as empresas."}
          </p>
        )}
      </div>
      {selected && !report && <p className={styles.alert} role="alert">Não foi possível consultar os dados desta empresa.</p>}
      {report && (
        <article className={styles.bankStatement}>
          <header className={styles.bankPrintHeading}>
            <h1>Extrato bancário</h1>
            <p><strong>{report.legalName}</strong></p>
            {firstDate && lastDate && (
              <p>Movimentações de {firstDate}{firstDate !== lastDate && ` a ${lastDate}`}</p>
            )}
          </header>
          <section className={styles.reportSection} aria-labelledby="bank-statements">
            <h2 id="bank-statements">Extratos</h2>
            <div className={styles.tableWrap}>
              <table className={styles.table} aria-labelledby="bank-statements">
                <thead>
                  <tr>
                    <th scope="col">Arquivo</th>
                    <th scope="col">Conta</th>
                    <th scope="col">Importado em</th>
                    <th scope="col" className={styles.bankAmount}>Saldo do extrato</th>
                  </tr>
                </thead>
                <tbody>
                  {report.statements.map(statement => (
                    <tr key={statement.id}>
                      <td>{statement.arquivo || "—"}</td>
                      <td>{accountLabel(statement)}</td>
                      <td>{statement.importado_em ? dateLabel(statement.importado_em) : "—"}</td>
                      <td className={`${styles.bankAmount} ${styles.bankBalance}`}>{amountLabel(statement.saldo)}</td>
                    </tr>
                  ))}
                  {!report.statements.length && <tr><td colSpan={4}>Nenhum extrato encontrado.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <section className={styles.reportSection} aria-labelledby="bank-movements">
            <h2 id="bank-movements">Movimentações</h2>
            <div className={styles.tableWrap}>
              <table className={`${styles.table} ${styles.bankMovementTable}`} aria-labelledby="bank-movements">
                <thead>
                  <tr>
                    <th scope="col">Data</th>
                    <th scope="col">ID da transação</th>
                    <th scope="col">Descrição</th>
                    <th scope="col">Conta</th>
                    <th scope="col" className={styles.bankAmount}>Valor</th>
                    <th scope="col" className={styles.bankScreenOnly}>Checada</th>
                  </tr>
                </thead>
                <tbody>
                  {report.movements.map(movement => (
                    <tr key={movement.id}>
                      <td>{movement.data || "—"}</td>
                      <td>{movement.transacao_id || "—"}</td>
                      <td>{movement.descricao || "—"}</td>
                      <td>{accountLabel(movement)}</td>
                      <td className={movementAmountClass(movement.valor)}>{amountLabel(movement.valor)}</td>
                      <td className={styles.bankScreenOnly}>
                        <BankMovementCheck id={movement.id} label={movement.transacao_id || movement.id} checked={movement.checked} />
                      </td>
                    </tr>
                  ))}
                  {!report.movements.length && (
                    <tr><td colSpan={5}>Nenhuma movimentação encontrada.</td><td className={styles.bankScreenOnly} /></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </article>
      )}
    </>
  );
}
