import * as Haptics from "expo-haptics";
import { Check, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useLocations } from "@/providers/LocationsProvider";
import { usePresets } from "@/providers/PresetsProvider";
import { Location, ServiceFrequency } from "@/types/location";
import { moneyInputError, parseMoneyInput } from "@/utils/money";
import {
  formatDateInputDigits,
  keyToDisplay,
  parseDisplay,
  todayKey,
} from "@/utils/serviceSchedule";

type Freq = Exclude<ServiceFrequency, "none">;

const FREQS: { key: Freq; label: string }[] = [
  { key: "weekly", label: "Weekly" },
  { key: "biweekly", label: "Bi-weekly" },
  { key: "every_n_days", label: "Every N days" },
];

const NEW = "__new__";

/**
 * "Mark won · Start service": turns a lead into an active account with a
 * service, schedule, price and first service day. Visit history is kept.
 */
export default function StartServiceSheet({
  location,
  visible,
  onClose,
  onDone,
}: {
  location: Location;
  visible: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { presets, addPreset } = usePresets();
  const { updateLocation } = useLocations();

  const [presetId, setPresetId] = useState<string>(NEW);
  const [newName, setNewName] = useState<string>("");
  const [freq, setFreq] = useState<Freq>("weekly");
  const [nDays, setNDays] = useState<string>("");
  const [price, setPrice] = useState<string>("");
  const [start, setStart] = useState<string>(keyToDisplay(todayKey()));
  const [error, setError] = useState<string | null>(null);

  // Fresh form each time the sheet opens, prefilled from what the lead has.
  useEffect(() => {
    if (!visible) return;
    const first = location.servicePresetId ?? presets[0]?.id ?? NEW;
    setPresetId(presets.some((p) => p.id === first) ? first : NEW);
    setNewName("");
    setFreq(
      location.serviceFrequency && location.serviceFrequency !== "none"
        ? location.serviceFrequency
        : "weekly"
    );
    setNDays(location.serviceIntervalDays ? String(location.serviceIntervalDays) : "");
    setStart(keyToDisplay(todayKey()));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Price follows the chosen service: this account's own price if it has one.
  useEffect(() => {
    if (!visible) return;
    const own = presetId !== NEW ? location.presetPriceOverrides?.[presetId] : undefined;
    setPrice(own && own > 0 ? String(own) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId, visible]);

  const save = () => {
    const name = newName.trim();
    if (presetId === NEW && !name) {
      setError("Pick a service or type a new one.");
      return;
    }
    let interval: number | undefined;
    if (freq === "every_n_days") {
      const n = Number(nDays.trim());
      if (!/^\d{1,3}$/.test(nDays.trim()) || n < 1 || n > 365) {
        setError("Enter how many days between visits (1-365).");
        return;
      }
      interval = n;
    }
    const priceErr = moneyInputError(price);
    if (priceErr) {
      setError(priceErr);
      return;
    }
    const amount = parseMoneyInput(price) ?? 0;
    const startKey = parseDisplay(start);
    if (!startKey) {
      setError("Start date must be a real date, MM/DD/YY or MM/DD/YYYY.");
      return;
    }

    let id = presetId;
    if (presetId === NEW) {
      const existing = presets.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
      id = existing ? existing.id : addPreset({ name, defaultPrice: amount }).id;
    }

    const overrides = { ...(location.presetPriceOverrides ?? {}) };
    // Zero means no price: only a real amount is stored for this account.
    if (amount > 0) overrides[id] = amount;

    updateLocation(location.id, {
      isAccount: true,
      accountSince: location.accountSince ?? new Date().toISOString(),
      status: "active",
      serviceFrequency: freq,
      serviceIntervalDays: interval,
      presetPriceOverrides: overrides,
      servicePresetId: id,
      serviceStartDate: startKey,
    });
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    onClose();
    onDone?.();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Mark won · Start service</Text>
              <Text style={styles.sub} numberOfLines={1}>
                {location.businessName} becomes an active account. Visit history stays.
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.close} testID="start-service-close">
              <X size={18} color={Colors.inkSoft} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 12 }}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.label}>SERVICE</Text>
            <View style={styles.chips}>
              {presets.map((p) => {
                const on = presetId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setPresetId(p.id)}
                    style={[styles.chip, on && styles.chipOn]}
                    testID={`start-service-preset-${p.id}`}
                  >
                    {on ? <Check size={13} color={Colors.onPrimary} /> : null}
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{p.name}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setPresetId(NEW)}
                style={[styles.chip, presetId === NEW && styles.chipOn]}
                testID="start-service-preset-new"
              >
                <Text style={[styles.chipText, presetId === NEW && styles.chipTextOn]}>+ New</Text>
              </Pressable>
            </View>
            {presetId === NEW ? (
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="Service name, e.g. Weekly mow"
                placeholderTextColor={Colors.inkMuted}
                style={styles.input}
                testID="start-service-new-name"
              />
            ) : null}

            <Text style={styles.label}>FREQUENCY</Text>
            <View style={styles.chips}>
              {FREQS.map((f) => {
                const on = freq === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setFreq(f.key)}
                    style={[styles.chip, on && styles.chipOn]}
                    testID={`start-service-freq-${f.key}`}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {freq === "every_n_days" ? (
              <TextInput
                value={nDays}
                onChangeText={(t) => setNDays(t.replace(/\D/g, "").slice(0, 3))}
                placeholder="Days between visits"
                placeholderTextColor={Colors.inkMuted}
                keyboardType="number-pad"
                style={styles.input}
                testID="start-service-ndays"
              />
            ) : null}

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>PRICE PER VISIT</Text>
                <TextInput
                  value={price}
                  onChangeText={setPrice}
                  placeholder="No price"
                  placeholderTextColor={Colors.inkMuted}
                  keyboardType="decimal-pad"
                  style={styles.input}
                  testID="start-service-price"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>START DATE</Text>
                <TextInput
                  value={start}
                  onChangeText={(t) => setStart(formatDateInputDigits(t))}
                  placeholder="MM/DD/YYYY"
                  placeholderTextColor={Colors.inkMuted}
                  keyboardType="number-pad"
                  maxLength={10}
                  style={styles.input}
                  testID="start-service-start"
                />
              </View>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <Pressable
            onPress={save}
            style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.9 }]}
            testID="start-service-save"
          >
            <Text style={styles.saveText}>Start service</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: "rgba(8,19,39,0.5)", justifyContent: "flex-end" },
    sheet: {
      backgroundColor: Colors.cream,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 30,
      maxHeight: "88%",
    },
    headRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 6 },
    title: { fontSize: 19, fontWeight: "800", color: Colors.ink, letterSpacing: -0.3 },
    sub: { fontSize: 13, color: Colors.inkSoft, marginTop: 3 },
    close: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: "center",
      justifyContent: "center",
    },
    label: {
      fontSize: 11,
      fontWeight: "800",
      color: Colors.inkMuted,
      letterSpacing: 1,
      marginTop: 16,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
    chipText: { fontSize: 13, fontWeight: "600", color: Colors.inkSoft },
    chipTextOn: { color: Colors.onPrimary },
    input: {
      marginTop: 8,
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: Colors.ink,
      ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
    },
    twoCol: { flexDirection: "row", gap: 12 },
    error: { color: Colors.danger, fontSize: 13, fontWeight: "600", marginTop: 12 },
    saveBtn: {
      marginTop: 8,
      backgroundColor: Colors.brand,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: "center",
    },
    saveText: { color: Colors.onPrimary, fontSize: 15, fontWeight: "800" },
  });

const styles = makeStyles(Colors);
