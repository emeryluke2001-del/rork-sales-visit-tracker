import { useCallback } from "react";
import { useSettings } from "@/providers/SettingsProvider";
import { can as canFor, enabledWorkspaces, Feature } from "@/utils/features";

/** Feature checks for the current user. All visibility rules live in utils/features. */
export function useFeatures() {
  const { settings } = useSettings();
  const mode = settings?.businessMode ?? "sales";
  const can = useCallback((f: Feature) => canFor(f, { mode }), [mode]);
  return { can, mode, workspaces: enabledWorkspaces(mode) };
}
