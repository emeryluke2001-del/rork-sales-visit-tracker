import { Redirect, useFocusEffect } from "expo-router";
import React, { useCallback } from "react";
import { View } from "react-native";
import Colors from "@/constants/colors";
import { useFeatures } from "@/hooks/useFeatures";
import { useSettings } from "@/providers/SettingsProvider";
import { Workspace } from "@/types/settings";

/**
 * Wraps a workspace's tabs: waits for settings, sends the user to the other
 * workspace when this one is turned off, and remembers it as last used.
 */
export default function WorkspaceGate({
  workspace,
  children,
}: {
  workspace: Workspace;
  children: React.ReactNode;
}) {
  const { settings, isLoading, updateSettings } = useSettings();
  const { can } = useFeatures();
  const enabled = can(workspace === "sales" ? "workspace.sales" : "workspace.accounts");

  useFocusEffect(
    useCallback(() => {
      if (!settings || !enabled) return;
      if (settings.lastWorkspace !== workspace) {
        updateSettings({ lastWorkspace: workspace });
      }
    }, [settings, enabled, workspace, updateSettings])
  );

  if (isLoading) {
    return <View style={{ flex: 1, backgroundColor: Colors.cream }} />;
  }
  if (settings && !enabled) {
    return <Redirect href={workspace === "sales" ? "/(drawer)/routes" : "/(drawer)/sales"} />;
  }
  return <>{children}</>;
}
