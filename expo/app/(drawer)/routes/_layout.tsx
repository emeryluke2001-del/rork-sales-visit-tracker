import { Tabs } from "expo-router";
import { Building2, ClipboardList, Receipt, Route as RouteIcon } from "lucide-react-native";
import React from "react";
import { Platform } from "react-native";
import Colors from "@/constants/colors";
import WorkspaceGate from "@/components/WorkspaceGate";

/** The Accounts workspace (folder name kept so existing paths still work). */
export default function AccountsTabLayout() {
  return (
    <WorkspaceGate workspace="accounts">
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Colors.navy,
          tabBarInactiveTintColor: Colors.inkMuted,
          headerShown: false,
          tabBarStyle: {
            backgroundColor: Colors.paper,
            borderTopColor: Colors.line,
            ...(Platform.OS === "ios" ? {} : { elevation: 0 }),
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Route",
            tabBarIcon: ({ color, size }) => <RouteIcon color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="customers"
          options={{
            title: "Customers",
            tabBarIcon: ({ color, size }) => <Building2 color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="work"
          options={{
            title: "Work",
            tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="billing"
          options={{
            title: "Billing",
            tabBarIcon: ({ color, size }) => <Receipt color={color} size={size} />,
          }}
        />
      </Tabs>
    </WorkspaceGate>
  );
}
