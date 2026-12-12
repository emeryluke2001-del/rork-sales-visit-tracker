import { Location } from "@/types/location";
import { Job } from "@/types/job";

/**
 * Local-calendar date helpers for the Service Routes mode.
 * Never use toISOString().slice(0, 10) for "today" — UTC can land on the
 * wrong US calendar day. All keys are local YYYY-MM-DD, which also sort
 * lexicographically.
 */

export function dateToKey(d: Date): string {
  return (
    `${d.getFullYear()}-` +
    `${String(d.getMonth() + 1).padStart(2, "0")}-` +
    `${String(d.getDate()).padStart(2, "0")}`
  );
}

export function todayKey(): string {
  return dateToKey(new Date());
}

export function parseKey(key: string): Date | null {
  const parts = key.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => n === undefined || isNaN(n))) return null;
  const d = new Date(parts[0], (parts[1] ?? 1) - 1, parts[2] ?? 1);
  return isNaN(d.getTime()) ? null : d;
}

export function addDaysKey(key: string, days: number): string | null {
  const d = parseKey(key);
  if (!d) return null;
  d.setDate(d.getDate() + days);
  return dateToKey(d);
}

/** MM/DD/YYYY display for a local YYYY-MM-DD key (returns the input when unparseable). */
export function keyToDisplay(key: string): string {
  const d = parseKey(key);
  if (!d) return key;
  return (
    `${String(d.getMonth() + 1).padStart(2, "0")}/` +
    `${String(d.getDate()).padStart(2, "0")}/` +
    `${d.getFullYear()}`
  );
}

/** File-safe stamp (MM-DD-YYYY) for CSV/PDF filenames. */
export function keyToFileDate(key: string): string {
  return keyToDisplay(key).replace(/\//g, "-");
}

/**
 * Parses typed MM/DD/YYYY text (any non-digit separators) into a local key.
 * An abbreviated 2-digit year is accepted too (12/15/26 → 2026-12-15;
 * 00–69 → 2000s, 70–99 → 1900s). Display stays MM/DD/YYYY everywhere.
 * Rejects impossible dates (13/40/2026, 02/30/2026) instead of rolling over.
 */
export function parseDisplay(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const yearPart = m[3];
  const year =
    yearPart.length === 2
      ? Number(yearPart) <= 69
        ? 2000 + Number(yearPart)
        : 1900 + Number(yearPart)
      : Number(yearPart);
  if (month < 1 || month > 12 || day < 1) return null;
  const d = new Date(year, month - 1, day);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return dateToKey(d);
}

/** Auto-formats keystrokes into MM/DD/YYYY while typing (12152026 → 12/15/2026). */
export function formatDateInputDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += "/" + digits.slice(2, 4);
  if (digits.length > 4) out += "/" + digits.slice(4, 8);
  return out;
}

export function intervalDaysFor(loc: Location): number | null {
  switch (loc.serviceFrequency) {
    case "weekly":
      return 7;
    case "biweekly":
      return 14;
    case "every_n_days": {
      const n = loc.serviceIntervalDays;
      return n && n > 0 ? n : null;
    }
    default:
      return null;
  }
}

/** The day a job counts as service performed: completedDate when valid, else the local day of createdAt. */
function jobServiceKey(j: Job): string | null {
  if (j.completedDate && parseKey(j.completedDate)) return j.completedDate;
  const created = new Date(j.createdAt);
  return isNaN(created.getTime()) ? null : dateToKey(created);
}

/**
 * Latest service day on the account: preset-logged jobs first (completedDate
 * else createdAt); with no preset jobs, fall back to completed/paid jobs only
 * — a quoted/scheduled sales job must not reset the clock.
 */
export function lastServiceKey(loc: Location, jobs: Job[]): string | null {
  const accountJobs = jobs.filter((j) => j.accountId === loc.id);
  const presetJobs = accountJobs.filter((j) => j.presetId);
  const pool =
    presetJobs.length > 0
      ? presetJobs
      : accountJobs.filter((j) => j.stage === "completed" || j.stage === "paid");
  let latest: string | null = null;
  for (const j of pool) {
    const k = jobServiceKey(j);
    if (k && (!latest || k > latest)) latest = k;
  }
  return latest;
}

export type StopStatus = "overdue" | "due" | "upcoming";

export interface StopInfo {
  interval: number;
  lastServiceKey: string | null;
  nextDueKey: string | null;
  /** "due" also covers never-serviced accounts. */
  status: StopStatus;
}

/**
 * Scheduling state for one account. Returns null when the account has no
 * usable frequency (none set, or every_n_days with a missing/0 interval).
 */
export function computeStop(loc: Location, jobs: Job[]): StopInfo | null {
  const interval = intervalDaysFor(loc);
  if (!interval) return null;
  const last = lastServiceKey(loc, jobs);
  if (!last) {
    const start = loc.serviceStartDate && parseKey(loc.serviceStartDate) ? loc.serviceStartDate : null;
    if (start) {
      const today = todayKey();
      const status: StopStatus = start < today ? "overdue" : start === today ? "due" : "upcoming";
      return { interval, lastServiceKey: null, nextDueKey: start, status };
    }
    return { interval, lastServiceKey: null, nextDueKey: null, status: "due" };
  }
  const next = addDaysKey(last, interval);
  if (!next) {
    return { interval, lastServiceKey: last, nextDueKey: null, status: "due" };
  }
  const today = todayKey();
  const status: StopStatus = next < today ? "overdue" : next === today ? "due" : "upcoming";
  return { interval, lastServiceKey: last, nextDueKey: next, status };
}

export function frequencyLabel(loc: Location): string {
  switch (loc.serviceFrequency) {
    case "weekly":
      return "Weekly";
    case "biweekly":
      return "Bi-Weekly";
    case "every_n_days":
      return `Every ${loc.serviceIntervalDays ?? "?"} days`;
    default:
      return "No schedule";
  }
}
