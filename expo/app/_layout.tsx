import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { SettingsProvider } from "@/providers/SettingsProvider";
import { PresetsProvider } from "@/providers/PresetsProvider";
import { LocationsProvider } from "@/providers/LocationsProvider";
import { JobsProvider } from "@/providers/JobsProvider";
import { DayNotesProvider } from "@/providers/DayNotesProvider";
import { RouteOrderProvider } from "@/providers/RouteOrderProvider";
import { InvoicesProvider } from "@/providers/InvoicesProvider";
import Colors from "@/constants/colors";
import CanceledAccountsSweeper from "@/components/CanceledAccountsSweeper";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootLayoutNav() {
  return (
    <Stack
      screenOptions={{
        headerBackTitle: "Back",
        headerStyle: { backgroundColor: Colors.cream },
        headerTitleStyle: { color: Colors.ink, fontWeight: "700" },
        headerTintColor: Colors.navy,
        contentStyle: { backgroundColor: Colors.cream },
      }}
    >
      <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
      <Stack.Screen
        name="onboarding"
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="location/[id]"
        options={{ title: "Location", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="location/new"
        options={{
          title: "New Location",
          presentation: "modal",
          headerBackTitle: "Cancel",
        }}
      />
      <Stack.Screen
        name="location/edit/[id]"
        options={{
          title: "Edit Location",
          presentation: "modal",
          headerBackTitle: "Cancel",
        }}
      />
      <Stack.Screen
        name="visit/new"
        options={{
          title: "Log Visit",
          presentation: "modal",
          headerBackTitle: "Cancel",
        }}
      />
      <Stack.Screen
        name="account/[id]"
        options={{ title: "Account", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="job/[id]"
        options={{ title: "Job", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="job/new"
        options={{
          title: "New Job",
          presentation: "modal",
          headerBackTitle: "Cancel",
        }}
      />
      <Stack.Screen
        name="job/edit/[id]"
        options={{
          title: "Edit Job",
          presentation: "modal",
          headerBackTitle: "Cancel",
        }}
      />
      <Stack.Screen
        name="invoice/[accountId]"
        options={{ title: "Invoice", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="service/[accountId]"
        options={{
          title: "Log service",
          presentation: "modal",
          headerBackTitle: "Close",
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <PresetsProvider>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
              <LocationsProvider>
                <JobsProvider>
                  <DayNotesProvider>
                  <RouteOrderProvider>
                  <InvoicesProvider>
                    <StatusBar style="dark" />
                    <CanceledAccountsSweeper />
                    <RootLayoutNav />
                  </InvoicesProvider>
                  </RouteOrderProvider>
                  </DayNotesProvider>
                </JobsProvider>
              </LocationsProvider>
            </SafeAreaProvider>
          </GestureHandlerRootView>
        </PresetsProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
