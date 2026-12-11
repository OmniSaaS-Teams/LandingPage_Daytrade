"use server";

import { refresh } from "next/cache";
import { bankReportEnabled, setBankMovementChecked } from "../../../lib/admin-bank-report.ts";
import { requireAdmin } from "../../../lib/auth.ts";

export async function saveMovementCheck(id: string, checked: boolean) {
  await requireAdmin();
  if (!bankReportEnabled() || typeof id !== "string" || typeof checked !== "boolean") return false;

  const saved = await setBankMovementChecked(id, checked);
  if (saved) refresh();
  return saved;
}
