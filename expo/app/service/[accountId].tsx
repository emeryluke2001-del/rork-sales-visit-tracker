import { useLocalSearchParams, router } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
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
import * as Haptics from "expo-haptics";
import { Check, Pencil, Undo2, Wrench } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { Preset } from "@/types/preset";
import { formatMoney } from "@/types/job";
import { useLocationById, useLocations } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { usePresets } from "@/providers/PresetsProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { todayKey } from "@/utils/serviceSchedule";
import { parseMoneyInput } from "@/utils/money";

interface Snack {
  ids: string[];
  text: string;
}

export default function LogServiceScreen() {
  const styles = makeStyles(Colors);
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const location = useLocationById(accountId);
  const { presets } = usePresets();
  const { addJob, deleteJob } = useJobs();
  const { settings } = useSettings();
  const { updateLocation } = useLocations();

  const [multi, setMulti] = useState<boolean>(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [snack, setSnack] = useState<Snack | null>(null);
  // Local price text per preset, committed to the store when it parses.
  const [priceText, setPriceText] = useState<Record<string, string>>({});
  const snackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (snackTimer.current) clearTimeout(snackTimer.current);
    },
    []
  );

  const sorted = useMemo(() => presets.slice().sort((a, b) => a.sortOrder - b.sortOrder), [presets]);
  const selectedPresets = sorted.filter((p) => selected[p.id]);
  const selectedTotal = selectedPresets.reduce((a, p) => {
    const draft = priceText[p.id];
    if (draft !== undefined && draft.trim() !== "") {
      const v = parseMoneyInput(draft.trim());
      if (v !== null) return a + v;
    }
    return a + (location?.presetPriceOverrides?.[p.id] ?? p.defaultPrice);
  }, 0);

  if (!location || !location.isAccount) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: Colors.cream }]} edges={["top", "bottom"]}>
        <Text style={styles.emptyText}>Account not found</Text>
      </SafeAreaView>
    );
  }

  // A typed price that parses wins immediately, so chips, the batch total and
  // logged jobs all use it even before the store update re-renders.
  const priceFor = (p: Preset): number => {
    const draft = priceText[p.id];
    if (draft !== undefined && draft.trim() !== "") {
      const v = parseMoneyInput(draft.trim());
      if (v !== null) return v;
    }
    return location.presetPriceOverrides?.[p.id] ?? p.defaultPrice;
  };

  const showSnack = (ids: string[], text: string) => {
    if (snackTimer.current) clearTimeout(snackTimer.current);
    setSnack({ ids, text });
    snackTimer.current = setTimeout(() => setSnack(null), 5000);
  };

  const makeJob = (p: Preset) => {
    return addJob({
      accountId: location.id,
      title: p.name,
      description: "",
      amount: priceFor(p),
      stage: "completed",
      completedDate: todayKey(),
      notes: p.notesTemplate ?? "",
      presetId: p.id,
      ...(settings?.crewMemberName ? { loggedBy: settings.crewMemberName } : {}),
    });
  };

  const onPresetTap = (p: Preset) => {
    Haptics.selectionAsync().catch(() => {});
    if (multi) {
      setSelected((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
      return;
    }
    // Tapping a chip doesn't blur the price field (the keyboard stays up),
    // so commit any pending draft here or the override never saves.
    if (priceText[p.id] !== undefined) commitPrice(p, priceText[p.id]);
    const job = makeJob(p);
    showSnack([job.id], `Logged ${p.name} · ${formatMoney(job.amount)}`);
  };

  // The field starts empty with the default as placeholder, so typing never
  // appends to the old value; a stored override shows as its own text.
  const priceDisplay = (p: Preset): string => {
    const override = location.presetPriceOverrides?.[p.id];
    return priceText[p.id] ?? (override != null ? String(override) : "");
  };

  const commitPrice = (p: Preset, text: string) => {
    const raw = text.trim();
    const next = { ...(location.presetPriceOverrides ?? {}) };
    if (raw === "") {
      // Cleared field: drop the override so the default price applies again.
      if (next[p.id] !== undefined) {
        delete next[p.id];
        updateLocation(location.id, { presetPriceOverrides: next });
      }
      setPriceText((prev) => ({ ...prev, [p.id]: "" }));
      return;
    }
    const val = parseMoneyInput(raw);
    if (val === null) return; // invalid draft stays in the field; nothing saved
    if (next[p.id] !== val) {
      next[p.id] = val;
      updateLocation(location.id, { presetPriceOverrides: next });
    }
    setPriceText((prev) => ({ ...prev, [p.id]: String(val) }));
  };

  const saveBatch = () => {
    if (selectedPresets.length === 0) return;
    const created = selectedPresets.map((p) => {
      if (priceText[p.id] !== undefined) commitPrice(p, priceText[p.id]);
      return makeJob(p);
    });
    const total = created.reduce((a, j) => a + j.amount, 0);
    setSelected({});
    showSnack(
      created.map((j) => j.id),
      `Saved ${created.length} job${created.length === 1 ? "" : "s"} · ${formatMoney(total)}`
    );
  };

  const undo = () => {
    if (!snack) return;
    snack.ids.forEach((id) => deleteJob(id));
    if (snackTimer.current) clearTimeout(snackTimer.current);
    setSnack(null);
  };

  const snackEdit = () => {
    if (snack && snack.ids.length === 1) {
      const id = snack.ids[0];
      if (snackTimer.current) clearTimeout(snackTimer.current);
      setSnack(null);
      router.push(`/job/edit/${id}`);
    }
  };

  const saveBarVisible = multi && selectedPresets.length > 0;

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.accountName} numberOfLines={1}>
            {location.businessName}
          </Text>

          {presets.length === 0 ? (
            <Text style={styles.hint}>
              No services yet. Add services in Settings — try the lawn-care starter set.
            </Text>
          ) : (
            <>
              <View style={styles.presetHeader}>
                <Text style={styles.sectionText}>
                  {multi ? "Tap each service, then save" : "Tap a service to log it"}
                </Text>
                <Pressable
                  onPress={() => {
                    setSelected({});
                    setMulti((m) => !m);
                  }}
                  style={[styles.multiToggle, multi && styles.multiToggleOn]}
                  testID="multi-select-toggle"
                >
                  {multi ? <Check size={12} color={Colors.onPrimary} strokeWidth={3} /> : null}
                  <Text style={[styles.multiText, multi && styles.multiTextOn]}>Multi</Text>
                </Pressable>
              </View>
              <View style={styles.presetWrap}>
                {sorted.map((p) => {
                  const active = !!selected[p.id];
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => onPresetTap(p)}
                      style={[styles.presetBtn, active && styles.presetBtnActive]}
                      testID={`preset-${p.id}`}
                    >
                      <View style={[styles.presetDot, { backgroundColor: p.color }]} />
                      <Text style={styles.presetName} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={styles.presetPrice}>{formatMoney(priceFor(p))}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Price overrides */}
              <Text style={[styles.sectionText, { marginTop: 20 }]}>
                Default prices for this account (blank = the service's default)
              </Text>
              {sorted.map((p) => (
                <View key={p.id} style={styles.priceRow}>
                  <Text style={styles.priceName} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.priceDefault}>default {formatMoney(p.defaultPrice)}</Text>
                  <TextInput
                    value={priceDisplay(p)}
                    onChangeText={(t) => setPriceText((prev) => ({ ...prev, [p.id]: t }))}
                    onEndEditing={(e) => commitPrice(p, e.nativeEvent.text)}
                    onBlur={() => commitPrice(p, priceText[p.id] ?? priceDisplay(p))}
                    placeholder={String(p.defaultPrice)}
                    placeholderTextColor={Colors.inkMuted}
                    style={styles.priceInput}
                    keyboardType="decimal-pad"
                    testID={`price-override-${p.id}`}
                  />
                </View>
              ))}
              <Text style={styles.hint}>
                Saved for this account: leave a price in here and every time you log that service
                for this account it uses it. Clear a price to go back to the service's default.
              </Text>
            </>
          )}
        </ScrollView>

        {/* Sticky bottom bars: multi-select save bar + undo snackbar */}
        {saveBarVisible || snack ? (
          <View style={styles.bottomBar} pointerEvents="box-none">
            {saveBarVisible ? (
              <Pressable onPress={saveBatch} style={styles.saveBar} testID="save-batch-bar">
                <Wrench size={18} color={Colors.onPrimary} />
                <Text style={styles.saveBarText}>
                  Save {selectedPresets.length} job{selectedPresets.length === 1 ? "" : "s"} ·{" "}
                  {formatMoney(selectedTotal)}
                </Text>
              </Pressable>
            ) : null}

            {snack ? (
              <View style={[styles.snackbar, saveBarVisible && { marginTop: 10 }]}>
                <Text style={styles.snackText} numberOfLines={1}>
                  {snack.text}
                </Text>
                <View style={styles.snackActions}>
                  {snack.ids.length === 1 ? (
                    <Pressable onPress={snackEdit} hitSlop={8} testID="snack-edit">
                      <Pencil size={17} color={Colors.onPrimary} />
                    </Pressable>
                  ) : null}
                  <Pressable onPress={undo} hitSlop={8} style={styles.snackUndo} testID="snack-undo">
                    <Undo2 size={17} color={Colors.onPrimary} />
                    <Text style={styles.snackUndoText}>Undo</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.cream },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    emptyText: { fontSize: 13, color: Colors.inkMuted, textAlign: "center" },
    content: { padding: 20, paddingBottom: 40 },
    accountName: {
      fontSize: 20,
      fontWeight: "800",
      color: Colors.ink,
      letterSpacing: -0.3,
      marginBottom: 14,
    },
    sectionText: { fontSize: 13, fontWeight: "700", color: Colors.ink },
    presetHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
      gap: 8,
    },
    multiToggle: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.paper,
    },
    multiToggleOn: { backgroundColor: Colors.brand, borderColor: Colors.brand },
    multiText: { fontSize: 11, fontWeight: "800", color: Colors.inkSoft },
    multiTextOn: { color: Colors.onPrimary },
    presetWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    presetBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: Colors.line,
      backgroundColor: Colors.paper,
    },
    presetBtnActive: { borderColor: Colors.brand, borderWidth: 2 },
    presetDot: { width: 8, height: 8, borderRadius: 4 },
    presetName: { fontSize: 13, fontWeight: "700", color: Colors.ink },
    presetPrice: { fontSize: 12, fontWeight: "700", color: Colors.inkSoft },
    hint: { fontSize: 12, color: Colors.inkMuted, lineHeight: 18 },
    priceRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 6,
    },
    priceName: { flex: 1, fontSize: 13, fontWeight: "600", color: Colors.ink },
    priceDefault: { fontSize: 11, color: Colors.inkMuted },
    priceInput: {
      width: 80,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 10,
      paddingVertical: 6,
      paddingHorizontal: 10,
      fontSize: 13,
      color: Colors.ink,
      backgroundColor: Colors.paper,
      textAlign: "right",
    },
    bottomBar: { paddingHorizontal: 20, paddingBottom: 12 },
    saveBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: Colors.brand,
      borderRadius: 16,
      paddingVertical: 15,
      paddingHorizontal: 20,
    },
    saveBarText: { color: Colors.onPrimary, fontSize: 15, fontWeight: "800" },
    snackbar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: Colors.navyDeep,
      borderRadius: 14,
      paddingVertical: 12,
      paddingHorizontal: 16,
    },
    snackText: { flex: 1, color: Colors.onPrimary, fontSize: 13, fontWeight: "600" },
    snackActions: { flexDirection: "row", alignItems: "center", gap: 14 },
    snackUndo: { flexDirection: "row", alignItems: "center", gap: 4 },
    snackUndoText: { color: Colors.onPrimary, fontSize: 13, fontWeight: "800" },
  });
