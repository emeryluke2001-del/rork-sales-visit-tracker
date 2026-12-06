import createContextHook from "@nkzw/create-context-hook";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { AppSettings, BusinessMode } from "@/types/settings";

const SETTINGS_KEY = "salesmanager.settings.v1";
// Peeked on first launch to seed existing production users past onboarding.
const LOCATIONS_KEY = "routelog.locations.v1";
const JOBS_KEY = "rork.jobs.v1";

const DEFAULTS: AppSettings = {
  businessMode: "sales",
  onboardingComplete: false,
  crewMemberName: "",
};

function sanitize(raw: unknown): AppSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<AppSettings>;
  const mode: BusinessMode =
    r.businessMode === "routes" || r.businessMode === "both" ? r.businessMode : "sales";
  return {
    businessMode: mode,
    onboardingComplete: r.onboardingComplete === true,
    crewMemberName: typeof r.crewMemberName === "string" ? r.crewMemberName : "",
    myBusinessName: typeof r.myBusinessName === "string" ? r.myBusinessName : "",
    invoiceThankYou: typeof r.invoiceThankYou === "string" ? r.invoiceThankYou : "",
    invoicePayInstructions:
      typeof r.invoicePayInstructions === "string" ? r.invoicePayInstructions : "",
    invoiceCounter:
      typeof r.invoiceCounter === "number" && r.invoiceCounter > 0 && Number.isFinite(r.invoiceCounter)
        ? Math.floor(r.invoiceCounter)
        : 0,
    lastWorkspace:
      r.lastWorkspace === "sales" || r.lastWorkspace === "accounts" ? r.lastWorkspace : undefined,
  };
}

/**
 * Set right after Delete Account & Data: with storage empty, the app must
 * show onboarding again — leftover data must never re-seed a completed user.
 * (Only session state; a reload without data has nothing to seed from.)
 */
let suppressSeed = false;

export function suppressSettingsSeed(): void {
  suppressSeed = true;
}

/**
 * Returns the stored settings, or null when the key is missing (fresh
 * install → show onboarding). Existing production users with data never see
 * onboarding: their first load seeds { sales, complete } and moves on.
 */
async function loadSettings(): Promise<AppSettings | null> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (raw !== null) {
      try {
        return sanitize(JSON.parse(raw));
      } catch {
        return null;
      }
    }
    if (suppressSeed) return null;
    const [locRaw, jobsRaw] = await Promise.all([
      AsyncStorage.getItem(LOCATIONS_KEY),
      AsyncStorage.getItem(JOBS_KEY),
    ]);
    const hasData = (s: string | null): boolean => {
      if (!s) return false;
      try {
        const p = JSON.parse(s);
        return Array.isArray(p) && p.length > 0;
      } catch {
        return false;
      }
    };
    if (hasData(locRaw) || hasData(jobsRaw)) {
      const seeded: AppSettings = { ...DEFAULTS, onboardingComplete: true };
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return null;
  } catch (e) {
    console.log("[SettingsProvider] load error", e);
    return null;
  }
}

async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export const [SettingsProvider, useSettings] = createContextHook(() => {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["settings"],
    queryFn: loadSettings,
  });

  const settings: AppSettings | null = query.data ?? null;

  const writeMutation = useMutation({
    mutationFn: async (next: AppSettings) => {
      await saveSettings(next);
      return next;
    },
    onSuccess: (next) => {
      settingsRef.current = next;
      qc.setQueryData(["settings"], next);
    },
  });

  // Latest committed value, so rapid writes never work from a stale object.
  const settingsRef = useRef<AppSettings | null>(null);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const next: AppSettings = { ...(settingsRef.current ?? DEFAULTS), ...patch };
      settingsRef.current = next;
      writeMutation.mutate(next);
    },
    [writeMutation]
  );

  /** Awaitable settings wipe, so Delete Account & Data can await it. */
  const deleteSettings = useCallback(async () => {
    settingsRef.current = null;
    qc.setQueryData(["settings"], null);
    await AsyncStorage.removeItem(SETTINGS_KEY);
  }, [qc]);

  return { settings, isLoading: query.isLoading, updateSettings, deleteSettings };
});
