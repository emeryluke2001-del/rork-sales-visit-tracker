import { Redirect } from "expo-router";
import React from "react";
import { View } from "react-native";
import Colors from "@/constants/colors";
import { useSettings } from "@/providers/SettingsProvider";

export default function Index() {
  const { settings, isLoading } = useSettings();

  // Wait for settings so routes-mode users never see a Sales flash.
  if (isLoading) {
    return <View style={{ flex: 1, backgroundColor: Colors.cream }} />;
  }
  if (!settings || !settings.onboardingComplete) {
    return <Redirect href="/onboarding" />;
  }
  if (settings.businessMode === "routes") {
    return <Redirect href="/(drawer)/routes" />;
  }
  return <Redirect href="/(drawer)/sales" />;
}
