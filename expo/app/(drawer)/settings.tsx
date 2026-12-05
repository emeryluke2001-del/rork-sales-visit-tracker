import { router } from "expo-router";
import { Building2, ChevronRight, Pencil, Plus, Shield, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Colors, { type ThemeColors } from "@/constants/colors";
import DrawerMenuButton from "@/components/DrawerMenuButton";
import { useSettings } from "@/providers/SettingsProvider";
import { usePresets } from "@/providers/PresetsProvider";
import { BusinessMode } from "@/types/settings";
import { parseMoneyInput } from "@/utils/money";

const MODES: { key: BusinessMode; label: string }[] = [
  { key: "sales", label: "Sales" },
  { key: "routes", label: "Routes" },
  { key: "both", label: "Both" },
];

// Quick-fill shortcuts for the free-text business type field.
const BIZ_TYPES = ["Lawn care", "Landscaping", "Cleaning", "Handyman", "Sales"];

function PresetRow({
  name,
  color,
  defaultPrice,
  onName,
  onPrice,
  onDelete,
}: {
  name: string;
  color: string;
  defaultPrice: number;
  onName: (t: string) => void;
  onPrice: (n: number) => void;
  onDelete: () => void;
}) {
  const styles = makeStyles(Colors);
  // Local drafts: the preset only updates on blur / done, not per keystroke.
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [price, setPrice] = useState<string>(String(defaultPrice));

  const commitName = () => {
    // Also catches rows added and left untouched with a blank name.
    const t = (nameDraft ?? name).trim();
    if (t === "") {
      // Blank or spaces-only names are never kept: show why, keep the draft.
      setNameError("Service name can't be empty");
      return;
    }
    setNameError(null);
    setNameDraft(null);
    if (t !== name) onName(t);
  };

  const commitPrice = (text: string) => {
    const v = parseMoneyInput(text);
    if (v === null) {
      setPrice(String(defaultPrice));
      onPrice(defaultPrice);
    } else {
      setPrice(String(v));
      onPrice(v);
    }
  };

  return (
    <View>
    <View style={styles.presetRow}>
      <View style={[styles.presetDot, { backgroundColor: color }]} />
      <TextInput
        value={nameDraft ?? name}
        onChangeText={(t) => {
          setNameDraft(t);
          if (nameError) setNameError(null);
        }}
        onEndEditing={commitName}
        onBlur={commitName}
        placeholder="Service name"
        placeholderTextColor={Colors.inkMuted}
        style={styles.presetNameInput}
        testID={`preset-name-${name}`}
      />
      <TextInput
        value={price}
        onChangeText={setPrice}
        onEndEditing={(e) => commitPrice(e.nativeEvent.text)}
        onBlur={() => commitPrice(price)}
        keyboardType="decimal-pad"
        style={styles.presetPriceInput}
        testID={`preset-price-${name}`}
      />
      <Pressable onPress={onDelete} hitSlop={8} testID={`preset-delete-${name}`}>
        <Trash2 size={16} color={Colors.danger} />
      </Pressable>
    </View>
    {nameError ? (
      <Text
        style={{
          fontSize: 11,
          fontWeight: "600",
          color: Colors.danger,
          marginTop: -2,
          marginBottom: 4,
          marginLeft: 20,
        }}
      >
        {nameError}
      </Text>
    ) : null}
    </View>
  );
}

export default function SettingsScreen() {
  const styles = makeStyles(Colors);
  const { settings, updateSettings } = useSettings();
  const {
    presets,
    addPreset,
    updatePreset,
    deletePreset,
    addStarterSet,
  } = usePresets();

  const mode: BusinessMode = settings?.businessMode ?? "sales";
  const routesOn = mode === "routes" || mode === "both";
  const sorted = [...presets].sort((a, b) => a.sortOrder - b.sortOrder);
  // Business banner: collapsed shows the name + type; tap opens the editor.
  const [bizOpen, setBizOpen] = useState<boolean>(false);
  const bizName = (settings?.myBusinessName ?? "").trim();
  const bizType = (settings?.businessType ?? "").trim();

  const confirmDeletePreset = (id: string, name: string) => {
    Alert.alert("Delete service?", `"${name}" will be removed. Logged jobs are not affected.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deletePreset(id) },
    ]);
  };

  const modeHint =
    mode === "sales"
      ? "Sales visits and job pipeline only."
      : mode === "routes"
        ? "Recurring service routes and billing only."
        : "Sales and service routes together.";

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: Colors.cream }]} edges={["top"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <DrawerMenuButton />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: Colors.ink }]}>Settings</Text>
            <Text style={[styles.subtitle, { color: Colors.inkSoft }]}>Business type and app info</Text>
          </View>
        </View>

        {/* Business banner — the name every invoice is sent from.
            One business today; a second can be added alongside it later. */}
        <Pressable
          onPress={() => setBizOpen((v) => !v)}
          style={[styles.bannerCard, { backgroundColor: Colors.navy }]}
          testID="business-banner"
        >
          <View style={styles.bannerTop}>
            <View style={styles.bannerIcon}>
              <Building2 size={18} color={Colors.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerLabel}>YOUR BUSINESS</Text>
              <Text style={styles.bannerName} numberOfLines={1}>
                {bizName || "Set your business name"}
              </Text>
              <Text style={styles.bannerType} numberOfLines={1}>
                {bizType ||
                  (bizName
                    ? "Tap to add its type"
                    : "Tap to add — invoices use it automatically")}
              </Text>
            </View>
            <Pencil size={16} color="rgba(250,247,242,0.7)" />
          </View>
        </Pressable>
        {bizOpen ? (
          <View style={[styles.card, { backgroundColor: Colors.paper, borderColor: Colors.line }]}>
            <Text style={[styles.fieldLabel, { color: Colors.ink }]}>Business name</Text>
            <TextInput
              value={settings?.myBusinessName ?? ""}
              onChangeText={(t) => updateSettings({ myBusinessName: t })}
              placeholder="e.g. Smith Lawn Care"
              placeholderTextColor={Colors.inkMuted}
              style={[styles.input, { color: Colors.ink }]}
              testID="input-banner-business-name"
            />
            <Text style={[styles.fieldLabel, { color: Colors.ink, marginTop: 14 }]}>
              Business type
            </Text>
            <TextInput
              value={settings?.businessType ?? ""}
              onChangeText={(t) => updateSettings({ businessType: t })}
              placeholder="e.g. Lawn care"
              placeholderTextColor={Colors.inkMuted}
              style={[styles.input, { color: Colors.ink }]}
              testID="input-business-type"
            />
            <View style={styles.bizTypeRow}>
              {BIZ_TYPES.map((t) => {
                const active = bizType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => updateSettings({ businessType: t })}
                    style={[styles.bizTypeChip, active && styles.bizTypeChipActive]}
                    testID={`business-type-${t}`}
                  >
                    <Text
                      style={[
                        styles.segText,
                        active && styles.segTextActive,
                      ]}
                    >
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.modeHint, { color: Colors.inkMuted }]}>
              This name fills the "From" line on every invoice automatically.
            </Text>
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, { color: Colors.inkSoft }]}>Business type</Text>
        <View style={[styles.card, { backgroundColor: Colors.paper, borderColor: Colors.line }]}>
          <View style={styles.segRow}>
            {MODES.map((m) => {
              const active = mode === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => updateSettings({ businessMode: m.key })}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                  testID={`business-mode-${m.key}`}
                >
                  <Text style={[styles.segText, active && styles.segTextActive]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.modeHint, { color: Colors.inkMuted }]}>{modeHint}</Text>
        </View>

        {routesOn ? (
          <>
            <Text style={[styles.sectionTitle, { color: Colors.inkSoft }]}>Crew</Text>
            <View style={[styles.card, { backgroundColor: Colors.paper, borderColor: Colors.line }]}>
              <Text style={[styles.fieldLabel, { color: Colors.ink }]}>Crew member name</Text>
              <TextInput
                value={settings?.crewMemberName ?? ""}
                onChangeText={(t) => updateSettings({ crewMemberName: t })}
                placeholder="e.g. Mike"
                placeholderTextColor={Colors.inkMuted}
                style={[styles.input, { color: Colors.ink }]}
                testID="input-crew-name"
              />
              <Text style={[styles.modeHint, { color: Colors.inkMuted }]}>
                Recorded on one-tap service jobs.
              </Text>
            </View>

            <Text style={[styles.sectionTitle, { color: Colors.inkSoft }]}>Invoice</Text>
            <View style={[styles.card, { backgroundColor: Colors.paper, borderColor: Colors.line }]}>
              <Text style={[styles.fieldLabel, { color: Colors.ink }]}>Your business name</Text>
              <TextInput
                value={settings?.myBusinessName ?? ""}
                onChangeText={(t) => updateSettings({ myBusinessName: t })}
                placeholder="e.g. Smith Lawn Care"
                placeholderTextColor={Colors.inkMuted}
                style={[styles.input, { color: Colors.ink }]}
                testID="input-my-business-name"
              />
              <Text style={[styles.fieldLabel, { color: Colors.ink, marginTop: 14 }]}>
                Thank-you message
              </Text>
              <TextInput
                value={settings?.invoiceThankYou ?? ""}
                onChangeText={(t) => updateSettings({ invoiceThankYou: t })}
                placeholder="Thank you for your business!"
                placeholderTextColor={Colors.inkMuted}
                style={[styles.input, styles.textarea, { color: Colors.ink }]}
                multiline
                testID="input-invoice-thank-you"
              />
              <Text style={[styles.fieldLabel, { color: Colors.ink, marginTop: 14 }]}>
                Payment instructions
              </Text>
              <TextInput
                value={settings?.invoicePayInstructions ?? ""}
                onChangeText={(t) => updateSettings({ invoicePayInstructions: t })}
                placeholder="Payment due on receipt. Venmo @…, check made out to…"
                placeholderTextColor={Colors.inkMuted}
                style={[styles.input, styles.textarea, { color: Colors.ink }]}
                multiline
                testID="input-invoice-pay"
              />
              <Text style={[styles.modeHint, { color: Colors.inkMuted }]}>
                The base for every invoice. Invoice #, date, From and PO can still be adjusted
                per invoice before sharing the PDF.
              </Text>
            </View>

            <Text style={[styles.sectionTitle, { color: Colors.inkSoft }]}>Services</Text>
            <View style={[styles.card, { backgroundColor: Colors.paper, borderColor: Colors.line }]}>
              {sorted.length === 0 ? (
                <Pressable onPress={addStarterSet} style={styles.starterBtn} testID="add-starter-set">
                  <Plus size={16} color={Colors.brandText} />
                  <Text style={[styles.starterText, { color: Colors.brandText }]}>
                    Add lawn-care starter set (Mowed, Edged, Leaf cleanup)
                  </Text>
                </Pressable>
              ) : (
                <View style={{ gap: 2 }}>
                  {sorted.map((p) => (
                    <PresetRow
                      key={p.id}
                      name={p.name}
                      color={p.color}
                      defaultPrice={p.defaultPrice}
                      onName={(t) => updatePreset(p.id, { name: t })}
                      onPrice={(n) => updatePreset(p.id, { defaultPrice: n })}
                      onDelete={() => confirmDeletePreset(p.id, p.name || "service")}
                    />
                  ))}
                  <Pressable
                    onPress={() =>
                      // Starts blank (shown as the placeholder): an unnamed
                      // row is an error on blur and is dropped on reload.
                      addPreset({ name: "", defaultPrice: 0 })
                    }
                    style={styles.addRow}
                    testID="add-preset"
                  >
                    <Plus size={15} color={Colors.navy} />
                    <Text style={[styles.addRowText, { color: Colors.navy }]}>Add service</Text>
                  </Pressable>
                </View>
              )}
              {sorted.length > 0 ? (
                <Text style={[styles.modeHint, { color: Colors.inkMuted, marginTop: 8 }]}>
                  {presets.length} service{presets.length === 1 ? "" : "s"} · tap "Log service" on
                  an account to log a completed job. Per-account prices are set on the same
                  screen.
                </Text>
              ) : null}
            </View>
          </>
        ) : null}

        <Text style={[styles.sectionTitle, { color: Colors.inkSoft }]}>About</Text>
        <View style={[styles.card, { backgroundColor: Colors.paper, borderColor: Colors.line }]}>
          <Pressable
            onPress={() => router.push("/privacy")}
            style={styles.linkRow}
            testID="settings-privacy-link"
          >
            <View style={[styles.linkIcon, { backgroundColor: "rgba(17,115,66,0.10)" }]}>
              <Shield size={18} color={Colors.brandText} />
            </View>
            <Text style={[styles.linkLabel, { color: Colors.ink }]}>Privacy Policy</Text>
            <ChevronRight size={18} color={Colors.inkMuted} />
          </Pressable>
        </View>
        <Text style={[styles.footer, { color: Colors.inkMuted }]}>
          Sales Manager keeps everything on this device. No account, no cloud.
        </Text>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    content: { padding: 20, paddingBottom: 40 },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      marginLeft: -8,
      marginBottom: 16,
    },
    title: { fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
    subtitle: { fontSize: 12, marginTop: 2 },
    sectionTitle: {
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.8,
      textTransform: "uppercase",
      marginBottom: 10,
      marginTop: 8,
    },
    card: {
      borderRadius: 16,
      borderWidth: 1,
      padding: 14,
      marginBottom: 6,
    },
    bannerCard: {
      borderRadius: 16,
      padding: 16,
      marginBottom: 12,
    },
    bannerTop: { flexDirection: "row", alignItems: "center", gap: 12 },
    bannerIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: "rgba(250,247,242,0.14)",
      alignItems: "center",
      justifyContent: "center",
    },
    bannerLabel: {
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 1.2,
      color: "rgba(250,247,242,0.65)",
    },
    bannerName: {
      fontSize: 19,
      fontWeight: "800",
      letterSpacing: -0.3,
      color: Colors.onPrimary,
      marginTop: 2,
    },
    bannerType: {
      fontSize: 12,
      color: "rgba(250,247,242,0.75)",
      marginTop: 2,
    },
    bizTypeRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 10,
    },
    bizTypeChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.cream,
    },
    bizTypeChipActive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
    segRow: { flexDirection: "row", gap: 6 },
    segBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: "center",
      backgroundColor: Colors.cream,
    },
    segBtnActive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
    segText: { fontSize: 13, fontWeight: "700", color: Colors.inkSoft },
    segTextActive: { color: Colors.onPrimary },
    modeHint: { fontSize: 12, marginTop: 8, lineHeight: 18 },
    fieldLabel: { fontSize: 13, fontWeight: "700", marginBottom: 8 },
    input: {
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 14,
      backgroundColor: Colors.cream,
    },
    textarea: { minHeight: 70, textAlignVertical: "top" },
    starterBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
    },
    starterText: { fontSize: 13, fontWeight: "700", flex: 1 },
    presetRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 6,
    },
    presetDot: { width: 8, height: 8, borderRadius: 4 },
    presetNameInput: {
      flex: 1,
      fontSize: 14,
      fontWeight: "600",
      color: Colors.ink,
      borderBottomWidth: 1,
      borderBottomColor: Colors.line,
      paddingVertical: 4,
    },
    presetPriceInput: {
      width: 64,
      fontSize: 14,
      color: Colors.ink,
      borderBottomWidth: 1,
      borderBottomColor: Colors.line,
      paddingVertical: 4,
      textAlign: "right",
    },
    addRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 10,
      marginTop: 4,
    },
    addRowText: { fontSize: 14, fontWeight: "700" },
    linkRow: {
      flexDirection: "row",
      alignItems: "center",
      padding: 4,
      gap: 12,
    },
    linkIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    linkLabel: { flex: 1, fontSize: 15, fontWeight: "600" },
    footer: { fontSize: 12, textAlign: "center", marginTop: 16 },
  });
