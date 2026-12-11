import { Suspense } from "react";
import { AdminShell } from "../../../components/admin/AdminShell";
import { BankReport } from "../../../components/admin/BankReport";
import { bankReportEnabled } from "../../../lib/admin-bank-report.ts";
import { requireAdmin } from "../../../lib/auth.ts";
import styles from "../admin.module.css";

async function BankStatements({ searchParams }: PageProps<"/admin/extratos">) {
  const admin = await requireAdmin();
  const { empresa } = await searchParams;

  return (
    <AdminShell email={admin.email}>
      {bankReportEnabled() ? (
        <BankReport company={typeof empresa === "string" ? empresa : ""} />
      ) : (
        <>
          <h1>Extratos</h1>
          <p className={styles.alert}>A conexão com o PostgreSQL para consultar extratos ainda precisa ser configurada.</p>
        </>
      )}
    </AdminShell>
  );
}

export default function BankStatementsPage(props: PageProps<"/admin/extratos">) {
  return <Suspense fallback={<p>Carregando extratos…</p>}><BankStatements {...props} /></Suspense>;
}
