/** Stored values kept as-is: sales = Sales only, routes = Accounts only, both = Both. */
export type BusinessMode = "sales" | "routes" | "both";

export type Workspace = "sales" | "accounts";

export interface AppSettings {
  businessMode: BusinessMode;
  onboardingComplete: boolean;
  crewMemberName: string;
  /** User's own business name — prefills "From" on invoices. */
  myBusinessName?: string;
  /** Invoice template: closing thank-you line. Empty = app default. */
  invoiceThankYou?: string;
  /** Invoice template: how the customer should pay. Empty = app default. */
  invoicePayInstructions?: string;
  /** Highest sequential invoice number used, e.g. 4 after INV-0004. */
  invoiceCounter?: number;
  /** Last workspace the user had open; the app reopens there. */
  lastWorkspace?: Workspace;
}
