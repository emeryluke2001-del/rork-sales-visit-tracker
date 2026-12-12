import React, { useMemo, useState } from "react";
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
  FlatList,
} from "react-native";
import { Check, ChevronDown, Plus } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useLocations } from "@/providers/LocationsProvider";
import { Job, JobStage, STAGE_META, STAGE_ORDER } from "@/types/job";
import {
  todayKey,
  keyToDisplay,
  parseDisplay,
  formatDateInputDigits,
} from "@/utils/serviceSchedule";
import { parseMoneyInput, moneyInvalidMessage } from "@/utils/money";

export type JobFormValue = Omit<Job, "id" | "createdAt" | "updatedAt">;

interface Props {
  initial?: Partial<JobFormValue>;
  onSubmit: (value: JobFormValue) => void;
  submitLabel: string;
}

export default function JobForm({ initial, onSubmit, submitLabel }: Props) {
  const styles = makeStyles(Colors);
  const { locations, allLocations, addLocation } = useLocations();
  const accounts = useMemo(() => locations.filter((l) => l.isAccount), [locations]);

  const [accountId, setAccountId] = useState<string | undefined>(initial?.accountId);
  const [title, setTitle] = useState<string>(initial?.title ?? "");
  const [description, setDescription] = useState<string>(initial?.description ?? "");
  const [amountText, setAmountText] = useState<string>(
    initial?.amount !== undefined ? String(initial.amount) : ""
  );
  const [stage, setStage] = useState<JobStage>(initial?.stage ?? "quoted");
  // Dates are shown and typed as MM/DD/YYYY; submitted as local YYYY-MM-DD keys.
  const [scheduledDisplay, setScheduledDisplay] = useState<string>(
    initial?.scheduledDate ? keyToDisplay(initial.scheduledDate) : ""
  );
  const [completedDisplay, setCompletedDisplay] = useState<string>(
    initial?.completedDate ? keyToDisplay(initial.completedDate) : ""
  );
  const [paidDisplay, setPaidDisplay] = useState<string>(
    initial?.paidDate ? keyToDisplay(initial.paidDate) : ""
  );
  const [dateErrors, setDateErrors] = useState<{
    scheduled?: string;
    completed?: string;
    paid?: string;
  }>({});
  const [amountError, setAmountError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>(initial?.notes ?? "");
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  // Inline new-account fields, so a job can be logged for a brand-new
  // customer right here instead of detouring through Customers first.
  const [newAccountOpen, setNewAccountOpen] = useState<boolean>(false);
  const [naName, setNaName] = useState<string>("");
  const [naAddress, setNaAddress] = useState<string>("");
  const [naContact, setNaContact] = useState<string>("");
  const [naPhone, setNaPhone] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [titleError, setTitleError] = useState<string | null>(null);

  // Picker lists active accounts; a job on a canceled account still shows its name.
  const account =
    accounts.find((a) => a.id === accountId) ?? allLocations.find((a) => a.id === accountId);
  const valid = title.trim().length > 0;

  const submit = () => {
    if (submitting) return;
    if (!valid) {
      setTitleError("Job title is required");
      return;
    }
    let bad = false;
    const errs: { scheduled?: string; completed?: string; paid?: string } = {};
    const sText = scheduledDisplay.trim();
    const cText = completedDisplay.trim();
    const scheduledKey = sText ? parseDisplay(sText) : "";
    const completedKey = cText ? parseDisplay(cText) : "";
    // Paid date only applies while the job is Paid; blank means today.
    const pText = stage === "paid" ? paidDisplay.trim() : "";
    const paidKey = pText ? parseDisplay(pText) ?? "" : "";
    if (sText && !scheduledKey) {
      errs.scheduled = "Enter a valid date as MM/DD/YY or MM/DD/YYYY";
      bad = true;
    }
    if (cText && !completedKey) {
      errs.completed = "Enter a valid date as MM/DD/YY or MM/DD/YYYY";
      bad = true;
    }
    if (pText && !paidKey) {
      errs.paid = "Enter a valid date as MM/DD/YY or MM/DD/YYYY";
      bad = true;
    }
    const amtText = amountText.trim();
    const amount = amtText === "" ? 0 : parseMoneyInput(amtText);
    if (amount === null) {
      setAmountError(moneyInvalidMessage(amtText));
      bad = true;
    }
    setDateErrors(errs);
    if (bad) return;
    setSubmitting(true);
    // Creating the account inline first, then linking the job to it. The
    // name is optional (contact, then address, then a plain label).
    let linkedAccountId = accountId;
    if (newAccountOpen) {
      const created = addLocation({
        businessName:
          naName.trim() || naContact.trim() || naAddress.trim() || "Unnamed account",
        address: naAddress.trim(),
        contactName: naContact.trim(),
        contactPhone: naPhone.trim(),
        contactEmail: "",
        notes: "",
        tags: [],
        status: "active",
        isAccount: true,
        accountSince: new Date().toISOString(),
      });
      linkedAccountId = created.id;
    }
    onSubmit({
      accountId: linkedAccountId,
      title: title.trim(),
      description: description.trim(),
      amount: amount as number,
      stage,
      scheduledDate: scheduledKey || undefined,
      completedDate: completedKey || undefined,
      // Only Paid jobs keep a paid date; blank stamps today when going Paid.
      paidDate: stage === "paid" ? (paidKey || todayKey()) : undefined,
      notes: notes.trim(),
      // Never submit these as undefined — updateJob spreads the patch and
      // would wipe one-tap service metadata on an unrelated edit.
      ...(initial?.presetId ? { presetId: initial.presetId } : {}),
      ...(initial?.loggedBy ? { loggedBy: initial.loggedBy } : {}),
    });
  };

  const pickAccount = (id: string | undefined) => {
    setAccountId(id);
    setPickerOpen(false);
    if (id !== undefined) {
      // Picking a real account replaces the inline new-account path, whose
      // typed values are discarded so they can't resurface later.
      setNewAccountOpen(false);
      setNaName("");
      setNaAddress("");
      setNaContact("");
      setNaPhone("");
    }
  };

  const openNewAccount = () => {
    setPickerOpen(false);
    // Clear any picked account so the field shows the new account being
    // created — otherwise it would display the old account while saving
    // links the job to the new one.
    setAccountId(undefined);
    setNewAccountOpen(true);
  };

  const newAccountLabel =
    naName.trim() || naContact.trim() || naAddress.trim() || "Unnamed account";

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
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Linked Account</Text>
          <Pressable
            onPress={() => setPickerOpen(true)}
            style={[styles.input, styles.pickerInput]}
            testID="job-account-picker"
          >
            <Text style={[styles.pickerText, !account && !newAccountOpen && { color: Colors.inkMuted }]} numberOfLines={1}>
              {account
                ? account.businessName
                : newAccountOpen
                  ? `New account: ${newAccountLabel}`
                  : accounts.length === 0
                    ? "No accounts yet — tap to add one"
                    : "Choose an account"}
            </Text>
            <ChevronDown size={16} color={Colors.inkMuted} />
          </Pressable>
          {newAccountOpen ? (
            <View style={styles.newAccountBox}>
              <Text style={styles.newAccountTitle}>New account</Text>
              <Text style={styles.newAccountHint}>
                Only what you know — the name can stay blank and be added later.
              </Text>
              <TextInput
                value={naName}
                onChangeText={setNaName}
                placeholder="Business or customer name (optional)"
                placeholderTextColor={Colors.inkMuted}
                style={styles.input}
                testID="input-new-account-name"
              />
              <TextInput
                value={naAddress}
                onChangeText={setNaAddress}
                placeholder="Address (optional)"
                placeholderTextColor={Colors.inkMuted}
                style={styles.input}
                testID="input-new-account-address"
              />
              <TextInput
                value={naContact}
                onChangeText={setNaContact}
                placeholder="Contact name (optional)"
                placeholderTextColor={Colors.inkMuted}
                style={styles.input}
                testID="input-new-account-contact"
              />
              <TextInput
                value={naPhone}
                onChangeText={setNaPhone}
                placeholder="Phone (optional)"
                placeholderTextColor={Colors.inkMuted}
                style={styles.input}
                keyboardType="phone-pad"
                testID="input-new-account-phone"
              />
              <Pressable
                onPress={() => {
                  setNewAccountOpen(false);
                  setNaName("");
                  setNaAddress("");
                  setNaContact("");
                  setNaPhone("");
                }}
                hitSlop={8}
                testID="cancel-new-account"
              >
                <Text style={styles.newAccountCancel}>Cancel new account</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>
            Job Title<Text style={{ color: Colors.danger }}> *</Text>
          </Text>
          <TextInput
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              if (titleError) setTitleError(null);
            }}
            placeholder="Replace signage, service call, delivery..."
            placeholderTextColor={Colors.inkMuted}
            style={[styles.input, titleError ? styles.inputError : null]}
            testID="input-job-title"
          />
          {titleError ? <Text style={styles.errorText}>{titleError}</Text> : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Description</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What exactly is being done"
            placeholderTextColor={Colors.inkMuted}
            style={styles.input}
            multiline
          />
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Amount ($)</Text>
            <TextInput
              value={amountText}
              onChangeText={(t) => {
                setAmountText(t);
                if (amountError) setAmountError(null);
              }}
              placeholder="0.00"
              placeholderTextColor={Colors.inkMuted}
              style={[styles.input, amountError ? styles.inputError : null]}
              keyboardType="decimal-pad"
              testID="input-job-amount"
            />
            {amountError ? <Text style={styles.errorText}>{amountError}</Text> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Scheduled Date</Text>
            <TextInput
              value={scheduledDisplay}
              onChangeText={(t) => {
                setScheduledDisplay(formatDateInputDigits(t));
                if (dateErrors.scheduled) setDateErrors((p) => ({ ...p, scheduled: undefined }));
              }}
              placeholder="12/15/2026"
              placeholderTextColor={Colors.inkMuted}
              style={[styles.input, dateErrors.scheduled ? styles.inputError : null]}
              keyboardType="number-pad"
              testID="input-job-scheduled"
            />
            {dateErrors.scheduled ? (
              <Text style={styles.errorText}>{dateErrors.scheduled}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Completed Date</Text>
          <TextInput
            value={completedDisplay}
            onChangeText={(t) => {
              setCompletedDisplay(formatDateInputDigits(t));
              if (dateErrors.completed) setDateErrors((p) => ({ ...p, completed: undefined }));
            }}
            placeholder="12/15/2026 (set automatically when completed)"
            placeholderTextColor={Colors.inkMuted}
            style={[styles.input, dateErrors.completed ? styles.inputError : null]}
            keyboardType="number-pad"
          />
          {dateErrors.completed ? (
            <Text style={styles.errorText}>{dateErrors.completed}</Text>
          ) : null}
        </View>

        {stage === "paid" ? (
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Paid Date</Text>
            <TextInput
              value={paidDisplay}
              onChangeText={(t) => {
                setPaidDisplay(formatDateInputDigits(t));
                if (dateErrors.paid) setDateErrors((p) => ({ ...p, paid: undefined }));
              }}
              placeholder="12/15/2026"
              placeholderTextColor={Colors.inkMuted}
              style={[styles.input, dateErrors.paid ? styles.inputError : null]}
              keyboardType="number-pad"
              testID="input-job-paid"
            />
            {dateErrors.paid ? (
              <Text style={styles.errorText}>{dateErrors.paid}</Text>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.sectionLabelText}>STAGE</Text>
        <View style={styles.stageRow}>
          {STAGE_ORDER.map((s) => {
            const meta = STAGE_META[s];
            const active = stage === s;
            return (
              <Pressable
                key={s}
                onPress={() => {
                  setStage(s);
                  if ((s === "completed" || s === "paid") && !completedDisplay) {
                    setCompletedDisplay(keyToDisplay(todayKey()));
                  }
                  if (s === "paid" && !paidDisplay) {
                    setPaidDisplay(keyToDisplay(todayKey()));
                  }
                }}
                style={[
                  styles.stageChip,
                  active && { backgroundColor: meta.bg, borderColor: meta.color },
                ]}
                testID={`stage-${s}`}
              >
                <Text
                  style={[
                    styles.stageChipText,
                    active && { color: meta.color, fontWeight: "700" },
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Notes</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Materials needed, follow-up, who approved..."
            placeholderTextColor={Colors.inkMuted}
            style={[styles.input, styles.textarea]}
            multiline
            testID="input-job-notes"
          />
        </View>

        <Pressable
          onPress={submit}
          disabled={submitting}
          style={({ pressed }) => [
            styles.submit,
            submitting && { opacity: 0.4 },
            pressed && { opacity: 0.9 },
          ]}
          testID="submit-job"
        >
          <Check size={18} color={Colors.onPrimary} strokeWidth={2.5} />
          <Text style={styles.submitText}>{submitLabel}</Text>
        </Pressable>

        <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setPickerOpen(false)}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Choose account</Text>
              <FlatList
                style={{ maxHeight: 320 }}
                data={accounts}
                keyExtractor={(a) => a.id}
                ListEmptyComponent={
                  <Text style={styles.modalEmpty}>
                    No accounts yet. Add one below, or from the Accounts tab.
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => pickAccount(item.id)}
                    style={[styles.modalRow, item.id === accountId && styles.modalRowActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modalRowTitle} numberOfLines={1}>
                        {item.businessName}
                      </Text>
                      {item.contactName ? (
                        <Text style={styles.modalRowSub} numberOfLines={1}>
                          {item.contactName}
                        </Text>
                      ) : null}
                    </View>
                    {item.id === accountId ? <Check size={16} color={Colors.brandText} /> : null}
                  </Pressable>
                )}
              />
              <Pressable onPress={openNewAccount} style={styles.modalNewAccount} testID="pick-new-account">
                <Plus size={16} color={Colors.brandText} />
                <Text style={styles.modalNewAccountText}>New account</Text>
              </Pressable>
              {accountId ? (
                <Pressable onPress={() => pickAccount(undefined)} style={styles.modalClear}>
                  <Text style={styles.modalClearText}>Clear linked account</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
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
  inputError: { borderColor: Colors.danger },
  errorText: {
    fontSize: 11,
    fontWeight: "600",
    color: Colors.danger,
    marginTop: 4,
  },
  textarea: { minHeight: 100, textAlignVertical: "top" },
  pickerInput: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pickerText: { flex: 1, fontSize: 15, color: Colors.ink },
  row2: { flexDirection: "row", gap: 10, marginBottom: 14 },
  sectionLabelText: {
    fontSize: 11,
    fontWeight: "800",
    color: Colors.inkMuted,
    letterSpacing: 1.2,
    marginTop: 8,
    marginBottom: 10,
  },
  stageRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  stageChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  stageChipText: { fontSize: 13, color: Colors.inkSoft, fontWeight: "600" },
  submit: {
    marginTop: 16,
    backgroundColor: Colors.brand,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  submitText: { color: Colors.onPrimary, fontSize: 15, fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8,19,39,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalContent: {
    backgroundColor: Colors.paper,
    borderRadius: 18,
    padding: 18,
    width: "100%",
    maxWidth: 420,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: Colors.ink, marginBottom: 12 },
  modalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  modalRowActive: { backgroundColor: "rgba(52,211,153,0.16)" },
  modalRowTitle: { fontSize: 15, fontWeight: "600", color: Colors.ink },
  modalRowSub: { fontSize: 12, color: Colors.inkSoft, marginTop: 2 },
  modalEmpty: { fontSize: 14, color: Colors.inkSoft, paddingVertical: 12, lineHeight: 20 },
  newAccountBox: { marginTop: 10, borderWidth: 1, borderColor: Colors.line, borderRadius: 12, padding: 12, gap: 8, backgroundColor: Colors.paper },
  newAccountTitle: { fontSize: 15, fontWeight: "700", color: Colors.ink },
  newAccountHint: { fontSize: 12, color: Colors.inkMuted },
  newAccountCancel: { fontSize: 13, fontWeight: "600", color: Colors.danger, paddingTop: 4 },
  modalNewAccount: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 14, borderTopWidth: 1, borderTopColor: Colors.line, marginTop: 8 },
  modalNewAccountText: { fontSize: 14, fontWeight: "700", color: Colors.brandText },
  modalClear: { alignItems: "center", paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.line, marginTop: 8 },
  modalClearText: { fontSize: 13, color: Colors.danger, fontWeight: "600" },
  });
