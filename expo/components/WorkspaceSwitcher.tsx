import * as Haptics from "expo-haptics";
import { router, usePathname } from "expo-router";
import { ArrowLeftRight } from "lucide-react-native";
import React from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useFeatures } from "@/hooks/useFeatures";

/** Small header pill that flips between Sales and Accounts (Both mode only). */
export default function WorkspaceSwitcher() {
  const { can } = useFeatures();
  const pathname = usePathname();
  if (!can("workspace.switcher")) return null;

  const inAccounts = pathname.startsWith("/routes");
  const label = inAccounts ? "Accounts" : "Sales";

  const flip = () => {
    if (Platform.OS !== "web") {
      Haptics.selectionAsync().catch(() => {});
    }
    router.navigate(inAccounts ? "/(drawer)/sales" : "/(drawer)/routes");
  };

  return (
    <Pressable
      onPress={flip}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Workspace: ${label}. Switch to ${inAccounts ? "Sales" : "Accounts"}`}
      style={({ pressed }) => [
        styles.pill,
        inAccounts ? styles.pillAccounts : styles.pillSales,
        pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] },
      ]}
      testID="workspace-switcher"
    >
      <Text style={[styles.text, inAccounts ? styles.textAccounts : styles.textSales]}>
        {label}
      </Text>
      <ArrowLeftRight size={13} color={inAccounts ? Colors.navy : Colors.brandText} />
    </Pressable>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    pill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
    },
    pillSales: { backgroundColor: "rgba(17,115,66,0.10)", borderColor: "rgba(17,115,66,0.22)" },
    pillAccounts: { backgroundColor: "rgba(14,31,58,0.08)", borderColor: "rgba(14,31,58,0.18)" },
    text: { fontSize: 13, fontWeight: "700" },
    textSales: { color: Colors.brandText },
    textAccounts: { color: Colors.navy },
  });

const styles = makeStyles(Colors);
