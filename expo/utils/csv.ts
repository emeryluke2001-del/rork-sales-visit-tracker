import { Location } from "@/types/location";
import { Job, STAGE_META } from "@/types/job";
import { keyToDisplay } from "@/utils/serviceSchedule";

/** Local YYYY-MM-DD key from a Date (never UTC — matches keyToDisplay). */
function dateToKeyLocal(d: Date): string {
  return (
    `${d.getFullYear()}-` +
    `${String(d.getMonth() + 1).padStart(2, "0")}-` +
    `${String(d.getDate()).padStart(2, "0")}`
  );
}

function accountColumn(
  j: Job,
  accountNameById: Record<string, string>
): string {
  if (j.accountId) return accountNameById[j.accountId] ?? "";
  return j.unlinkedName ? `Unlinked · ${j.unlinkedName}` : "";
}

function esc(v: string | number | undefined | null): string {
  if (v === undefined || v === null) return "";
  const s = String(v);
  if (s.includes(",") || s.includes("\"") || s.includes("\n")) {
    return "\"" + s.replace(/"/g, '""') + "\"";
  }
  return s;
}

export function locationsToCSV(locations: Location[]): string {
  const headers = [
    "Business or Customer Name",
    "Address",
    "Contact Name",
    "Phone",
    "Email",
    "Status",
    "Is Account",
    "Tags",
    "Notes",
    "Last Visited",
    "Total Visits",
    "Latitude",
    "Longitude",
    "Created",
  ];
  const rows = locations.map((l) =>
    [
      esc(l.businessName),
      esc(l.address),
      esc(l.contactName),
      esc(l.contactPhone),
      esc(l.contactEmail),
      esc(l.status),
      esc(l.isAccount ? "Yes" : "No"),
      esc(l.tags.join("; ")),
      esc(l.notes),
      esc(l.lastVisited ? keyToDisplay(dateToKeyLocal(new Date(l.lastVisited))) : ""),
      esc(l.visits.length),
      esc(l.latitude ?? ""),
      esc(l.longitude ?? ""),
      esc(l.createdAt ? keyToDisplay(dateToKeyLocal(new Date(l.createdAt))) : ""),
    ].join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}

export function billingJobsToCSV(jobs: Job[], accountNameById: Record<string, string>): string {
  const headers = [
    "Account",
    "Job Title",
    "Amount",
    "Stage",
    "Completed Date",
    "Paid Date",
    "Notes",
    "Logged By",
  ];
  const rows = jobs.map((j) =>
    [
      esc(accountColumn(j, accountNameById)),
      esc(j.title),
      esc(j.amount.toFixed(2)),
      esc(STAGE_META[j.stage].label),
      esc(j.completedDate ? keyToDisplay(j.completedDate) : ""),
      esc(j.paidDate ? keyToDisplay(j.paidDate) : ""),
      esc(j.notes),
      esc(j.loggedBy ?? ""),
    ].join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}

export function jobsToCSV(jobs: Job[], accountNameById: Record<string, string>): string {
  const headers = [
    "Job Title",
    "Account",
    "Description",
    "Amount",
    "Stage",
    "Scheduled Date",
    "Completed Date",
    "Paid Date",
    "Notes",
    "Created",
  ];
  const rows = jobs.map((j) =>
    [
      esc(j.title),
      esc(accountColumn(j, accountNameById)),
      esc(j.description),
      esc(j.amount.toFixed(2)),
      esc(STAGE_META[j.stage].label),
      esc(j.scheduledDate ? keyToDisplay(j.scheduledDate) : ""),
      esc(j.completedDate ? keyToDisplay(j.completedDate) : ""),
      esc(j.paidDate ? keyToDisplay(j.paidDate) : ""),
      esc(j.notes),
      esc(keyToDisplay(dateToKeyLocal(new Date(j.createdAt)))),
    ].join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}
