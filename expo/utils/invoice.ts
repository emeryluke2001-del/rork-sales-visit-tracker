import { formatMoney, Job } from "@/types/job";
import { keyToDisplay } from "@/utils/serviceSchedule";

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
  poNumber?: string;
  thankYouNote?: string;
  payInstructions?: string;
}

export const DEFAULT_THANK_YOU = "Thank you for your business!";
export const DEFAULT_PAY_INSTRUCTIONS = "Payment due on receipt.";

/** Next sequential invoice number from the settings counter, e.g. INV-0001. */
export function sequentialInvoiceNumber(counter: number): string {
  return `INV-${String(Math.max(0, counter) + 1).padStart(4, "0")}`;
}

/** Numeric part of an invoice number, e.g. INV-0007 → 7. */
export function invoiceSequence(number: string): number {
  const m = number.match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 0;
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
  lines.push(`Date: ${keyToDisplay(meta.issueDateKey)}`);
  if (meta.fromName) lines.push(`From: ${meta.fromName}`);
  if (meta.poNumber) lines.push(`PO: ${meta.poNumber}`);
  lines.push("");
  lines.push("Bill to:");
  lines.push(account.businessName);
  if (account.contactName) lines.push(account.contactName);
  if (account.address) lines.push(account.address);
  if (account.contactPhone) lines.push(account.contactPhone);
  if (account.contactEmail) lines.push(account.contactEmail);
  lines.push("");
  lines.push("Services (unpaid):");
  for (const j of unpaidJobs(jobs)) {
    const date = j.completedDate ? ` — ${keyToDisplay(j.completedDate)}` : "";
    lines.push(`  ${j.title}${date} — ${formatMoney(j.amount)}`);
  }
  lines.push("");
  lines.push(`Total due: ${formatMoney(invoiceTotal(jobs))}`);
  lines.push(meta.payInstructions || DEFAULT_PAY_INSTRUCTIONS);
  lines.push(meta.thankYouNote || DEFAULT_THANK_YOU);
  return lines.join("\n");
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Print-ready invoice document (same layout language as the in-app sheet:
 * navy header, cream paper, green total). expo-print renders this to PDF.
 */
export function buildInvoiceHtml(
  meta: InvoiceMeta,
  account: InvoiceAccount,
  jobs: Job[]
): string {
  const rows = unpaidJobs(jobs)
    .map((j) => {
      const date = j.completedDate
        ? `<span class="date">${esc(keyToDisplay(j.completedDate))}</span>`
        : "";
      return `<tr><td class="line-title">${esc(j.title)}${date}</td><td class="amt">${esc(
        formatMoney(j.amount)
      )}</td></tr>`;
    })
    .join("\n");

  const fromBlock = meta.fromName
    ? `<div class="head-row"><span class="head-label">From</span><span class="head-value">${esc(
        meta.fromName
      )}</span></div>`
    : "";
  const poBlock = meta.poNumber
    ? `<div class="head-row"><span class="head-label">PO</span><span class="head-value">${esc(
        meta.poNumber
      )}</span></div>`
    : "";

  const billRows = [
    account.contactName ? `<div class="bill-line">${esc(account.contactName)}</div>` : "",
    account.address ? `<div class="bill-line">${esc(account.address)}</div>` : "",
    account.contactPhone ? `<div class="bill-line">${esc(account.contactPhone)}</div>` : "",
    account.contactEmail ? `<div class="bill-line">${esc(account.contactEmail)}</div>` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: -apple-system, "Helvetica Neue", "Segoe UI", Arial, sans-serif;
    color: #1F2937;
    background: #FAF7F2;
    padding: 36px 40px;
    -webkit-print-color-adjust: exact;
  }
  .sheet { background: #FFFFFF; border: 1px solid #E5E0D8; border-radius: 14px; overflow: hidden; }
  .head {
    background: #0E1F3A; color: #FFFFFF;
    padding: 26px 28px;
    display: flex; justify-content: space-between; align-items: flex-start; gap: 24px;
  }
  .invoice-word { font-size: 26px; font-weight: 800; letter-spacing: 3px; }
  .invoice-number { font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.72); margin-top: 5px; }
  .head-right { text-align: right; }
  .head-row { margin-bottom: 8px; }
  .head-label {
    display: block; font-size: 9px; font-weight: 800; letter-spacing: 1.2px;
    color: rgba(255,255,255,0.55); text-transform: uppercase;
  }
  .head-value { display: block; font-size: 13px; font-weight: 700; color: #FFFFFF; margin-top: 2px; }
  .body { padding: 24px 28px 28px; }
  .section-label {
    font-size: 9px; font-weight: 800; letter-spacing: 1.2px;
    color: #9CA3AF; text-transform: uppercase; margin-bottom: 6px;
  }
  .bill-name { font-size: 17px; font-weight: 800; }
  .bill-line { font-size: 12px; color: #4B5563; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 22px; }
  th {
    text-align: left; font-size: 9px; font-weight: 800; letter-spacing: 1.2px;
    color: #9CA3AF; text-transform: uppercase;
    border-top: 1px solid #E5E0D8; padding: 9px 0 8px;
  }
  th.amt-col, td.amt { text-align: right; }
  td { padding: 11px 0; border-top: 1px solid #EFEBE4; font-size: 13px; }
  .date { display: block; font-size: 11px; color: #9CA3AF; margin-top: 3px; }
  .total-row { display: flex; justify-content: space-between; align-items: center; }
  .total {
    margin-top: 18px; background: rgba(17,115,66,0.08); border-radius: 10px;
    padding: 14px 16px; display: flex; justify-content: space-between; align-items: center;
  }
  .total-label { font-size: 11px; font-weight: 800; letter-spacing: 0.8px; text-transform: uppercase; }
  .total-value { font-size: 20px; font-weight: 800; color: #117342; }
  .terms { margin-top: 22px; }
  .terms-line { font-size: 12px; color: #4B5563; margin-top: 4px; }
  .footer { text-align: center; font-size: 10px; color: #9CA3AF; margin-top: 20px; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="invoice-word">INVOICE</div>
        <div class="invoice-number">${esc(meta.number)}</div>
      </div>
      <div class="head-right">
        <div class="head-row">
          <span class="head-label">Issue date</span>
          <span class="head-value">${esc(keyToDisplay(meta.issueDateKey))}</span>
        </div>
        ${fromBlock}
        ${poBlock}
      </div>
    </div>
    <div class="body">
      <div class="section-label">Bill to</div>
      <div class="bill-name">${esc(account.businessName)}</div>
      ${billRows}
      <table>
        <thead>
          <tr><th>Service</th><th class="amt-col">Amount</th></tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <div class="total">
        <span class="total-label">Total due</span>
        <span class="total-value">${esc(formatMoney(invoiceTotal(jobs)))}</span>
      </div>
      <div class="terms">
        <div class="terms-line">${esc(meta.payInstructions || DEFAULT_PAY_INSTRUCTIONS)}</div>
        <div class="terms-line">${esc(meta.thankYouNote || DEFAULT_THANK_YOU)}</div>
      </div>
    </div>
  </div>
  <div class="footer">${esc(meta.fromName || account.businessName)} · ${esc(meta.number)}</div>
</body>
</html>`;
}
