import Link from "next/link";
import { Suspense } from "react";
import { AdminShell } from "../../../components/admin/AdminShell";
import { BankReport } from "../../../components/admin/BankReport";
import { dateLabel, kinds, statuses } from "../../../lib/admin-data.ts";
import { readAdminReport, reportFilters, reportSearchParams } from "../../../lib/admin-report.ts";
import { bankReportEnabled } from "../../../lib/admin-bank-report.ts";
import { requireAdmin } from "../../../lib/auth.ts";
import styles from "../admin.module.css";

const number = new Intl.NumberFormat("pt-BR");
const reportPath = "/admin/dados";

async function DataReport({ searchParams }: PageProps<"/admin/dados">) {
  const admin = await requireAdmin();
  const params = await searchParams;
  if (bankReportEnabled()) {
    const company = typeof params.empresa === "string" ? params.empresa : "";
    return <AdminShell email={admin.email}><BankReport company={company} /></AdminShell>;
  }
  const requestedPage = typeof params.pagina === "string" ? Number(params.pagina) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const filters = reportFilters(params);
  const query = reportSearchParams(filters);
  const report = filters.periodError ? null : await readAdminReport(filters, page).catch(() => null);

  function pageHref(nextPage: number) {
    const nextParams = new URLSearchParams(query);
    if (nextPage > 1) nextParams.set("pagina", String(nextPage));
    return `${reportPath}?${nextParams}`;
  }

  return (
    <AdminShell email={admin.email}>
      <h1>Consulta de dados</h1>
      <p>Consulte cadastros por formulário, status e período ou busque por nome, e-mail ou telefone.</p>

      <div className={styles.toolbar}>
        <form action={reportPath} method="get" className={styles.accessFilters} key={query.toString()}>
          <label>
            Formulário
            <select name="tipo" defaultValue={filters.tipo}>
              <option value="">Todos os formulários</option>
              {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Status
            <select name="status" defaultValue={filters.status}>
              <option value="">Todos os status</option>
              {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            De
            <input type="date" name="inicio" defaultValue={filters.inicio} min="1000-01-01" max="9999-12-31" />
          </label>
          <label>
            Até
            <input type="date" name="fim" defaultValue={filters.fim} min="1000-01-01" max="9999-12-31" />
          </label>
          <label>
            Busca
            <input type="search" name="busca" defaultValue={filters.busca} maxLength={200} placeholder="Nome, e-mail ou telefone" />
          </label>
          <div className={styles.reportActions}>
            <button type="submit">Aplicar filtros</button>
            {query.size > 0 && <Link href={reportPath}>Limpar</Link>}
          </div>
        </form>
      </div>

      {filters.periodError && <p className={styles.alert} role="alert">Informe um período válido. A data inicial deve ser igual ou anterior à final.</p>}
      {!filters.periodError && !report && <p className={styles.alert} role="alert">Não foi possível consultar a fonte de dados. Confira a conexão do painel e tente novamente.</p>}

      {report && (
        <>
          <p className={styles.muted}>{report.source} · Horário de Brasília</p>
          <div className={styles.cards}>
            <div className={styles.card}><span>Cadastros no resultado</span><strong>{number.format(report.total)}</strong></div>
            {Object.entries(statuses).map(([status, label]) => (
              <div className={styles.card} key={status}>
                <span>{label}</span><strong>{number.format(report.countByStatus.get(status) ?? 0)}</strong>
              </div>
            ))}
          </div>

          <section className={styles.reportSection} aria-labelledby="report-results">
            <div className={styles.reportHeading}>
              <h2 id="report-results">Cadastros encontrados</h2>
              <a className={styles.button} href={`/api/admin/dados/exportar?${query}`}>Baixar CSV</a>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table} aria-labelledby="report-results">
                <thead>
                  <tr>
                    <th scope="col">Nome</th><th scope="col">E-mail</th><th scope="col">Telefone</th>
                    <th scope="col">Formulário</th><th scope="col">Status</th><th scope="col">Recebido em</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map(row => (
                    <tr key={row.id}>
                      <td>{row.name || "—"}</td><td>{row.email || "—"}</td><td>{row.phone || "—"}</td>
                      <td>{Object.hasOwn(kinds, row.kind) ? kinds[row.kind] : row.kind}</td>
                      <td>{Object.hasOwn(statuses, row.status) ? statuses[row.status] : row.status}</td>
                      <td>{dateLabel(row.created_at)}</td>
                    </tr>
                  ))}
                  {!report.rows.length && <tr><td colSpan={6}>Nenhum cadastro encontrado para os filtros aplicados.</td></tr>}
                </tbody>
              </table>
            </div>
            {report.pageCount > 1 && (
              <nav className={styles.pagination} aria-label="Paginação dos cadastros">
                {report.page > 1 && <Link href={pageHref(report.page - 1)}>← Anterior</Link>}
                <span>Página {number.format(report.page)} de {number.format(report.pageCount)}</span>
                {report.page < report.pageCount && <Link href={pageHref(report.page + 1)}>Próxima →</Link>}
              </nav>
            )}
          </section>
        </>
      )}
    </AdminShell>
  );
}

export default function DataPage(props: PageProps<"/admin/dados">) {
  return <Suspense fallback={<p>Carregando consulta de dados…</p>}><DataReport {...props} /></Suspense>;
}
