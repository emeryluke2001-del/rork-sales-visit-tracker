export type BusinessMode = "sales" | "routes" | "both";

export interface AppSettings {
  businessMode: BusinessMode;
  onboardingComplete: boolean;
  crewMemberName: string;
}
