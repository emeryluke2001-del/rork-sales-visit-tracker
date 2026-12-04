import React, { useState } from "react";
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
import { Check } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { STATUS_META, VisitStatus, Location, ServiceFrequency } from "@/types/location";

export type LocationFormValue = Omit<Location, "id" | "createdAt" | "updatedAt" | "visits">;

interface Props {
  initial?: Partial<LocationFormValue>;
  onSubmit: (value: LocationFormValue, firstVisitNote: string) => void;
  submitLabel: string;
  showFirstVisit?: boolean;
  /** Shows the service-schedule section (accounts only). */
  isAccount?: boolean;
}

const STATUSES: VisitStatus[] = ["prospect", "active", "closed", "cold"];

const FREQ_OPTIONS: { key: ServiceFrequency; label: string }[] = [
  { key: "weekly", label: "Weekly" },
  { key: "biweekly", label: "Bi-Weekly" },
  { key: "every_n_days", label: "Days" },
];

export default function LocationForm({ initial, onSubmit, submitLabel, showFirstVisit, isAccount }: Props) {
  const styles = makeStyles(Colors);
  const [businessName, setBusinessName] = useState<string>(initial?.businessName ?? "");
  const [address, setAddress] = useState<string>(initial?.address ?? "");
  const [contactName, setContactName] = useState<string>(initial?.contactName ?? "");
  const [contactPhone, setContactPhone] = useState<string>(initial?.contactPhone ?? "");
  const [contactEmail, setContactEmail] = useState<string>(initial?.contactEmail ?? "");
  const [notes, setNotes] = useState<string>(initial?.notes ?? "");
  const [tagsText, setTagsText] = useState<string>((initial?.tags ?? []).join(", "));
  const [status, setStatus] = useState<VisitStatus>(initial?.status ?? "prospect");
  const [serviceFrequency, setServiceFrequency] = useState<ServiceFrequency>(
    initial?.serviceFrequency ?? "none"
  );
  const [nDaysText, setNDaysText] = useState<string>(
    initial?.serviceIntervalDays ? String(initial.serviceIntervalDays) : ""
  );
  const [firstVisitNote, setFirstVisitNote] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const valid = businessName.trim().length > 0;

  const handleSubmit = () => {
    if (submitting) return;
    if (!valid) {
      setNameError("Name is required");
      return;
    }
    setSubmitting(true);
    const n = parseInt(nDaysText.replace(/[^0-9]/g, ""), 10);
    onSubmit({
      businessName: businessName.trim(),
      address: address.trim(),
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      contactEmail: contactEmail.trim(),
      notes: notes.trim(),
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
      status,
      latitude: initial?.latitude,
      longitude: initial?.longitude,
      lastVisited: initial?.lastVisited,
      ...(isAccount
        ? {
            serviceFrequency,
            serviceIntervalDays:
              serviceFrequency === "every_n_days" && n > 0
                ? n
                : initial?.serviceIntervalDays,
          }
        : {}),
    }, firstVisitNote);
  };

  const commitNDays = (text: string) => {
    setNDaysText(text);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Field label="Business or customer name" required>
          <TextInput
            value={businessName}
            onChangeText={(t) => {
              setBusinessName(t);
              if (nameError) setNameError(null);
            }}
            placeholder="Acme Coffee Roasters — or Jane Smith"
            placeholderTextColor={Colors.inkMuted}
            style={[styles.input, nameError ? styles.inputError : null]}
            testID="input-businessName"
          />
          {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
        </Field>

        <Field label="Address">
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="123 Main St, Austin TX"
            placeholderTextColor={Colors.inkMuted}
            style={styles.input}
          />
        </Field>

        <View style={styles.sectionLabel}>
          <Text style={styles.sectionLabelText}>CONTACT</Text>
        </View>

        <Field label="Contact Name">
          <TextInput
            value={contactName}
            onChangeText={setContactName}
            placeholder="Jane Doe"
            placeholderTextColor={Colors.inkMuted}
            style={styles.input}
          />
        </Field>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Field label="Phone">
              <TextInput
                value={contactPhone}
                onChangeText={setContactPhone}
                placeholder="(555) 123-4567"
                placeholderTextColor={Colors.inkMuted}
                style={styles.input}
                keyboardType="phone-pad"
              />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Email">
              <TextInput
                value={contactEmail}
                onChangeText={setContactEmail}
                placeholder="jane@acme.com"
                placeholderTextColor={Colors.inkMuted}
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </Field>
          </View>
        </View>

        <View style={styles.sectionLabel}>
          <Text style={styles.sectionLabelText}>STATUS</Text>
        </View>
        <View style={styles.statusRow}>
          {STATUSES.map((s) => {
            const meta = STATUS_META[s];
            const active = status === s;
            return (
              <Pressable
                key={s}
                onPress={() => setStatus(s)}
                style={[
                  styles.statusChip,
                  active && { backgroundColor: meta.bg, borderColor: meta.color },
                ]}
                testID={`status-${s}`}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    active && { color: meta.color, fontWeight: "700" },
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {isAccount ? (
          <>
            <View style={styles.sectionLabel}>
              <Text style={styles.sectionLabelText}>SERVICE SCHEDULE</Text>
            </View>
            <View style={styles.statusRow}>
              {FREQ_OPTIONS.map((opt) => {
                const active = serviceFrequency === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setServiceFrequency(opt.key)}
                    style={[styles.statusChip, active && styles.freqChipActive]}
                    testID={`freq-${opt.key}`}
                  >
                    <Text
                      style={[
                        styles.statusChipText,
                        active && styles.freqChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {serviceFrequency === "every_n_days" ? (
              <View style={styles.nDaysRow}>
                <Text style={styles.nDaysLabel}>Every</Text>
                <TextInput
                  value={nDaysText}
                  onChangeText={commitNDays}
                  onEndEditing={(e) => {
                    const n = parseInt(e.nativeEvent.text.replace(/[^0-9]/g, ""), 10);
                    setNDaysText(n > 0 ? String(n) : "");
                  }}
                  placeholder="14"
                  placeholderTextColor={Colors.inkMuted}
                  style={styles.nDaysInput}
                  keyboardType="number-pad"
                  testID="input-interval-days"
                />
                <Text style={styles.nDaysLabel}>days</Text>
              </View>
            ) : null}
            {serviceFrequency !== "none" ? (
              <Pressable onPress={() => setServiceFrequency("none")} hitSlop={8} testID="clear-frequency">
                <Text style={styles.clearLink}>No schedule</Text>
              </Pressable>
            ) : (
              <Text style={styles.freqHint}>
                How often this account needs service. Shown on the route.
              </Text>
            )}
          </>
        ) : null}

        <Field label="Tags (comma separated)">
          <TextInput
            value={tagsText}
            onChangeText={setTagsText}
            placeholder="coffee, downtown, weekly"
            placeholderTextColor={Colors.inkMuted}
            style={styles.input}
            autoCapitalize="none"
          />
        </Field>

        <Field label="Notes">
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Prefers Tuesday mornings. Buyer is new."
            placeholderTextColor={Colors.inkMuted}
            style={[styles.input, styles.textarea]}
            multiline
            numberOfLines={5}
          />
        </Field>

        {showFirstVisit ? (
          <>
            <View style={styles.sectionLabel}>
              <Text style={styles.sectionLabelText}>FIRST VISIT</Text>
            </View>
            <Field label="Visit Note" hint="Optional — logged as this location's first visit">
              <TextInput
                value={firstVisitNote}
                onChangeText={setFirstVisitNote}
                placeholder="Stopped by, met Jane, dropped samples…"
                placeholderTextColor={Colors.inkMuted}
                style={[styles.input, styles.textarea]}
                multiline
                numberOfLines={4}
                testID="input-first-visit"
              />
            </Field>
          </>
        ) : null}

        <Pressable
          onPress={handleSubmit}
          disabled={submitting}
          style={({ pressed }) => [
            styles.submit,
            submitting && { opacity: 0.4 },
            pressed && { opacity: 0.9 },
          ]}
          testID="submit-location"
        >
          <Check size={18} color={Colors.onPrimary} strokeWidth={2.5} />
          <Text style={styles.submitText}>{submitLabel}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  const styles = makeStyles(Colors);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={{ color: Colors.danger }}> *</Text> : null}
      </Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      {children}
    </View>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
  content: { padding: 20, paddingBottom: 60, gap: 4 },
  field: { marginBottom: 14 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: Colors.inkSoft,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  fieldHint: { fontSize: 11, color: Colors.inkMuted, marginTop: -4, marginBottom: 6 },
  inputError: { borderColor: Colors.danger },
  errorText: {
    fontSize: 11,
    fontWeight: "600",
    color: Colors.danger,
    marginTop: 4,
  },
  input: {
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
  textarea: { minHeight: 100, textAlignVertical: "top" },
  row2: { flexDirection: "row", gap: 10 },
  sectionLabel: { marginTop: 8, marginBottom: 10 },
  sectionLabelText: {
    fontSize: 11,
    fontWeight: "800",
    color: Colors.inkMuted,
    letterSpacing: 1.2,
  },
  statusRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  statusChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  statusChipText: { fontSize: 13, color: Colors.inkSoft, fontWeight: "600" },
  freqChipActive: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  freqChipTextActive: { color: Colors.onPrimary, fontWeight: "700" },
  nDaysRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: -6,
    marginBottom: 12,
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
    backgroundColor: Colors.paper,
    textAlign: "center",
  },
  clearLink: {
    fontSize: 13,
    fontWeight: "700",
    color: Colors.danger,
    marginTop: -6,
    marginBottom: 12,
  },
  freqHint: { fontSize: 11, color: Colors.inkMuted, marginTop: -6, marginBottom: 12 },
  submit: {
    marginTop: 16,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  submitText: { color: Colors.onPrimary, fontSize: 15, fontWeight: "700" },
  });
