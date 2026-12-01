import { Tabs } from "expo-router";
import { Receipt, Route as RouteIcon } from "lucide-react-native";
import React from "react";
import { Platform } from "react-native";
import Colors from "@/constants/colors";

export default function RoutesTabLayout() {
  return (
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
          title: "Due",
          tabBarIcon: ({ color, size }) => <RouteIcon color={color} size={size} />,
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
  );
}
