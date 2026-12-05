import { useLocalSearchParams, Stack } from "expo-router";
import {
  BadgeCheck,
  Check,
  Copy,
  FileText,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
import { useInvoices } from "@/providers/InvoicesProvider";
import { formatMoney } from "@/types/job";
import {
  todayKey,
  keyToDisplay,
  parseDisplay,
  formatDateInputDigits,
} from "@/utils/serviceSchedule";
import { parseMoneyInput, moneyInputError } from "@/utils/money";
import {
  buildInvoiceHtml,
  buildInvoiceText,
  sequentialInvoiceNumber,
  invoiceSequence,
  invoiceTotal,
  unpaidJobs,
  type InvoiceMeta,
} from "@/utils/invoice";

type Step = "edit" | "review";

export default function InvoiceScreen() {
  const styles = makeStyles(Colors);
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const location = useLocationById(accountId);
  const { jobsByAccount, updateJob, addJob, isLoading: jobsLoading } = useJobs();
  const { settings, updateSettings, isLoading: settingsLoading } = useSettings();
  const { invoices, upsertInvoice, isLoading: invoicesLoading } = useInvoices();

  const [step, setStep] = useState<Step>("edit");
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [marked, setMarked] = useState(false);
  // Uncommitted text per job while typing; falls back to the stored job.
  const [titleDrafts, setTitleDrafts] = useState<Record<string, string>>({});
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [amountErrors, setAmountErrors] = useState<Record<string, string | undefined>>({});
  // Invoice details: prefilled, editable per invoice (null/empty = auto).
  const [numberOverride, setNumberOverride] = useState<string | null>(null);
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [dateText, setDateText] = useState<string>("");
  const [dateError, setDateError] = useState<string | null>(null);
  const [fromOverride, setFromOverride] = useState<string | null>(null);
  const [fromError, setFromError] = useState<string | null>(null);
  const [poDraft, setPoDraft] = useState<string>("");
  // Per-invoice message drafts; null = use the sent record or Settings default.
  const [messageDraft, setMessageDraft] = useState<string | null>(null);
  const [payDraft, setPayDraft] = useState<string | null>(null);
  // Line ids removed from this invoice (restorable; the logged jobs are kept).
  const [excluded, setExcluded] = useState<string[]>([]);

  const jobs = useMemo(
    () => (accountId ? jobsByAccount[accountId] ?? [] : []),
    [jobsByAccount, accountId]
  );
  const unpaid = useMemo(() => unpaidJobs(jobs), [jobs]);
  const lineJobs = useMemo(
    () => unpaid.filter((j) => !excluded.includes(j.id)),
    [unpaid, excluded]
  );
  const total = useMemo(() => invoiceTotal(lineJobs), [lineJobs]);

  const issueDateKey = dateOverride ?? todayKey();
  const autoNumber = sequentialInvoiceNumber(settings?.invoiceCounter ?? 0);
  const number = numberOverride ?? autoNumber;
  const prefillFrom = settings?.myBusinessName || settings?.crewMemberName || "";
  const fromName = (fromOverride ?? prefillFrom).trim() || undefined;

  // Previously sent invoice whose exact line-up matches these unpaid jobs.
  const match = useMemo(() => {
    if (invoicesLoading || jobsLoading) return null;
    return (
      invoices.find((r) => {
        const stamped = unpaid.filter((j) => j.invoiceNumber === r.number);
        if (stamped.length === 0) return false;
        const stampedIds = new Set(stamped.map((j) => j.id));
        const rIds = new Set(r.jobIds);
        return stampedIds.size === rIds.size && [...stampedIds].every((id) => rIds.has(id));
      }) ?? null
    );
  }, [invoices, unpaid, invoicesLoading, jobsLoading]);

  // Effective per-invoice text: local edit → sent record → Settings default.
  const message = messageDraft ?? match?.message ?? settings?.invoiceThankYou ?? "";
  const payText = payDraft ?? match?.payInstructions ?? settings?.invoicePayInstructions ?? "";

  // Prefill once, after both stores have loaded: if this exact set of unpaid
  // jobs was already billed on an invoice, reuse its number, date, from, PO,
  // message (plus its removed lines); otherwise offer the next sequential number.
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) return;
    if (invoicesLoading || jobsLoading || settingsLoading) return;
    initializedRef.current = true;
    // From is prefilled visibly: what the user types (including empty) stays
    // until they fix it — nothing silently refills it. The functional update
    // keeps text typed before the stores finished loading (no cursor jump).
    setFromOverride((prev) =>
      prev === null ? (match ? match.fromName ?? prefillFrom : prefillFrom) : prev
    );
    if (match) {
      setNumberOverride(match.number);
      setDateOverride(match.issueDateKey);
      setPoDraft(match.poNumber ?? "");
      const unpaidIds = new Set(unpaid.map((j) => j.id));
      const stillUnpaid = (match.excludedJobIds ?? []).filter((id) => unpaidIds.has(id));
      if (stillUnpaid.length) setExcluded(stillUnpaid);
      setMessageDraft(match.message ?? settings?.invoiceThankYou ?? "");
      setPayDraft(match.payInstructions ?? settings?.invoicePayInstructions ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, invoicesLoading, jobsLoading, settingsLoading]);

  const meta: InvoiceMeta = useMemo(
    () => ({
      number,
      issueDateKey,
      fromName,
      poNumber: poDraft.trim() || undefined,
      thankYouNote: message.trim() || undefined,
      payInstructions: payText.trim() || undefined,
    }),
    [number, issueDateKey, fromName, poDraft, message, payText]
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
    return buildInvoiceText(meta, accountBlock, lineJobs);
  }, [accountBlock, meta, lineJobs]);

  const invoiceHtml = useMemo(() => {
    if (!accountBlock) return "";
    return buildInvoiceHtml(meta, accountBlock, lineJobs);
  }, [accountBlock, meta, lineJobs]);

  const commitIssueDate = () => {
    const t = dateText.trim();
    if (!t) {
      setDateError(null);
      return;
    }
    const parsed = parseDisplay(t);
    if (parsed) {
      setDateOverride(parsed);
      setDateError(null);
      setDateText("");
    } else {
      setDateError("Enter a valid date as MM/DD/YYYY");
    }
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
    if (draft.trim() === "") {
      // A blank amount is an error, never a silent reset to the stored price.
      setAmountErrors((prev) => ({ ...prev, [id]: "Enter an amount" }));
      return;
    }
    const val = parseMoneyInput(draft);
    if (val === null) {
      setAmountErrors((prev) => ({
        ...prev,
        [id]: moneyInputError(draft) ?? "Dollars only, e.g. 42.50",
      }));
      return;
    }
    // Drop the draft so the field shows the stored (updated) amount again.
    setAmountDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setAmountErrors((prev) => ({ ...prev, [id]: undefined }));
    if (val !== current) updateJob(id, { amount: val });
  };

  if (!location || !location.isAccount) {
    return (
      <SafeAreaView style={[styles.container, styles.center]} edges={["top", "bottom"]}>
        <Text style={styles.emptyText}>Account not found</Text>
      </SafeAreaView>
    );
  }

  /** Full check before Review: mirrors the inline errors shown on the form. */
  const revalidate = (): boolean => {
    let ok = true;
    const t = dateText.trim();
    if (t && !parseDisplay(t)) {
      setDateError("Enter a valid date as MM/DD/YYYY");
      ok = false;
    } else {
      setDateError(null);
    }
    const errs: Record<string, string | undefined> = {};
    for (const j of lineJobs) {
      const d = amountDrafts[j.id];
      if (d === undefined) {
        errs[j.id] = undefined;
        continue;
      }
      if (d.trim() === "") {
        // Blank is blocked the same as an invalid number — no silent reset.
        errs[j.id] = "Enter an amount";
        ok = false;
        continue;
      }
      if (parseMoneyInput(d) === null) {
        errs[j.id] = moneyInputError(d) ?? "Dollars only, e.g. 42.50";
        ok = false;
      } else {
        errs[j.id] = undefined;
      }
    }
    setAmountErrors(errs);
    if (!fromName) {
      setFromError("Enter a From name");
      ok = false;
    } else {
      setFromError(null);
    }
    return ok;
  };

  const onReview = () => {
    if (lineJobs.length === 0) return;
    if (!revalidate()) {
      Alert.alert(
        "Check the highlighted fields",
        "Fix the errors on this page, then review again."
      );
      return;
    }
    setStep("review");
  };

  /**
   * Records the send: stamps the line jobs, saves the invoice record (with the
   * message text) and advances the numbering counter. Runs BEFORE the share or
   * print dialog opens, so the invoice is saved even if the sheet is cancelled.
   */
  const commitInvoice = () => {
    lineJobs.forEach((j) => {
      if (!j.invoiceNumber || j.invoiceNumber === number) {
        updateJob(j.id, {
          invoiceNumber: number,
          invoicedAt: j.invoicedAt ?? issueDateKey,
        });
      }
    });
    upsertInvoice({
      number,
      issueDateKey,
      fromName,
      poNumber: poDraft.trim() || undefined,
      message: message.trim() || undefined,
      payInstructions: payText.trim() || undefined,
      jobIds: lineJobs.map((j) => j.id),
      excludedJobIds: excluded.length ? [...excluded] : undefined,
      createdAt: new Date().toISOString(),
    });
    const seq = invoiceSequence(number);
    if (seq > 0) {
      updateSettings({ invoiceCounter: Math.max(settings?.invoiceCounter ?? 0, seq) });
    }
  };

  const onCopy = async () => {
    try {
      // Copying text is not a send: nothing is stamped or recorded.
      await Clipboard.setStringAsync(invoiceText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      console.log("[invoice] copy error", e);
      Alert.alert("Copy failed", "Could not copy the invoice text.");
    }
  };

  const onSend = async () => {
    if (sending || lineJobs.length === 0) return;
    setSending(true);
    try {
      // Save first: the invoice is recorded before anything opens, and the
      // PDF below is unchanged (stamping only numbers the jobs).
      commitInvoice();
      if (Platform.OS === "web") {
        // Browsers have no PDF renderer here: open the print sheet, which
        // saves as PDF. The document is the same print-ready invoice.
        const w = window.open("", "_blank");
        if (!w) {
          Alert.alert("Pop-up blocked", "Allow pop-ups to print or save the invoice as PDF.");
          return;
        }
        w.document.write(invoiceHtml);
        w.document.close();
        w.focus();
        w.print();
      } else {
        const printed = await Print.printToFileAsync({ html: invoiceHtml });
        let uri = printed.uri;
        try {
          // Name the file after the invoice before the share sheet opens.
          // move() is async — it must be awaited or its rejection escapes.
          const dest = new FileSystem.File(FileSystem.Paths.cache, `${number}.pdf`);
          if (dest.exists) dest.delete();
          await new FileSystem.File(printed.uri).move(dest);
          uri = dest.uri;
        } catch (e) {
          // Rename is cosmetic: share the printed file under its own name.
          console.log("[invoice] pdf rename failed", e);
        }
        const available = await Sharing.isAvailableAsync();
        if (available) {
          await Sharing.shareAsync(uri, {
            mimeType: "application/pdf",
            dialogTitle: "Send invoice",
            UTI: "com.adobe.pdf",
          });
        } else {
          Alert.alert("Not available", "Sharing is not available on this device.");
          return;
        }
      }
      setSent(true);
      setTimeout(() => setSent(false), 3000);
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
    if (lineJobs.length === 0) return;
    Alert.alert(
      "Mark all paid?",
      `${lineJobs.length} job${lineJobs.length === 1 ? "" : "s"} totalling ${formatMoney(total)} will be marked paid.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Mark paid",
          style: "default",
          onPress: () => {
            lineJobs.forEach((j) => {
              // Stamp the day it was paid; keep an existing paid date.
              const paidDate = j.paidDate ?? todayKey();
              if (!j.invoiceNumber || j.invoiceNumber === number) {
                updateJob(j.id, {
                  stage: "paid",
                  paidDate,
                  invoiceNumber: number,
                  invoicedAt: j.invoicedAt ?? issueDateKey,
                });
              } else {
                updateJob(j.id, { stage: "paid", paidDate });
              }
            });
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

  const onRemoveLine = (id: string) => {
    setExcluded((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const onRestoreLine = (id: string) => {
    setExcluded((prev) => prev.filter((x) => x !== id));
  };

  return (
    <>
      <Stack.Screen options={{ title: step === "edit" ? "Edit invoice" : "Review invoice" }} />
      <SafeAreaView style={styles.container} edges={["top"]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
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
                  value={dateText || keyToDisplay(issueDateKey)}
                  onChangeText={(t) => setDateText(formatDateInputDigits(t))}
                  onEndEditing={commitIssueDate}
                  onBlur={commitIssueDate}
                  placeholder="MM/DD/YYYY"
                  placeholderTextColor={Colors.inkMuted}
                  style={[styles.input, dateError ? styles.inputError : null]}
                  keyboardType="number-pad"
                  testID="input-invoice-date"
                />
                {dateError ? <Text style={styles.errorText}>{dateError}</Text> : null}

                <Text style={styles.fieldLabel}>From</Text>
                <TextInput
                  value={fromOverride ?? ""}
                  onChangeText={setFromOverride}
                  placeholder="Your business name"
                  placeholderTextColor={Colors.inkMuted}
                  style={[styles.input, fromError ? styles.inputError : null]}
                  testID="input-invoice-from"
                />
                {fromError ? <Text style={styles.errorText}>{fromError}</Text> : null}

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
                {lineJobs.length === 0 ? (
                  <View style={styles.allPaid}>
                    <BadgeCheck size={18} color={Colors.brandText} />
                    <Text style={styles.allPaidText}>
                      {marked ? "All marked paid" : "Nothing unpaid — all caught up"}
                    </Text>
                  </View>
                ) : (
                  lineJobs.map((j) => (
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
                          {j.completedDate ? keyToDisplay(j.completedDate) : "—"}
                        </Text>
                      </View>
                      <View>
                        <TextInput
                          value={amountDrafts[j.id] ?? String(j.amount)}
                          onChangeText={(t) => setAmountDrafts((prev) => ({ ...prev, [j.id]: t }))}
                          onEndEditing={() => commitAmount(j.id, j.amount)}
                          onBlur={() => commitAmount(j.id, j.amount)}
                          keyboardType="decimal-pad"
                          blurOnSubmit
                          style={[
                            styles.lineAmountInput,
                            amountErrors[j.id] ? styles.inputError : null,
                          ]}
                          testID={`invoice-line-amount-${j.id}`}
                        />
                        {amountErrors[j.id] ? (
                          <Text style={styles.errorTextSmall}>{amountErrors[j.id]}</Text>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={() => onRemoveLine(j.id)}
                        hitSlop={6}
                        style={styles.lineRemove}
                        testID={`invoice-line-remove-${j.id}`}
                      >
                        <Trash2 size={16} color={Colors.danger} />
                      </Pressable>
                    </View>
                  ))
                )}
                {excluded.length > 0 ? (
                  <View style={styles.removedBox}>
                    <Text style={styles.removedLabel}>REMOVED FROM THIS INVOICE</Text>
                    {excluded.map((id) => {
                      const j = unpaid.find((x) => x.id === id);
                      if (!j) return null;
                      return (
                        <View key={id} style={styles.removedRow}>
                          <Text style={styles.removedTitle} numberOfLines={1}>
                            {j.title}
                          </Text>
                          <Pressable
                            onPress={() => onRestoreLine(id)}
                            style={styles.restoreBtn}
                            hitSlop={6}
                            testID={`invoice-line-restore-${id}`}
                          >
                            <RotateCcw size={13} color={Colors.brandText} />
                            <Text style={styles.restoreText}>Restore</Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
                <Text style={styles.hint}>
                  Edits here update the account's logged jobs, so Billing stays in sync. Removed
                  lines stay on the account for the next invoice.
                </Text>
                {lineJobs.length > 0 ? (
                  <Pressable onPress={onMarkPaid} style={styles.markPaidBtn} testID="invoice-mark-paid">
                    <Text style={styles.markPaidText}>
                      {marked ? "All marked paid ✓" : "Mark all paid instead"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Message — editable per invoice; the PDF and copied text use it */}
              <View style={styles.card}>
                <Text style={styles.cardLabel}>MESSAGE</Text>
                <Text style={styles.fieldLabel}>Payment instructions</Text>
                <TextInput
                  value={payText}
                  onChangeText={setPayDraft}
                  multiline
                  maxLength={300}
                  placeholder="Payment due on receipt. Venmo @…, check made out to…"
                  placeholderTextColor={Colors.inkMuted}
                  style={styles.multilineInput}
                  testID="invoice-pay-instructions"
                />
                <Text style={styles.fieldLabel}>Thank-you note</Text>
                <TextInput
                  value={message}
                  onChangeText={setMessageDraft}
                  multiline
                  maxLength={300}
                  placeholder="Thank you for your business!"
                  placeholderTextColor={Colors.inkMuted}
                  style={styles.multilineInput}
                  testID="invoice-thankyou"
                />
                <Text style={styles.hint}>
                  Printed on this invoice. Defaults for future invoices live in Settings.
                </Text>
              </View>

              <Pressable
                onPress={onReview}
                disabled={lineJobs.length === 0}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  lineJobs.length === 0 && { opacity: 0.4 },
                  pressed && { opacity: 0.9 },
                ]}
                testID="invoice-review"
              >
                <FileText size={18} color={Colors.onPrimary} strokeWidth={2.5} />
                <Text style={styles.primaryBtnText}>
                  Review invoice · {formatMoney(total)}
                </Text>
              </Pressable>
              {lineJobs.length === 0 ? (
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
                  disabled={sending || lineJobs.length === 0}
                  style={({ pressed }) => [
                    styles.sendBtn,
                    (sending || lineJobs.length === 0) && { opacity: 0.5 },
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
    content: { padding: 20, paddingBottom: 80, gap: 14 },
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
    inputError: { borderColor: Colors.danger },
    multilineInput: {
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: Colors.ink,
      backgroundColor: Colors.cream,
      minHeight: 64,
      textAlignVertical: "top",
    },
    errorText: {
      fontSize: 11,
      fontWeight: "600",
      color: Colors.danger,
      marginTop: 4,
    },
    errorTextSmall: {
      fontSize: 10,
      fontWeight: "600",
      color: Colors.danger,
      marginTop: 3,
      width: 130,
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
    removedBox: {
      marginTop: 10,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 10,
      padding: 10,
    },
    removedLabel: {
      fontSize: 10,
      fontWeight: "800",
      color: Colors.inkMuted,
      letterSpacing: 1,
      marginBottom: 4,
    },
    removedRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      paddingVertical: 6,
    },
    removedTitle: {
      flex: 1,
      fontSize: 13,
      color: Colors.inkSoft,
      textDecorationLine: "line-through",
    },
    restoreBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
    restoreText: { fontSize: 12, fontWeight: "700", color: Colors.brandText },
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
