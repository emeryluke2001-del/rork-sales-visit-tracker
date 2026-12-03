import React from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { Stack, router } from "expo-router";
import { Shield, Trash2 } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useLocations } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { useDayNotes } from "@/providers/DayNotesProvider";
import { usePresets } from "@/providers/PresetsProvider";
import { useInvoices } from "@/providers/InvoicesProvider";
import { useSettings, suppressSettingsSeed } from "@/providers/SettingsProvider";
import { todayKey, keyToDisplay } from "@/utils/serviceSchedule";

// Every storage key the app writes — cleared by hand after the deletes so no
// half-written record survives (the providers write asynchronously).
const ALL_KEYS = [
  "routelog.locations.v1",
  "rork.jobs.v1",
  "routelog.daynotes.v1",
  "salesmanager.settings.v1",
  "salesmanager.presets.v1",
  "routelog.routeorder.v1",
  "salesmanager.invoices.v1",
];

export default function PrivacyPolicyScreen() {
  const styles = makeStyles(Colors);
  const qc = useQueryClient();
  const { locations, deleteAllData } = useLocations();
  const { deleteAllJobs } = useJobs();
  const { deleteAllNotes } = useDayNotes();
  const { deleteAllPresets } = usePresets();
  const { deleteAllInvoices } = useInvoices();
  const { deleteSettings } = useSettings();

  const confirmDeleteAll = () => {
    Alert.alert(
      "Delete account & data?",
      "This will permanently erase all locations, contacts, visits, jobs, routes, services, invoices, and notes stored on this device. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Everything",
          style: "destructive",
          onPress: async () => {
            // From here on, empty storage must mean onboarding: no re-seed.
            suppressSettingsSeed();
            // Await every delete so no late write can restore data or
            // trigger the existing-user seed, then remove settings and
            // wipe every key outright.
            await Promise.allSettled([
              deleteAllJobs(),
              deleteAllData(),
              deleteAllNotes(),
              deleteAllPresets(),
              deleteAllInvoices(),
            ]);
            await deleteSettings();
            try {
              await AsyncStorage.multiRemove(ALL_KEYS);
            } catch (e) {
              console.log("[privacy] key wipe error", e);
            }
            // Reset every in-memory cache, then make the routing decision
            // deterministic: with settings explicitly null, Index sends the
            // app straight to the onboarding/welcome screen — never a stale,
            // emptied workspace.
            qc.clear();
            qc.setQueryData(["settings"], null);
            qc.setQueryData(["locations"], []);
            qc.setQueryData(["jobs"], []);
            qc.setQueryData(["daynotes"], []);
            qc.setQueryData(["presets"], []);
            qc.setQueryData(["routeOrder"], []);
            qc.setQueryData(["invoices"], []);
            router.replace("/onboarding");
          },
        },
      ]
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: "Privacy Policy" }} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        testID="privacy-policy-scroll"
      >
        <View style={styles.header}>
          <View style={styles.iconWrap}>
            <Shield color={Colors.navy} size={28} />
          </View>
          <Text style={styles.title}>Privacy Policy</Text>
          <Text style={styles.updated}>Last updated: {keyToDisplay(todayKey())}</Text>
        </View>

        <Section title="Overview">
          Sales Manager (&quot;we&quot;, &quot;the app&quot;) helps salespeople
          track business locations, contacts, visits, and notes. We respect
          your privacy and are committed to protecting it.
        </Section>

        <Section title="Information We Collect">
          All data you enter — including location names, addresses, contact
          details, notes, visit history, jobs, routes, and invoices — is
          stored locally on your device. We do not collect, transmit, or sell
          your personal information.
        </Section>

        <Section title="Manual CSV Export">
          Exporting to Google Sheets is manual and starts with you: the app
          copies CSV text to your clipboard or saves a CSV file that you share
          yourself. Nothing is sent anywhere unless you choose to send it.
        </Section>

        <Section title="Data Stays on Your Device">
          All data stays only on this device. The app has no servers and does
          not access your location, contacts, camera, or photos.
        </Section>

        <Section title="Data Security">
          Your data is stored securely on your device. We recommend using
          device-level security (passcode, Face ID, Touch ID) to protect your
          information.
        </Section>

        <Section title="Children's Privacy">
          This app is not intended for children under 13. We do not knowingly
          collect information from children.
        </Section>

        <Section title="Changes to This Policy">
          We may update this policy from time to time. Changes will be posted
          in the app with an updated date.
        </Section>

        <Section title="Contact">
          If you have any questions about this Privacy Policy, contact us at{" "}
          <Text
            style={styles.emailLink}
            onPress={() => {
              import("react-native").then(({ Linking }) =>
                Linking.openURL("mailto:emeryluke2001@gmail.com").catch(() => {})
              );
            }}
          >
            emeryluke2001@gmail.com
          </Text>
          .
        </Section>

        <View style={[styles.section, styles.deleteSection]}>
          <Text style={styles.sectionTitle}>Delete Account &amp; Data</Text>
          <Text style={styles.sectionBody}>
            Sales Manager has no accounts — everything lives on this device.
            Deleting erases all {locations.length} location
            {locations.length === 1 ? "" : "s"}, visits, jobs, and notes
            permanently.
          </Text>
          <Pressable
            onPress={confirmDeleteAll}
            style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.85 }]}
            testID="delete-account-data"
          >
            <Trash2 size={16} color={Colors.danger} />
            <Text style={styles.deleteBtnText}>Delete Account &amp; Data</Text>
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            By using Sales Manager, you agree to this Privacy Policy.
          </Text>
        </View>
      </ScrollView>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = makeStyles(Colors);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionBody}>{children}</Text>
    </View>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.cream,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  header: {
    alignItems: "flex-start",
    marginBottom: 24,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: Colors.paper,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.line,
    marginBottom: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: Colors.ink,
    letterSpacing: -0.5,
  },
  updated: {
    marginTop: 4,
    fontSize: 13,
    color: Colors.inkMuted,
  },
  section: {
    backgroundColor: Colors.paper,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: Colors.navy,
    marginBottom: 6,
  },
  sectionBody: {
    fontSize: 14,
    lineHeight: 21,
    color: Colors.inkSoft,
  },
  footer: {
    marginTop: 16,
    paddingHorizontal: 8,
  },
  deleteSection: {
    borderColor: "rgba(239,68,68,0.35)",
  },
  emailLink: {
    color: Colors.navy,
    fontWeight: "600",
  },
  deleteBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.danger,
    backgroundColor: "rgba(239,68,68,0.12)",
  },
  deleteBtnText: {
    color: Colors.danger,
    fontSize: 14,
    fontWeight: "700",
  },
  footerText: {
    fontSize: 12,
    color: Colors.inkMuted,
    textAlign: "center",
  },
  });
