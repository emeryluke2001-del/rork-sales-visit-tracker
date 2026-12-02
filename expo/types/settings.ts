export type BusinessMode = "sales" | "routes" | "both";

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
}
