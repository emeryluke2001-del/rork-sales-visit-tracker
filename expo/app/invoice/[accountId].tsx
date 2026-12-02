import { useLocalSearchParams } from "expo-router";
import {
  BadgeCheck,
  Copy,
  Check,
  FileText,
  Mail,
  MapPin,
  Phone,
  Plus,
  Share2,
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
import Colors, { type ThemeColors } from "@/constants/colors";
import { useLocationById } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { formatMoney } from "@/types/job";
import { todayKey, keyToShortLabel } from "@/utils/serviceSchedule";
import {
  buildInvoiceText,
  invoiceNumber,
  invoiceTotal,
  unpaidJobs,
} from "@/utils/invoice";

export default function InvoiceScreen() {
  const styles = makeStyles(Colors);
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const location = useLocationById(accountId);
  const { jobsByAccount, updateJob, addJob, deleteJob } = useJobs();
  const { settings } = useSettings();

  const [copied, setCopied] = useState(false);
  const [marked, setMarked] = useState(false);
  // Uncommitted text per job while typing; falls back to the stored job.
  const [titleDrafts, setTitleDrafts] = useState<Record<string, string>>({});
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});

  const jobs = useMemo(
    () => (accountId ? jobsByAccount[accountId] ?? [] : []),
    [jobsByAccount, accountId]
  );
  const unpaid = useMemo(() => unpaidJobs(jobs), [jobs]);
  const total = useMemo(() => invoiceTotal(jobs), [jobs]);

  const issueDateKey = todayKey();
  const number = accountId ? invoiceNumber(accountId, issueDateKey) : "INV-—";
  const fromName = settings?.crewMemberName || undefined;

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

  const invoiceText = useMemo(() => {
    if (!location) return "";
    return buildInvoiceText(
      { number, issueDateKey, fromName },
      {
        businessName: location.businessName,
        contactName: location.contactName || undefined,
        address: location.address || undefined,
        contactPhone: location.contactPhone || undefined,
      },
      jobs
    );
  }, [location, number, issueDateKey, fromName, jobs]);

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

  const onShare = async () => {
    try {
      if (Platform.OS === "web") {
        const blob = new Blob([invoiceText], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${number}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        stampInvoiced();
        return;
      }
      const file = new FileSystem.File(FileSystem.Paths.cache, `${number}.txt`);
      file.write(invoiceText, { encoding: "utf8" });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "text/plain",
          dialogTitle: "Share invoice",
        });
        stampInvoiced();
      } else {
        Alert.alert("Not available", "Sharing is not available on this device.");
      }
    } catch (e) {
      console.log("[invoice] share error", e);
      Alert.alert("Share failed", "Could not create the invoice file.");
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

  const commitTitle = (id: string, current: string) => {
    const draft = titleDrafts[id];
    setTitleDrafts((prev) => ({ ...prev, [id]: "" }));
    if (draft === undefined) return;
    const t = draft.trim();
    if (t && t !== current) updateJob(id, { title: t });
  };

  const commitAmount = (id: string, current: number) => {
    const draft = amountDrafts[id];
    setAmountDrafts((prev) => ({ ...prev, [id]: "" }));
    if (draft === undefined) return;
    const val = parseFloat(draft.replace(/[^0-9.]/g, ""));
    if (!isNaN(val) && val !== current) updateJob(id, { amount: val });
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
    <SafeAreaView style={styles.container} edges={["top"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* The invoice sheet */}
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.invoiceWord}>INVOICE</Text>
              <Text style={styles.invoiceNumber}>{number}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.headLabel}>Issue date</Text>
              <Text style={styles.headValue}>{keyToShortLabel(issueDateKey)}</Text>
              {fromName ? (
                <>
                  <Text style={[styles.headLabel, { marginTop: 8 }]}>From</Text>
                  <Text style={styles.headValue}>{fromName}</Text>
                </>
              ) : null}
            </View>
          </View>

          <View style={styles.billTo}>
            <Text style={styles.headLabel}>Bill to</Text>
            <Text style={styles.billName}>{location.businessName}</Text>
            {location.contactName ? (
              <Text style={styles.billLine}>{location.contactName}</Text>
            ) : null}
            {location.address ? (
              <View style={styles.billRow}>
                <MapPin size={12} color={Colors.inkMuted} />
                <Text style={styles.billLine}>{location.address}</Text>
              </View>
            ) : null}
            {location.contactPhone ? (
              <View style={styles.billRow}>
                <Phone size={12} color={Colors.inkMuted} />
                <Text style={styles.billLine}>{location.contactPhone}</Text>
              </View>
            ) : null}
            {location.contactEmail ? (
              <View style={styles.billRow}>
                <Mail size={12} color={Colors.inkMuted} />
                <Text style={styles.billLine}>{location.contactEmail}</Text>
              </View>
            ) : null}
          </View>

          {/* Line items — tap a description or amount to edit */}
          <View style={styles.tableHead}>
            <Text style={[styles.tableHeadText, { flex: 1 }]}>SERVICE</Text>
            <Text style={styles.tableHeadText}>DATE</Text>
            <Text style={[styles.tableHeadText, { textAlign: "right" }]}>AMOUNT</Text>
            <View style={{ width: 24 }} />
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
                <TextInput
                  value={titleDrafts[j.id] || j.title}
                  onChangeText={(t) => setTitleDrafts((prev) => ({ ...prev, [j.id]: t }))}
                  onEndEditing={() => commitTitle(j.id, j.title)}
                  style={styles.lineTitleInput}
                  testID={`invoice-line-title-${j.id}`}
                />
                <Text style={styles.lineDate}>
                  {j.completedDate ? keyToShortLabel(j.completedDate) : "—"}
                </Text>
                <TextInput
                  value={amountDrafts[j.id] || String(j.amount)}
                  onChangeText={(t) => setAmountDrafts((prev) => ({ ...prev, [j.id]: t }))}
                  onEndEditing={() => commitAmount(j.id, j.amount)}
                  keyboardType="decimal-pad"
                  style={styles.lineAmountInput}
                  testID={`invoice-line-amount-${j.id}`}
                />
                <Pressable
                  onPress={() => onRemoveLine(j.id, j.title)}
                  hitSlop={6}
                  style={styles.lineRemove}
                  testID={`invoice-line-remove-${j.id}`}
                >
                  <Trash2 size={14} color={Colors.danger} />
                </Pressable>
              </View>
            ))
          )}
          <Pressable onPress={onAddLine} style={styles.addLineBtn} testID="invoice-add-line">
            <Plus size={14} color={Colors.navy} strokeWidth={2.5} />
            <Text style={styles.addLineText}>Add line</Text>
          </Pressable>

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total due</Text>
            <Text style={styles.totalValue}>{formatMoney(total)}</Text>
          </View>
          <Text style={styles.terms}>Payment due on receipt. Thank you for your business!</Text>
        </View>

        <Text style={styles.editNote}>
          Edits here update the logged job for this account, so Billing stays in sync.
        </Text>

        {/* Actions */}
        <Pressable
          onPress={onMarkPaid}
          disabled={unpaid.length === 0}
          style={({ pressed }) => [
            styles.primaryBtn,
            unpaid.length === 0 && { opacity: 0.4 },
            pressed && { opacity: 0.9 },
          ]}
          testID="invoice-mark-paid"
        >
          {marked ? (
            <Check size={18} color={Colors.onPrimary} strokeWidth={2.5} />
          ) : (
            <BadgeCheck size={18} color={Colors.onPrimary} strokeWidth={2.5} />
          )}
          <Text style={styles.primaryBtnText}>
            {marked ? "Marked paid" : `Mark all paid · ${formatMoney(total)}`}
          </Text>
        </Pressable>

        <View style={styles.btnRow}>
          <Pressable onPress={onCopy} style={styles.secondaryBtn} testID="invoice-copy">
            {copied ? (
              <Check size={17} color={Colors.navy} strokeWidth={2.5} />
            ) : (
              <Copy size={17} color={Colors.navy} strokeWidth={2.5} />
            )}
            <Text style={styles.secondaryBtnText}>{copied ? "Copied" : "Copy"}</Text>
          </Pressable>
          <Pressable onPress={onShare} style={styles.secondaryBtn} testID="invoice-share">
            {Platform.OS === "web" ? (
              <FileText size={17} color={Colors.navy} strokeWidth={2.5} />
            ) : (
              <Share2 size={17} color={Colors.navy} strokeWidth={2.5} />
            )}
            <Text style={styles.secondaryBtnText}>
              {Platform.OS === "web" ? "Download" : "Share"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.cream },
    center: { alignItems: "center", justifyContent: "center" },
    content: { padding: 20, paddingBottom: 40, gap: 12 },
    sheet: {
      backgroundColor: Colors.paper,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: Colors.line,
      overflow: "hidden",
    },
    sheetHead: {
      flexDirection: "row",
      backgroundColor: Colors.navy,
      padding: 18,
      alignItems: "flex-start",
    },
    invoiceWord: {
      color: Colors.onPrimary,
      fontSize: 24,
      fontWeight: "800",
      letterSpacing: 2,
    },
    invoiceNumber: { color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 4, fontWeight: "600" },
    headLabel: {
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.8,
      color: Colors.inkMuted,
      textTransform: "uppercase",
    },
    headValue: { fontSize: 13, fontWeight: "700", color: Colors.ink, marginTop: 2 },
    billTo: { padding: 16, gap: 3 },
    billName: { fontSize: 17, fontWeight: "800", color: Colors.ink, marginTop: 2 },
    billRow: { flexDirection: "row", alignItems: "center", gap: 5 },
    billLine: { fontSize: 13, color: Colors.inkSoft },
    tableHead: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderTopWidth: 1,
      borderTopColor: Colors.line,
      gap: 10,
    },
    tableHeadText: {
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.8,
      color: Colors.inkMuted,
      width: 74,
    },
    allPaid: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    allPaidText: { fontSize: 14, fontWeight: "700", color: Colors.brandText, flex: 1 },
    lineRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 7,
      borderTopWidth: 1,
      borderTopColor: Colors.line,
      gap: 10,
    },
    lineTitleInput: {
      flex: 1,
      fontSize: 14,
      fontWeight: "600",
      color: Colors.ink,
      paddingVertical: 4,
      borderBottomWidth: 1,
      borderBottomColor: Colors.line,
    },
    lineDate: { fontSize: 12, color: Colors.inkMuted, width: 64 },
    lineAmountInput: {
      width: 74,
      fontSize: 14,
      fontWeight: "700",
      color: Colors.ink,
      paddingVertical: 4,
      textAlign: "right",
      borderBottomWidth: 1,
      borderBottomColor: Colors.line,
    },
    lineRemove: { width: 24, alignItems: "center", padding: 4 },
    addLineBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    addLineText: { fontSize: 13, fontWeight: "800", color: Colors.navy },
    totalRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      margin: 16,
      marginTop: 8,
      backgroundColor: "rgba(17,115,66,0.08)",
      borderRadius: 12,
      padding: 14,
    },
    totalLabel: { fontSize: 13, fontWeight: "800", color: Colors.ink, textTransform: "uppercase", letterSpacing: 0.6 },
    totalValue: { fontSize: 20, fontWeight: "800", color: Colors.brandText },
    terms: { fontSize: 11, color: Colors.inkMuted, textAlign: "center", paddingBottom: 16 },
    editNote: { fontSize: 12, color: Colors.inkMuted, textAlign: "center", lineHeight: 18 },
    primaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: Colors.brand,
      paddingVertical: 14,
      borderRadius: 14,
    },
    primaryBtnText: { color: Colors.onPrimary, fontSize: 15, fontWeight: "700" },
    btnRow: { flexDirection: "row", gap: 8 },
    secondaryBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      paddingVertical: 13,
      borderRadius: 14,
    },
    secondaryBtnText: { color: Colors.navy, fontSize: 14, fontWeight: "700" },
    emptyText: { fontSize: 13, color: Colors.inkMuted, textAlign: "center", lineHeight: 19 },
  });
