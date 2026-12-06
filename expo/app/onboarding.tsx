import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Layers, MapPin, Route as RouteIcon } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useSettings } from "@/providers/SettingsProvider";
import { BusinessMode } from "@/types/settings";

export default function OnboardingScreen() {
  const { updateSettings } = useSettings();

  const choose = (mode: BusinessMode) => {
    const ws = mode === "routes" ? "accounts" : "sales";
    updateSettings({ businessMode: mode, onboardingComplete: true, lastWorkspace: ws });
    router.replace(ws === "accounts" ? "/(drawer)/routes" : "/(drawer)/sales");
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <Text style={styles.appName}>Sales Manager</Text>
      <Text style={styles.question}>What kind of business do you run?</Text>

      <Pressable
        onPress={() => choose("sales")}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
        testID="onboarding-sales"
      >
        <View style={[styles.iconWrap, { backgroundColor: "rgba(17,115,66,0.10)" }]}>
          <MapPin size={26} color={Colors.brandText} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Sales only</Text>
          <Text style={styles.cardText}>
            Leads, visits, and your sales pipeline.
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={() => choose("routes")}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
        testID="onboarding-routes"
      >
        <View style={[styles.iconWrap, { backgroundColor: "rgba(14,31,58,0.08)" }]}>
          <RouteIcon size={26} color={Colors.navy} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Accounts only</Text>
          <Text style={styles.cardText}>
            Recurring customers, what's due, logged work, and billing.
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={() => choose("both")}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
        testID="onboarding-both"
      >
        <View style={[styles.iconWrap, { backgroundColor: "rgba(17,115,66,0.10)" }]}>
          <Layers size={26} color={Colors.brandText} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Both</Text>
          <Text style={styles.cardText}>
            Win leads in Sales, then service them in Accounts. Flip with one tap.
          </Text>
        </View>
      </Pressable>

      <Text style={styles.helper}>
        You can change this later in Settings.
      </Text>
    </SafeAreaView>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.cream,
      padding: 24,
      justifyContent: "center",
      gap: 16,
    },
    appName: {
      fontSize: 13,
      fontWeight: "800",
      letterSpacing: 1.2,
      textTransform: "uppercase",
      color: Colors.inkMuted,
      textAlign: "center",
    },
    question: {
      fontSize: 24,
      fontWeight: "800",
      color: Colors.ink,
      letterSpacing: -0.4,
      textAlign: "center",
      marginBottom: 8,
    },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 18,
      padding: 18,
    },
    iconWrap: {
      width: 52,
      height: 52,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    cardTitle: { fontSize: 17, fontWeight: "800", color: Colors.ink, marginBottom: 4 },
    cardText: { fontSize: 13, color: Colors.inkSoft, lineHeight: 19 },
    helper: { fontSize: 12, color: Colors.inkMuted, textAlign: "center", marginTop: 8 },
  });

const styles = makeStyles(Colors);
