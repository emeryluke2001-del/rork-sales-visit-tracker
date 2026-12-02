import React from "react";
import { View, StyleSheet } from "react-native";

/**
 * Web preview: react-native-webview doesn't run on web, so the print
 * document renders in an iframe instead (same HTML expo-print would use).
 */
export default function InvoicePreview({ html }: { html: string }) {
  return (
    <View style={styles.flex}>
      {React.createElement("iframe" as unknown as string, {
        srcDoc: html,
        title: "Invoice preview",
        style: {
          width: "100%",
          height: "100%",
          border: "none",
          backgroundColor: "#ffffff",
          borderRadius: 12,
        } as unknown as Record<string, string>,
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
