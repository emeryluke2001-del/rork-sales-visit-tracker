import { DrawerToggleButton } from "expo-router/drawer";
import React from "react";
import { StyleSheet, View } from "react-native";
import Colors from "@/constants/colors";

// SDK 58: expo-router ships its own react-navigation fork, and the app's
// navigators run on it. Importing useNavigation from the standalone
// @react-navigation/native sees a different (empty) context and crashes —
// so the hamburger is expo-router's own DrawerToggleButton, tinted to match.
export default function DrawerMenuButton({ color }: { color?: string }) {
  return (
    <View style={styles.btn} testID="drawer-menu-button">
      <DrawerToggleButton tintColor={color ?? Colors.navy} accessibilityLabel="Open menu" />
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
});
