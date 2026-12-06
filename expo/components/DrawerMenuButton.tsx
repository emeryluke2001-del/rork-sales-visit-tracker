import { DrawerToggleButton } from "expo-router/drawer";
import React from "react";
import { StyleSheet, View } from "react-native";
import Colors from "@/constants/colors";
import WorkspaceSwitcher from "@/components/WorkspaceSwitcher";

// SDK 58: expo-router ships its own react-navigation fork, and the app's
// navigators run on it. Importing useNavigation from the standalone
// @react-navigation/native sees a different (empty) context and crashes —
// so the hamburger is expo-router's own DrawerToggleButton, tinted to match.
// The workspace pill sits beside it (shown only when both workspaces are on).
export default function DrawerMenuButton({
  color,
  hideSwitcher,
}: {
  color?: string;
  hideSwitcher?: boolean;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.btn} testID="drawer-menu-button">
        <DrawerToggleButton tintColor={color ?? Colors.navy} accessibilityLabel="Open menu" />
      </View>
      {hideSwitcher ? null : <WorkspaceSwitcher />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, marginRight: 4 },
  btn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
});
