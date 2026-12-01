import { Drawer } from "expo-router/drawer";
import { Briefcase, Building2, MapPin, Route as RouteIcon, Settings } from "lucide-react-native";
import React from "react";
import Colors from "@/constants/colors";
import { useSettings } from "@/providers/SettingsProvider";

export default function DrawerLayout() {
  const { settings } = useSettings();
  const mode = settings?.businessMode ?? "sales";
  // Both drawer groups stay registered — Expo Router file routes must always
  // exist; we only hide the items that don't match the business mode.
  const showSales = mode !== "routes";
  const showRoutes = mode === "routes" || mode === "both";

  return (
    <Drawer
      screenOptions={{
        headerShown: false,
        drawerActiveTintColor: Colors.navy,
        drawerInactiveTintColor: Colors.inkSoft,
        drawerActiveBackgroundColor: "rgba(17,115,66,0.08)",
        drawerLabelStyle: { fontSize: 15, fontWeight: "600" },
        drawerStyle: { backgroundColor: Colors.cream },
        overlayColor: "rgba(8,19,39,0.45)",
      }}
    >
      <Drawer.Screen
        name="sales"
        options={{
          title: "Sales",
          drawerItemStyle: showSales ? undefined : { display: "none" },
          drawerIcon: ({ color, size }) => <MapPin color={color} size={size} />,
        }}
      />
      <Drawer.Screen
        name="routes"
        options={{
          title: "Routes",
          drawerItemStyle: showRoutes ? undefined : { display: "none" },
          drawerIcon: ({ color, size }) => <RouteIcon color={color} size={size} />,
        }}
      />
      <Drawer.Screen
        name="jobs/index"
        options={{
          title: "Jobs",
          drawerIcon: ({ color, size }) => <Briefcase color={color} size={size} />,
        }}
      />
      <Drawer.Screen
        name="accounts/index"
        options={{
          title: "Accounts",
          drawerIcon: ({ color, size }) => <Building2 color={color} size={size} />,
        }}
      />
      <Drawer.Screen
        name="settings"
        options={{
          title: "Settings",
          drawerIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      />
    </Drawer>
  );
}
