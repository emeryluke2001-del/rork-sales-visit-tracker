import { Tabs } from "expo-router";
import { BarChart3, Briefcase, Download, MapPin, NotebookPen } from "lucide-react-native";
import React from "react";
import { Platform } from "react-native";
import Colors from "@/constants/colors";
import WorkspaceGate from "@/components/WorkspaceGate";

export default function SalesTabLayout() {
  return (
    <WorkspaceGate workspace="sales">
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
            title: "Leads",
            tabBarIcon: ({ color, size }) => <MapPin color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="pipeline"
          options={{
            title: "Pipeline",
            tabBarIcon: ({ color, size }) => <Briefcase color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="insights"
          options={{
            title: "Insights",
            tabBarIcon: ({ color, size }) => <BarChart3 color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="notes"
          options={{
            title: "Notes",
            tabBarIcon: ({ color, size }) => <NotebookPen color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="export"
          options={{
            title: "Export",
            tabBarIcon: ({ color, size }) => <Download color={color} size={size} />,
          }}
        />
      </Tabs>
    </WorkspaceGate>
  );
}
