import { BusinessMode, Workspace } from "@/types/settings";

/**
 * The one place that decides what is visible. Every screen asks `can(...)`
 * instead of checking the business mode itself, so owner/crew roles can be
 * added later by changing only this file.
 */

/** Reserved for later. Today everyone is the owner. */
export type Role = "owner" | "crew";

export interface FeatureContext {
  mode: BusinessMode;
  role?: Role;
}

export type Feature =
  /** The Sales workspace (Leads, Pipeline, Insights, Notes, Export). */
  | "workspace.sales"
  /** The Accounts workspace (Due, Customers, Work, Billing). */
  | "workspace.accounts"
  /** Header pill that flips between the two workspaces. */
  | "workspace.switcher"
  /** "Mark won · Start service" sheet on a lead. */
  | "lead.markWon"
  /** Plain "Convert to account" on a lead (Sales only). */
  | "lead.convertSimple"
  /** Service schedule, price list and log-service on an account. */
  | "account.service"
  /** Cancel account. */
  | "account.cancel"
  /** Invoices from Billing and jobs. */
  | "billing.invoice"
  /** Settings sections. */
  | "settings.crew"
  | "settings.invoice"
  | "settings.services";

export function enabledWorkspaces(mode: BusinessMode): Workspace[] {
  if (mode === "both") return ["sales", "accounts"];
  if (mode === "routes") return ["accounts"];
  return ["sales"];
}

export function can(feature: Feature, ctx: FeatureContext): boolean {
  const ws = enabledWorkspaces(ctx.mode);
  const accountsOn = ws.includes("accounts");
  const salesOn = ws.includes("sales");
  switch (feature) {
    case "workspace.sales":
      return salesOn;
    case "workspace.accounts":
      return accountsOn;
    case "workspace.switcher":
      return salesOn && accountsOn;
    case "lead.markWon":
      return accountsOn;
    case "lead.convertSimple":
      return !accountsOn;
    case "account.service":
    case "account.cancel":
    case "billing.invoice":
    case "settings.crew":
    case "settings.invoice":
    case "settings.services":
      return accountsOn;
    default:
      return false;
  }
}

/** Workspace to open on launch: the last one used if still enabled. */
export function startWorkspace(mode: BusinessMode, last?: Workspace): Workspace {
  const ws = enabledWorkspaces(mode);
  if (last && ws.includes(last)) return last;
  return ws[0] ?? "sales";
}
