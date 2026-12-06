import { Drawer } from "expo-router/drawer";
import { Building2, MapPin, Settings } from "lucide-react-native";
import React from "react";
import Colors from "@/constants/colors";
import { useFeatures } from "@/hooks/useFeatures";

export default function DrawerLayout() {
  const { can } = useFeatures();
  // Both workspace groups stay registered — Expo Router file routes must always
  // exist; we only hide the items for a workspace that is turned off.
  const showSales = can("workspace.sales");
  const showAccounts = can("workspace.accounts");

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
          title: "Accounts",
          drawerItemStyle: showAccounts ? undefined : { display: "none" },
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
