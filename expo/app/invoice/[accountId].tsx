import { useLocalSearchParams, Stack } from "expo-router";
import {
  BadgeCheck,
  Check,
  Copy,
  FileText,
  Plus,
  Send,
  Trash2,
} from "lucide-react-native";
import React, { useMemo, useState } from "react";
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
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import * as Print from "expo-print";
import InvoicePreview from "@/components/InvoicePreview";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useLocationById } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { formatMoney } from "@/types/job";
import { todayKey, keyToShortLabel, parseKey, dateToKey } from "@/utils/serviceSchedule";
import {
  buildInvoiceHtml,
  buildInvoiceText,
  invoiceNumber,
  invoiceTotal,
  unpaidJobs,
  type InvoiceMeta,
} from "@/utils/invoice";

type Step = "edit" | "review";

export default function InvoiceScreen() {
  const styles = makeStyles(Colors);
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const location = useLocationById(accountId);
  const { jobsByAccount, updateJob, addJob, deleteJob } = useJobs();
  const { settings } = useSettings();

  const [step, setStep] = useState<Step>("edit");
  const [copied, setCopied] = useState(false);
  const [marked, setMarked] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  // Uncommitted text per job while typing; falls back to the stored job.
  const [titleDrafts, setTitleDrafts] = useState<Record<string, string>>({});
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  // Invoice details: prefilled, editable per invoice (null/empty = auto).
  const [numberOverride, setNumberOverride] = useState<string | null>(null);
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [dateText, setDateText] = useState<string>("");
  const [fromOverride, setFromOverride] = useState<string | null>(null);
  const [poDraft, setPoDraft] = useState<string>("");

  const jobs = useMemo(
    () => (accountId ? jobsByAccount[accountId] ?? [] : []),
    [jobsByAccount, accountId]
  );
  const unpaid = useMemo(() => unpaidJobs(jobs), [jobs]);
  const total = useMemo(() => invoiceTotal(jobs), [jobs]);

  const issueDateKey = dateOverride ?? todayKey();
  const generatedNumber = accountId ? invoiceNumber(accountId, issueDateKey) : "INV-—";
  const number = numberOverride ?? generatedNumber;
  const prefillFrom = settings?.myBusinessName || settings?.crewMemberName || "";
  const fromName = (fromOverride ?? prefillFrom).trim() || undefined;
  const thankYouNote = settings?.invoiceThankYou || undefined;
  const payInstructions = settings?.invoicePayInstructions || undefined;

  /** Remember which jobs went out on this invoice, so the jobs list can show it. */
  const stampInvoiced = () => {
    if (!accountId) return;
    unpaid.forEach((j) =>
      updateJob(j.id, {
        invoicedAt: j.invoicedAt ?? issueDateKey,
        invoiceNumber: j.invoiceNumber ?? number,
      })
    );
  };

  const meta: InvoiceMeta = useMemo(
    () => ({
      number,
      issueDateKey,
      fromName,
      poNumber: poDraft.trim() || undefined,
      thankYouNote,
      payInstructions,
    }),
    [number, issueDateKey, fromName, poDraft, thankYouNote, payInstructions]
  );

  const accountBlock = useMemo(() => {
    if (!location) return null;
    return {
      businessName: location.businessName,
      contactName: location.contactName || undefined,
      address: location.address || undefined,
      contactPhone: location.contactPhone || undefined,
      contactEmail: location.contactEmail || undefined,
    };
  }, [location]);

  const invoiceText = useMemo(() => {
    if (!accountBlock) return "";
    return buildInvoiceText(meta, accountBlock, jobs);
  }, [accountBlock, meta, jobs]);

  const invoiceHtml = useMemo(() => {
    if (!accountBlock) return "";
    return buildInvoiceHtml(meta, accountBlock, jobs);
  }, [accountBlock, meta, jobs]);

  const commitIssueDate = () => {
    const t = dateText.trim();
    if (!t) return;
    const parsed = parseKey(t);
    if (parsed) {
      setDateOverride(dateToKey(parsed));
    }
    setDateText(""); // invalid input falls back to the current value
  };

  const commitFrom = () => {
    if ((fromOverride ?? "").trim() === "") setFromOverride(null);
  };

  const commitNumber = () => {
    if (number.trim() === "") setNumberOverride(null);
  };

  const commitTitle = (id: string, current: string) => {
    const draft = titleDrafts[id];
    if (draft === undefined) return;
    setTitleDrafts((prev) => ({ ...prev, [id]: "" }));
    const t = draft.trim();
    if (t && t !== current) updateJob(id, { title: t });
  };

  const commitAmount = (id: string, current: number) => {
    const draft = amountDrafts[id];
    if (draft === undefined) return;
    setAmountDrafts((prev) => ({ ...prev, [id]: "" }));
    const val = parseFloat(draft.replace(/[^0-9.]/g, ""));
    if (!isNaN(val) && val !== current) updateJob(id, { amount: val });
  };

  if (!location || !location.isAccount) {
    return (
      <SafeAreaView style={[styles.container, styles.center]} edges={["top", "bottom"]}>
        <Text style={styles.emptyText}>Account not found</Text>
      </SafeAreaView>
    );
  }

  const onCopy = async () => {
    try {
      await Clipboard.setStringAsync(invoiceText);
      stampInvoiced();
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      console.log("[invoice] copy error", e);
      Alert.alert("Copy failed", "Could not copy the invoice text.");
    }
  };

  const onSend = async () => {
    if (sending || unpaid.length === 0) return;
    setSending(true);
    try {
      if (Platform.OS === "web") {
        // Browsers have no PDF renderer here: open the print sheet, which
        // saves as PDF. The document is the same print-ready invoice.
        const w = window.open("", "_blank");
        if (w) {
          w.document.write(invoiceHtml);
          w.document.close();
          w.focus();
          w.print();
        } else {
          Alert.alert("Pop-up blocked", "Allow pop-ups to print or save the invoice as PDF.");
          return;
        }
        stampInvoiced();
        setSent(true);
        setTimeout(() => setSent(false), 3000);
        return;
      }
      const printed = await Print.printToFileAsync({ html: invoiceHtml });
      let uri = printed.uri;
      try {
        // Name the file after the invoice before the share sheet opens.
        const dest = new FileSystem.File(FileSystem.Paths.cache, `${number}.pdf`);
        if (dest.exists) dest.delete();
        new FileSystem.File(printed.uri).move(dest);
        uri = dest.uri;
      } catch (e) {
        console.log("[invoice] pdf rename failed", e);
      }
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: "Send invoice",
          UTI: "com.adobe.pdf",
        });
        stampInvoiced();
        setSent(true);
        setTimeout(() => setSent(false), 3000);
      } else {
        Alert.alert("Not available", "Sharing is not available on this device.");
      }
    } catch (e) {
      console.log("[invoice] send error", e);
      Alert.alert(
        "Send failed",
        e instanceof Error
          ? `Could not create the invoice PDF: ${e.message}`
          : "Could not create the invoice PDF."
      );
    } finally {
      setSending(false);
    }
  };

  const onMarkPaid = () => {
    if (unpaid.length === 0) return;
    Alert.alert(
      "Mark all paid?",
      `${unpaid.length} job${unpaid.length === 1 ? "" : "s"} totalling ${formatMoney(total)} will be marked paid.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Mark paid",
          style: "default",
          onPress: () => {
            unpaid.forEach((j) =>
              updateJob(j.id, {
                stage: "paid",
                invoicedAt: j.invoicedAt ?? issueDateKey,
                invoiceNumber: j.invoiceNumber ?? number,
              })
            );
            setMarked(true);
            setTimeout(() => setMarked(false), 2400);
          },
        },
      ]
    );
  };

  const onAddLine = () => {
    addJob({
      accountId: location.id,
      title: "Custom charge",
      description: "",
      amount: 0,
      stage: "completed",
      completedDate: todayKey(),
      notes: "",
    });
  };

  const onRemoveLine = (id: string, title: string) => {
    Alert.alert("Remove this line?", `"${title}" will be deleted from the account's logged jobs.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => deleteJob(id) },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: step === "edit" ? "Edit invoice" : "Review invoice" }} />
      <SafeAreaView style={styles.container} edges={["top"]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          {step === "edit" ? (
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Invoice details — one field per row, prefilled */}
              <View style={styles.card}>
                <Text style={styles.cardLabel}>DETAILS</Text>

                <Text style={styles.fieldLabel}>Invoice #</Text>
                <TextInput
                  value={number}
                  onChangeText={setNumberOverride}
                  onEndEditing={commitNumber}
                  onBlur={commitNumber}
                  style={styles.input}
                  autoCapitalize="characters"
                  testID="input-invoice-number"
                />

                <Text style={styles.fieldLabel}>Issue date</Text>
                <TextInput
                  value={dateText || issueDateKey}
                  onChangeText={setDateText}
                  onEndEditing={commitIssueDate}
                  onBlur={commitIssueDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={Colors.inkMuted}
                  style={styles.input}
                  autoCapitalize="none"
                  testID="input-invoice-date"
                />

                <Text style={styles.fieldLabel}>From</Text>
                <TextInput
                  value={fromOverride ?? prefillFrom}
                  onChangeText={setFromOverride}
                  onEndEditing={commitFrom}
                  onBlur={commitFrom}
                  placeholder="Your business name"
                  placeholderTextColor={Colors.inkMuted}
                  style={styles.input}
                  testID="input-invoice-from"
                />

                <Text style={styles.fieldLabel}>PO # (optional)</Text>
                <TextInput
                  value={poDraft}
                  onChangeText={setPoDraft}
                  placeholder="Customer purchase order number"
                  placeholderTextColor={Colors.inkMuted}
                  style={styles.input}
                  autoCapitalize="characters"
                  testID="input-invoice-po"
                />
              </View>

              {/* Line items — each row editable, saved back to the logged jobs */}
              <View style={styles.card}>
                <View style={styles.linesHeader}>
                  <Text style={styles.cardLabel}>LINES · {formatMoney(total)}</Text>
                  <Pressable
                    onPress={onAddLine}
                    style={styles.addLineBtn}
                    testID="invoice-add-line"
                  >
                    <Plus size={14} color={Colors.onPrimary} strokeWidth={2.5} />
                    <Text style={styles.addLineText}>Add line</Text>
                  </Pressable>
                </View>
                {unpaid.length === 0 ? (
                  <View style={styles.allPaid}>
                    <BadgeCheck size={18} color={Colors.brandText} />
                    <Text style={styles.allPaidText}>
                      {marked ? "All marked paid" : "Nothing unpaid — all caught up"}
                    </Text>
                  </View>
                ) : (
                  unpaid.map((j) => (
                    <View key={j.id} style={styles.lineRow}>
                      <View style={{ flex: 1 }}>
                        <TextInput
                          value={titleDrafts[j.id] || j.title}
                          onChangeText={(t) => setTitleDrafts((prev) => ({ ...prev, [j.id]: t }))}
                          onEndEditing={() => commitTitle(j.id, j.title)}
                          onBlur={() => commitTitle(j.id, j.title)}
                          style={styles.lineTitleInput}
                          testID={`invoice-line-title-${j.id}`}
                        />
                        <Text style={styles.lineDate}>
                          {j.completedDate ? keyToShortLabel(j.completedDate) : "—"}
                        </Text>
                      </View>
                      <TextInput
                        value={amountDrafts[j.id] || String(j.amount)}
                        onChangeText={(t) => setAmountDrafts((prev) => ({ ...prev, [j.id]: t }))}
                        onEndEditing={() => commitAmount(j.id, j.amount)}
                        onBlur={() => commitAmount(j.id, j.amount)}
                        keyboardType="decimal-pad"
                        blurOnSubmit
                        style={styles.lineAmountInput}
                        testID={`invoice-line-amount-${j.id}`}
                      />
                      <Pressable
                        onPress={() => onRemoveLine(j.id, j.title)}
                        hitSlop={6}
                        style={styles.lineRemove}
                        testID={`invoice-line-remove-${j.id}`}
                      >
                        <Trash2 size={16} color={Colors.danger} />
                      </Pressable>
                    </View>
                  ))
                )}
                <Text style={styles.hint}>
                  Edits here update the account's logged jobs, so Billing stays in sync.
                </Text>
                {unpaid.length > 0 ? (
                  <Pressable onPress={onMarkPaid} style={styles.markPaidBtn} testID="invoice-mark-paid">
                    <Text style={styles.markPaidText}>
                      {marked ? "All marked paid ✓" : "Mark all paid instead"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                onPress={() => setStep("review")}
                disabled={unpaid.length === 0}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  unpaid.length === 0 && { opacity: 0.4 },
                  pressed && { opacity: 0.9 },
                ]}
                testID="invoice-review"
              >
                <FileText size={18} color={Colors.onPrimary} strokeWidth={2.5} />
                <Text style={styles.primaryBtnText}>
                  Review invoice · {formatMoney(total)}
                </Text>
              </Pressable>
              {unpaid.length === 0 ? (
                <Text style={styles.hintCenter}>
                  Nothing unpaid right now. Log a service or add a line first.
                </Text>
              ) : null}
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>
              <Text style={styles.reviewHint}>
                This is exactly what the PDF looks like.
              </Text>
              <View style={styles.previewCard}>
                <InvoicePreview html={invoiceHtml} />
              </View>
              <View style={styles.btnRow}>
                <Pressable
                  onPress={() => setStep("edit")}
                  style={styles.secondaryBtn}
                  testID="invoice-back-edit"
                >
                  <Text style={styles.secondaryBtnText}>Edit</Text>
                </Pressable>
                <Pressable
                  onPress={onSend}
                  disabled={sending || unpaid.length === 0}
                  style={({ pressed }) => [
                    styles.sendBtn,
                    (sending || unpaid.length === 0) && { opacity: 0.5 },
                    pressed && { opacity: 0.9 },
                  ]}
                  testID="invoice-send"
                >
                  {sent ? (
                    <Check size={18} color={Colors.onPrimary} strokeWidth={2.5} />
                  ) : Platform.OS === "web" ? (
                    <FileText size={18} color={Colors.onPrimary} strokeWidth={2.5} />
                  ) : (
                    <Send size={18} color={Colors.onPrimary} strokeWidth={2.5} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {sent
                      ? "PDF shared ✓"
                      : Platform.OS === "web"
                        ? "Print / Save PDF"
                        : "Send PDF"}
                  </Text>
                </Pressable>
              </View>
              <Pressable onPress={onCopy} style={styles.copyRow} testID="invoice-copy">
                {copied ? (
                  <Check size={14} color={Colors.brandText} strokeWidth={2.5} />
                ) : (
                  <Copy size={14} color={Colors.brandText} />
                )}
                <Text style={styles.copyRowText}>{copied ? "Copied" : "Copy as text"}</Text>
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.cream },
    center: { alignItems: "center", justifyContent: "center" },
    content: { padding: 20, paddingBottom: 40, gap: 14 },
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
    fieldLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: Colors.inkSoft,
      marginBottom: 6,
      marginTop: 10,
    },
    input: {
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: Colors.ink,
      backgroundColor: Colors.cream,
    },
    linesHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    addLineBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: Colors.brand,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
    },
    addLineText: { color: Colors.onPrimary, fontSize: 12, fontWeight: "700" },
    lineRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: Colors.line,
    },
    lineTitleInput: {
      fontSize: 14,
      fontWeight: "600",
      color: Colors.ink,
      paddingVertical: 3,
      borderBottomWidth: 1,
      borderBottomColor: Colors.line,
    },
    lineDate: { fontSize: 11, color: Colors.inkMuted, marginTop: 3 },
    lineAmountInput: {
      width: 84,
      fontSize: 14,
      fontWeight: "700",
      color: Colors.ink,
      paddingVertical: 5,
      textAlign: "right",
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 9,
      backgroundColor: Colors.cream,
    },
    lineRemove: { width: 28, alignItems: "center", padding: 4 },
    hint: { fontSize: 11, color: Colors.inkMuted, lineHeight: 16, marginTop: 10 },
    hintCenter: { fontSize: 12, color: Colors.inkMuted, textAlign: "center", lineHeight: 18 },
    allPaid: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 10,
    },
    allPaidText: { fontSize: 14, fontWeight: "700", color: Colors.brandText, flex: 1 },
    markPaidBtn: { alignSelf: "flex-start", paddingVertical: 6, marginTop: 4 },
    markPaidText: { fontSize: 13, fontWeight: "700", color: Colors.brandText },
    primaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: Colors.brand,
      paddingVertical: 15,
      borderRadius: 14,
    },
    primaryBtnText: { color: Colors.onPrimary, fontSize: 15, fontWeight: "700" },
    reviewHint: {
      fontSize: 12,
      color: Colors.inkMuted,
      textAlign: "center",
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 8,
    },
    previewCard: {
      flex: 1,
      marginHorizontal: 16,
      marginBottom: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.paper,
      overflow: "hidden",
    },
    btnRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16 },
    sendBtn: {
      flex: 2,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: Colors.brand,
      paddingVertical: 14,
      borderRadius: 14,
    },
    secondaryBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      paddingVertical: 14,
      borderRadius: 14,
    },
    secondaryBtnText: { color: Colors.navy, fontSize: 14, fontWeight: "700" },
    copyRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 12,
    },
    copyRowText: { fontSize: 13, fontWeight: "700", color: Colors.brandText },
    emptyText: { fontSize: 13, color: Colors.inkMuted, textAlign: "center", lineHeight: 19 },
  });
