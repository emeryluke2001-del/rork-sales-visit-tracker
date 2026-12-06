import { Redirect } from "expo-router";
import React from "react";
import { View } from "react-native";
import Colors from "@/constants/colors";
import { useSettings } from "@/providers/SettingsProvider";
import { startWorkspace } from "@/utils/features";

export default function Index() {
  const { settings, isLoading } = useSettings();

  // Wait for settings so nobody sees the wrong workspace flash.
  if (isLoading) {
    return <View style={{ flex: 1, backgroundColor: Colors.cream }} />;
  }
  if (!settings || !settings.onboardingComplete) {
    return <Redirect href="/onboarding" />;
  }
  const ws = startWorkspace(settings.businessMode, settings.lastWorkspace);
  return <Redirect href={ws === "accounts" ? "/(drawer)/routes" : "/(drawer)/sales"} />;
}
