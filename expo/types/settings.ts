export type BusinessMode = "sales" | "routes" | "both";

export interface AppSettings {
  businessMode: BusinessMode;
  onboardingComplete: boolean;
  crewMemberName: string;
  /** User's own business name — prefills "From" on invoices. */
  myBusinessName?: string;
  /** What kind of business it is (e.g. "Lawn care"), shown on the banner. */
  businessType?: string;
  /** Invoice template: closing thank-you line. Empty = app default. */
  invoiceThankYou?: string;
  /** Invoice template: how the customer should pay. Empty = app default. */
  invoicePayInstructions?: string;
  /** Highest sequential invoice number used, e.g. 4 after INV-0004. */
  invoiceCounter?: number;
}
