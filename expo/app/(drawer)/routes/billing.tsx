import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  Receipt,
  Share2,
  XCircle,
} from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import * as Haptics from "expo-haptics";
import Colors, { type ThemeColors } from "@/constants/colors";
import DrawerMenuButton from "@/components/DrawerMenuButton";
import { useLocations } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { Job } from "@/types/job";
import { formatMoney } from "@/types/job";
import { billingJobsToCSV } from "@/utils/csv";
import { dateToKey, keyToDisplay, parseKey } from "@/utils/serviceSchedule";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function BillingScreen() {
  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth()); // 0-based
  const [copied, setCopied] = useState<boolean>(false);
  const styles = makeStyles(Colors);

  const { locations, allLocations } = useLocations();
  const { jobs: allJobs } = useJobs();

  // Canceled accounts leave the month view; their unpaid work is listed
  // separately until it is paid (then it comes back as "Unlinked · name").
  const canceledAccounts = useMemo(
    () => allLocations.filter((l) => l.canceledAt),
    [allLocations]
  );
  const jobs = useMemo(() => {
    const canceled = new Set(canceledAccounts.map((l) => l.id));
    return allJobs.filter((j) => !(j.accountId && canceled.has(j.accountId)));
  }, [allJobs, canceledAccounts]);
  const stillOpen = useMemo(
    () =>
      canceledAccounts
        .map((l) => {
          const list = allJobs.filter((j) => j.accountId === l.id && j.stage !== "paid");
          return {
            loc: l,
            jobs: list,
            owed: list.reduce((a, j) => a + j.amount, 0),
            invoiceable: list.some((j) => j.stage === "completed"),
          };
        })
        .filter((g) => g.jobs.length > 0)
        .sort((a, b) => a.loc.businessName.localeCompare(b.loc.businessName)),
    [canceledAccounts, allJobs]
  );

  const accountNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const l of locations) map[l.id] = l.businessName;
    return map;
  }, [locations]);

  const monthJobs = useMemo(() => {
    return jobs
      .filter((j) => j.stage === "completed" || j.stage === "paid")
      .filter((j) => {
        const key =
          j.completedDate && parseKey(j.completedDate)
            ? j.completedDate
            : dateToKey(new Date(j.createdAt));
        const d = parseKey(key);
        if (!d) return false;
        return d.getFullYear() === year && d.getMonth() === month;
      });
  }, [jobs, year, month]);

  const groups = useMemo(() => {
    const map = new Map<string, Job[]>();
    for (const j of monthJobs) {
      // Unlinked jobs (their account was deleted) group under their kept name.
      const key = j.accountId ?? (j.unlinkedName ? `unlinked:${j.unlinkedName}` : "");
      const list = map.get(key) ?? [];
      list.push(j);
      map.set(key, list);
    }
    return Array.from(map.entries())
      .map(([groupKey, list]) => {
        const accountId = groupKey.startsWith("unlinked:") ? "" : groupKey;
        const unlinkedName = groupKey.startsWith("unlinked:")
          ? groupKey.slice("unlinked:".length)
          : undefined;
        const name = accountId
          ? accountNameById[accountId] ?? "Unknown account"
          : unlinkedName
            ? `Unlinked · ${unlinkedName}`
            : "No account";
        return {
          groupKey,
          accountId,
          name,
          jobs: [...list].sort((a, b) => {
            const ka = a.completedDate ?? "";
            const kb = b.completedDate ?? "";
            return ka < kb ? 1 : ka > kb ? -1 : 0;
          }),
          paid: list.filter((j) => j.stage === "paid").reduce((a, j) => a + j.amount, 0),
          owed: list.filter((j) => j.stage === "completed").reduce((a, j) => a + j.amount, 0),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [monthJobs, accountNameById]);

  const totals = useMemo(() => {
    const paid = monthJobs.filter((j) => j.stage === "paid").reduce((a, j) => a + j.amount, 0);
    const owed = monthJobs.filter((j) => j.stage === "completed").reduce((a, j) => a + j.amount, 0);
    return { paid, owed, total: paid + owed };
  }, [monthJobs]);

  const csv = useMemo(() => billingJobsToCSV(monthJobs, accountNameById), [monthJobs, accountNameById]);

  const hapticLight = () => {
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
  };

  const shiftMonth = (delta: number) => {
    hapticLight();
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const onCopy = async () => {
    hapticLight();
    try {
      await Clipboard.setStringAsync(csv);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      console.log("[billing] copy error", e);
      Alert.alert("Copy failed", "Could not copy CSV to clipboard.");
    }
  };

  const onShare = async () => {
    hapticLight();
    try {
      if (Platform.OS === "web") {
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `billing-${year}-${String(month + 1).padStart(2, "0")}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
      const filename = `billing-${year}-${String(month + 1).padStart(2, "0")}.csv`;
      const file = new FileSystem.File(FileSystem.Paths.cache, filename);
      file.write(csv, { encoding: "utf8" });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "text/csv",
          dialogTitle: "Export billing to Google Sheets",
          UTI: "public.comma-separated-values-text",
        });
      } else {
        Alert.alert("Not available", "Sharing is not available on this device.");
      }
    } catch (e) {
      console.log("[billing] share error", e);
      Alert.alert("Export failed", "Could not create CSV file.");
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <DrawerMenuButton />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Billing</Text>
            <Text style={styles.subtitle}>
              Completed and paid jobs for {MONTHS[month]} {year}
            </Text>
          </View>
        </View>

        {stillOpen.length > 0 ? (
          <View style={styles.openSection}>
            <View style={styles.openHeader}>
              <XCircle size={15} color={Colors.danger} />
              <Text style={styles.openTitle}>Canceled accounts: still open</Text>
            </View>
            <Text style={styles.openHint}>
              Mark these paid to close them out. Paid history stays as Unlinked.
            </Text>
            {stillOpen.map((g) => (
              <View key={g.loc.id} style={styles.groupCard}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupName} numberOfLines={1}>
                    {g.loc.businessName}
                  </Text>
                  {g.invoiceable ? (
                    <Pressable
                      onPress={() => router.push(`/invoice/${g.loc.id}`)}
                      style={styles.invoiceBtn}
                      testID={`invoice-canceled-${g.loc.id}`}
                    >
                      <Receipt size={13} color={Colors.onPrimary} strokeWidth={2.5} />
                      <Text style={styles.invoiceBtnText}>Invoice</Text>
                    </Pressable>
                  ) : null}
                  <Text style={[styles.groupTotal, { color: Colors.danger }]}>
                    {formatMoney(g.owed)}
                  </Text>
                </View>
                <Text style={styles.jobDate}>
                  Canceled {g.loc.canceledAt ? keyToDisplay(g.loc.canceledAt) : ""}
                </Text>
                {g.jobs.map((j) => (
                  <Pressable
                    key={j.id}
                    onPress={() => router.push(`/job/${j.id}`)}
                    style={({ pressed }) => [styles.jobRow, pressed && { opacity: 0.7 }]}
                    testID={`canceled-job-${j.id}`}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.jobTitle} numberOfLines={1}>
                        {j.title}
                      </Text>
                      <Text style={styles.jobDate}>
                        {j.completedDate ? `${keyToDisplay(j.completedDate)} · ` : ""}
                        {j.invoiceNumber ? `${j.invoiceNumber} · ` : ""}Unpaid
                      </Text>
                    </View>
                    <Text style={[styles.jobAmount, { color: Colors.danger }]}>
                      {formatMoney(j.amount)}
                    </Text>
                    <ChevronRight size={16} color={Colors.inkMuted} />
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.monthRow}>
          <Pressable onPress={() => shiftMonth(-1)} style={styles.monthBtn} testID="billing-prev-month">
            <ChevronLeft size={20} color={Colors.navy} />
          </Pressable>
          <Text style={styles.monthLabel}>
            {MONTHS[month]} {year}
          </Text>
          <Pressable onPress={() => shiftMonth(1)} style={styles.monthBtn} testID="billing-next-month">
            <ChevronRight size={20} color={Colors.navy} />
          </Pressable>
        </View>

        <View style={styles.totalsCard}>
          <View style={styles.totalCol}>
            <Text style={[styles.totalValue, { color: Colors.brandText }]}>{formatMoney(totals.paid)}</Text>
            <Text style={styles.totalLabel}>Paid</Text>
          </View>
          <View style={styles.totalCol}>
            <Text style={[styles.totalValue, { color: Colors.danger }]}>{formatMoney(totals.owed)}</Text>
            <Text style={styles.totalLabel}>Owed</Text>
          </View>
          <View style={styles.totalCol}>
            <Text style={[styles.totalValue, { color: Colors.navy }]}>{formatMoney(totals.total)}</Text>
            <Text style={styles.totalLabel}>Total</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={onCopy}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
            disabled={monthJobs.length === 0}
            testID="billing-copy-csv"
          >
            {copied ? (
              <Check size={18} color={Colors.onPrimary} strokeWidth={2.5} />
            ) : (
              <Copy size={18} color={Colors.onPrimary} strokeWidth={2.5} />
            )}
            <Text style={styles.primaryBtnText}>
              {copied ? "Copied to clipboard" : "Copy Billing CSV"}
            </Text>
          </Pressable>

          <Pressable
            onPress={onShare}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.9 }]}
            disabled={monthJobs.length === 0}
            testID="billing-share-csv"
          >
            <Share2 size={18} color={Colors.navy} strokeWidth={2.5} />
            <Text style={styles.secondaryBtnText}>
              {Platform.OS === "web" ? "Download Billing CSV" : "Share Billing file"}
            </Text>
          </Pressable>

          {monthJobs.length === 0 ? (
            <Text style={styles.emptyHint}>
              No completed or paid jobs in {MONTHS[month]} {year} yet.
            </Text>
          ) : null}
        </View>

        {groups.map((g) => (
          <View key={g.groupKey || "none"} style={styles.groupCard}>
            <View style={styles.groupHeader}>
              <FileSpreadsheet size={15} color={Colors.navy} />
              <Text style={styles.groupName} numberOfLines={1}>
                {g.name}
              </Text>
              {g.owed > 0 && g.accountId ? (
                <Pressable
                  onPress={() => router.push(`/invoice/${g.accountId}`)}
                  style={styles.invoiceBtn}
                  testID={`invoice-${g.accountId}`}
                >
                  <Receipt size={13} color={Colors.onPrimary} strokeWidth={2.5} />
                  <Text style={styles.invoiceBtnText}>Invoice</Text>
                </Pressable>
              ) : null}
              <Text style={styles.groupTotal}>{formatMoney(g.paid + g.owed)}</Text>
            </View>
            {g.jobs.map((j) => {
              const paid = j.stage === "paid";
              return (
                <View key={j.id} style={styles.jobRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.jobTitle} numberOfLines={1}>
                      {j.title}
                    </Text>
                    <Text style={styles.jobDate}>
                      {j.completedDate ? keyToDisplay(j.completedDate) : ""} ·{" "}
                      {paid ? "Paid" : "Owed"}
                    </Text>
                  </View>
                  <Text style={[styles.jobAmount, { color: paid ? Colors.brandText : Colors.danger }]}>
                    {formatMoney(j.amount)}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.cream },
    content: { padding: 20, paddingBottom: 40, gap: 12 },
    headerRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 4,
      marginLeft: -8,
    },
    title: { fontSize: 28, fontWeight: "800", color: Colors.ink, letterSpacing: -0.5 },
    subtitle: { fontSize: 13, color: Colors.inkSoft, marginTop: 4 },
    monthRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
      marginTop: 4,
    },
    monthBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    monthLabel: { fontSize: 16, fontWeight: "800", color: Colors.ink, minWidth: 150, textAlign: "center" },
    totalsCard: {
      flexDirection: "row",
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 16,
      padding: 16,
    },
    totalCol: { flex: 1, alignItems: "center", gap: 3 },
    totalValue: { fontSize: 17, fontWeight: "800" },
    totalLabel: { fontSize: 11, fontWeight: "700", color: Colors.inkMuted, textTransform: "uppercase", letterSpacing: 0.6 },
    actions: { gap: 8 },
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
    secondaryBtn: {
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
    secondaryBtnText: { color: Colors.navy, fontSize: 15, fontWeight: "700" },
    emptyHint: { fontSize: 13, color: Colors.inkMuted, textAlign: "center", paddingVertical: 8 },
    groupCard: {
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 16,
      padding: 14,
    },
    groupHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
    invoiceBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: Colors.brand,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 9,
    },
    invoiceBtnText: { color: Colors.onPrimary, fontSize: 11, fontWeight: "800" },
    groupName: { flex: 1, fontSize: 14, fontWeight: "800", color: Colors.ink },
    groupTotal: { fontSize: 14, fontWeight: "800", color: Colors.navy },
    jobRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 8,
      borderTopWidth: 1,
      borderTopColor: Colors.line,
    },
    jobTitle: { fontSize: 13, fontWeight: "600", color: Colors.ink },
    jobDate: { fontSize: 11, color: Colors.inkMuted, marginTop: 2 },
    jobAmount: { fontSize: 13, fontWeight: "700" },
    openSection: {
      gap: 8,
      padding: 12,
      borderRadius: 18,
      backgroundColor: "rgba(220,38,38,0.05)",
      borderWidth: 1,
      borderColor: "rgba(220,38,38,0.18)",
    },
    openHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
    openTitle: { fontSize: 14, fontWeight: "800", color: Colors.ink },
    openHint: { fontSize: 12, color: Colors.inkSoft, marginBottom: 2 },
  });
