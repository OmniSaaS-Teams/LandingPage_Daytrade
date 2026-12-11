import { exportAdminReport, reportFilters } from "../../../../../lib/admin-report.ts";
import { bankReportEnabled } from "../../../../../lib/admin-bank-report.ts";
import { currentAdmin } from "../../../../../lib/auth.ts";

export async function GET(request: Request) {
  if (!await currentAdmin()) return new Response("Acesso não autorizado.", { status: 401 });
  if (bankReportEnabled()) return new Response(null, { status: 404 });

  const filters = reportFilters(new URL(request.url).searchParams);
  if (filters.periodError) return new Response("Informe um período válido.", { status: 400 });

  try {
    const csv = await exportAdminReport(filters);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="cadastros-daytrade.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Não foi possível exportar os cadastros.", { status: 503 });
  }
}
