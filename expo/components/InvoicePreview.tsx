import React from "react";
import { WebView } from "react-native-webview";
import { View, StyleSheet } from "react-native";

/**
 * Native PDF preview: expo-print renders the PDF from this exact HTML
 * document, so the WebView shows what will be sent.
 */
export default function InvoicePreview({ html }: { html: string }) {
  return (
    <View style={styles.flex}>
      <WebView
        source={{ html }}
        originWhitelist={["*"]}
        style={styles.flex}
        containerStyle={styles.flex}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
