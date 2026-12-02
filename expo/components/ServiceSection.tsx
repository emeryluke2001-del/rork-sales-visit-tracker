import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Check, Pencil, Undo2, Wrench } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { Location, ServiceFrequency } from "@/types/location";
import { Preset } from "@/types/preset";
import { formatMoney } from "@/types/job";
import { useLocations } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { usePresets } from "@/providers/PresetsProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { todayKey } from "@/utils/serviceSchedule";

const FREQUENCY_OPTIONS: { key: ServiceFrequency; label: string }[] = [
  { key: "none", label: "None" },
  { key: "weekly", label: "Weekly" },
  { key: "biweekly", label: "2 weeks" },
  { key: "every_n_days", label: "N days" },
];

interface Props {
  location: Location;
}

interface Snack {
  ids: string[];
  text: string;
}

export default function ServiceSection({ location }: Props) {
  const styles = makeStyles(Colors);
  const { presets } = usePresets();
  const { addJob, deleteJob } = useJobs();
  const { updateLocation } = useLocations();
  const { settings } = useSettings();

  const [multi, setMulti] = useState<boolean>(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [snack, setSnack] = useState<Snack | null>(null);
  const [nDaysText, setNDaysText] = useState<string>(
    location.serviceIntervalDays ? String(location.serviceIntervalDays) : ""
  );
  // Local price text per preset, committed to the store when it parses.
  const [priceText, setPriceText] = useState<Record<string, string>>({});
  const snackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (snackTimer.current) clearTimeout(snackTimer.current);
    },
    []
  );

  const frequency: ServiceFrequency = location.serviceFrequency ?? "none";
  const sorted = useMemo(() => presets.slice().sort((a, b) => a.sortOrder - b.sortOrder), [presets]);
  const selectedPresets = sorted.filter((p) => selected[p.id]);
  const selectedTotal = selectedPresets.reduce(
    (a, p) => a + (location.presetPriceOverrides?.[p.id] ?? p.defaultPrice),
    0
  );

  const showSnack = (ids: string[], text: string) => {
    if (snackTimer.current) clearTimeout(snackTimer.current);
    setSnack({ ids, text });
    snackTimer.current = setTimeout(() => setSnack(null), 5000);
  };

  const priceFor = (p: Preset): number =>
    location.presetPriceOverrides?.[p.id] ?? p.defaultPrice;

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

  const haptic = () => {
    Haptics.selectionAsync().catch(() => {});
  };

  const onPresetTap = (p: Preset) => {
    haptic();
    if (multi) {
      setSelected((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
      return;
    }
    const job = makeJob(p);
    showSnack([job.id], `Logged ${p.name} · ${formatMoney(job.amount)}`);
  };

  const setFrequency = (f: ServiceFrequency) => {
    haptic();
    const patch: Partial<Location> = { serviceFrequency: f };
    if (f === "every_n_days") {
      const n = parseInt(nDaysText, 10);
      if (n > 0) patch.serviceIntervalDays = n;
    }
    updateLocation(location.id, patch);
  };

  const commitNDays = (text: string) => {
    setNDaysText(text);
    const n = parseInt(text.replace(/[^0-9]/g, ""), 10);
    if (n > 0 && frequency === "every_n_days") {
      updateLocation(location.id, { serviceIntervalDays: n });
    }
  };

  const priceDisplay = (p: Preset): string => priceText[p.id] ?? String(priceFor(p));

  const commitPrice = (p: Preset, text: string) => {
    setPriceText((prev) => ({ ...prev, [p.id]: text }));
    const raw = text.trim();
    const next = { ...(location.presetPriceOverrides ?? {}) };
    if (raw === "") {
      delete next[p.id];
      updateLocation(location.id, { presetPriceOverrides: next });
      return;
    }
    const val = parseFloat(raw.replace(/[^0-9.]/g, ""));
    if (!isNaN(val)) {
      next[p.id] = val;
      updateLocation(location.id, { presetPriceOverrides: next });
    }
  };

  const saveBatch = () => {
    if (selectedPresets.length === 0) return;
    const created = selectedPresets.map(makeJob);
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

  // The sticky bars must not exist when unused: a mounted transparent Modal
  // covers the whole window and blocks every tap on the screen underneath.
  const barVisible = (multi && selectedPresets.length > 0) || !!snack;

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>SERVICE</Text>

      {/* Frequency */}
      <Text style={styles.fieldLabel}>Service frequency</Text>
      <View style={styles.segRow}>
        {FREQUENCY_OPTIONS.map((opt) => {
          const active = frequency === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => setFrequency(opt.key)}
              style={[styles.segBtn, active && styles.segBtnActive]}
              testID={`freq-${opt.key}`}
            >
              <Text style={[styles.segText, active && styles.segTextActive]}>{opt.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {frequency === "every_n_days" ? (
        <View style={styles.nDaysRow}>
          <Text style={styles.nDaysLabel}>Every</Text>
          <TextInput
            value={nDaysText}
            onChangeText={commitNDays}
            placeholder="14"
            placeholderTextColor={Colors.inkMuted}
            style={styles.nDaysInput}
            keyboardType="number-pad"
            testID="input-interval-days"
          />
          <Text style={styles.nDaysLabel}>days</Text>
        </View>
      ) : null}

      {/* Presets */}
      {presets.length === 0 ? (
        <Text style={styles.hint}>
          No services yet. Add services in Settings — try the lawn-care starter set.
        </Text>
      ) : (
        <>
          <View style={styles.presetHeader}>
            <Text style={styles.fieldLabel}>
              Log a service{multi ? " · tap to select" : " · one tap"}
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
          <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Prices (blank = default)</Text>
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
                placeholder={String(p.defaultPrice)}
                placeholderTextColor={Colors.inkMuted}
                style={styles.priceInput}
                keyboardType="decimal-pad"
                testID={`price-override-${p.id}`}
              />
            </View>
          ))}
        </>
      )}

      {/* Sticky bottom bars: multi-select save bar + undo snackbar */}
      <Modal
        transparent
        visible={barVisible}
        animationType="fade"
        onRequestClose={() => {}}
        pointerEvents="box-none"
      >
        <View style={styles.overlay} pointerEvents="box-none">
          {multi && selectedPresets.length > 0 ? (
            <Pressable onPress={saveBatch} style={styles.saveBar} testID="save-batch-bar">
              <Wrench size={18} color={Colors.onPrimary} />
              <Text style={styles.saveBarText}>
                Save {selectedPresets.length} job{selectedPresets.length === 1 ? "" : "s"} ·{" "}
                {formatMoney(selectedTotal)}
              </Text>
            </Pressable>
          ) : null}

          {snack ? (
            <View style={[styles.snackbar, multi && selectedPresets.length > 0 && { bottom: 88 }]}>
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
      </Modal>
    </View>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: Colors.paper,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    cardLabel: {
      fontSize: 11,
      fontWeight: "800",
      color: Colors.inkMuted,
      letterSpacing: 1,
      marginBottom: 10,
    },
    fieldLabel: { fontSize: 13, fontWeight: "700", color: Colors.ink, marginBottom: 8 },
    segRow: { flexDirection: "row", gap: 6, marginBottom: 4 },
    segBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: "center",
      backgroundColor: Colors.cream,
    },
    segBtnActive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
    segText: { fontSize: 12, fontWeight: "700", color: Colors.inkSoft },
    segTextActive: { color: Colors.onPrimary },
    nDaysRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 8,
    },
    nDaysLabel: { fontSize: 13, color: Colors.inkSoft, fontWeight: "600" },
    nDaysInput: {
      width: 70,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 10,
      paddingVertical: 6,
      paddingHorizontal: 10,
      fontSize: 14,
      color: Colors.ink,
      backgroundColor: Colors.cream,
      textAlign: "center",
    },
    presetHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 12,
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
      backgroundColor: Colors.cream,
    },
    multiToggleOn: { backgroundColor: Colors.brand, borderColor: Colors.brand },
    multiText: { fontSize: 11, fontWeight: "800", color: Colors.inkSoft },
    multiTextOn: { color: Colors.onPrimary },
    presetWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
    presetBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: Colors.line,
      backgroundColor: Colors.cream,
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
      backgroundColor: Colors.cream,
      textAlign: "right",
    },
    overlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: "flex-end",
      alignItems: "center",
      padding: 20,
      paddingBottom: 40,
    },
    saveBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: Colors.brand,
      borderRadius: 16,
      paddingVertical: 15,
      paddingHorizontal: 20,
      width: "100%",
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
      width: "100%",
    },
    snackText: { flex: 1, color: Colors.onPrimary, fontSize: 13, fontWeight: "600" },
    snackActions: { flexDirection: "row", alignItems: "center", gap: 14 },
    snackUndo: { flexDirection: "row", alignItems: "center", gap: 4 },
    snackUndoText: { color: Colors.onPrimary, fontSize: 13, fontWeight: "800" },
  });
