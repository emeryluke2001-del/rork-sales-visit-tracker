import { formatMoney, Job } from "@/types/job";
import { keyToShortLabel } from "@/utils/serviceSchedule";

export interface InvoiceAccount {
  businessName: string;
  contactName?: string;
  address?: string;
  contactPhone?: string;
  contactEmail?: string;
}

export interface InvoiceMeta {
  number: string;
  issueDateKey: string; // local YYYY-MM-DD
  fromName?: string;
}

/** Invoice number from the local month, e.g. INV-202612-A4F9. */
export function invoiceNumber(accountId: string, issueDateKey: string): string {
  const [y, m] = issueDateKey.split("-");
  const suffix = accountId.slice(-4).toUpperCase();
  return `INV-${y}${m}-${suffix}`;
}

/** Unpaid work for an invoice: completed jobs only (paid ones are settled). */
export function unpaidJobs(jobs: Job[]): Job[] {
  return jobs
    .filter((j) => j.stage === "completed")
    .sort((a, b) => {
      const ka = a.completedDate ?? "";
      const kb = b.completedDate ?? "";
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
}

export function invoiceTotal(jobs: Job[]): number {
  return unpaidJobs(jobs).reduce((a, j) => a + j.amount, 0);
}

export function buildInvoiceText(
  meta: InvoiceMeta,
  account: InvoiceAccount,
  jobs: Job[]
): string {
  const lines: string[] = [];
  lines.push(`INVOICE ${meta.number}`);
  lines.push(`Date: ${keyToShortLabel(meta.issueDateKey)}`);
  lines.push("");
  lines.push("Bill to:");
  lines.push(account.businessName);
  if (account.contactName) lines.push(account.contactName);
  if (account.address) lines.push(account.address);
  if (account.contactPhone) lines.push(account.contactPhone);
  lines.push("");
  lines.push("Services (unpaid):");
  for (const j of unpaidJobs(jobs)) {
    const date = j.completedDate ? ` — ${keyToShortLabel(j.completedDate)}` : "";
    lines.push(`  ${j.title}${date} — ${formatMoney(j.amount)}`);
  }
  lines.push("");
  lines.push(`Total due: ${formatMoney(invoiceTotal(jobs))}`);
  lines.push("Payment due on receipt. Thank you for your business!");
  if (meta.fromName) {
    lines.push("");
    lines.push(`From: ${meta.fromName}`);
  }
  return lines.join("\n");
}
