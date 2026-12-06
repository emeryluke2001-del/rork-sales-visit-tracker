import React, { useMemo } from "react";
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  Phone,
  Mail,
  MapPin,
  Navigation,
  Plus,
  DollarSign,
  Receipt,
  Wallet,
  Briefcase,
  Wrench,
  XCircle,
} from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useFeatures } from "@/hooks/useFeatures";
import { useLocationById, useLocations } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { STAGE_META, formatMoney, type Job } from "@/types/job";
import {
  computeStop,
  frequencyLabel,
  keyToDisplay,
  dateToKey,
  todayKey,
} from "@/utils/serviceSchedule";

const OPEN_STAGES = new Set(["quoted", "scheduled", "in_progress"]);

export default function AccountDetailScreen() {
  const styles = makeStyles(Colors);
  const { id } = useLocalSearchParams<{ id: string }>();
  const location = useLocationById(id);
  const { jobsByAccount, deleteJobs } = useJobs();
  const { updateLocation } = useLocations();
  const { can } = useFeatures();
  const serviceOn = can("account.service");
  const invoiceOn = can("billing.invoice");
  const cancelOn = can("account.cancel");

  const jobs = useMemo(
    () => (id ? jobsByAccount[id] ?? [] : []),
    [jobsByAccount, id]
  );

  const stop = useMemo(
    () => (location && location.isAccount ? computeStop(location, jobs) : null),
    [location, jobs]
  );

  /** Small date for a job row: the day that matters for its stage — the
   *  scheduled day while work is open, the completed day once done/paid,
   *  else the local day it was created. */
  const jobDateLabel = (j: Job): string => {
    if (
      j.stage !== "completed" &&
      j.stage !== "paid" &&
      j.scheduledDate
    ) {
      return keyToDisplay(j.scheduledDate);
    }
    if (j.completedDate) return keyToDisplay(j.completedDate);
    const created = new Date(j.createdAt);
    if (isNaN(created.getTime())) return "—";
    return keyToDisplay(dateToKey(created));
  };

  const totals = useMemo(() => {
    const paid = jobs.filter((j) => j.stage === "paid").reduce((a, j) => a + j.amount, 0);
    const owed = jobs.filter((j) => j.stage === "completed").reduce((a, j) => a + j.amount, 0);
    const open = jobs.filter((j) => j.stage === "quoted" || j.stage === "scheduled" || j.stage === "in_progress").reduce((a, j) => a + j.amount, 0);
    return { paid, owed, open };
  }, [jobs]);

  if (!location || !location.isAccount) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>Account not found</Text>
      </View>
    );
  }

  if (location.canceledAt) {
    return (
      <>
        <Stack.Screen options={{ title: location.businessName }} />
        <View style={styles.notFound}>
          <XCircle size={28} color={Colors.inkMuted} />
          <Text style={[styles.notFoundText, { marginTop: 10, fontWeight: "700" }]}>
            Canceled {keyToDisplay(location.canceledAt)}
          </Text>
          <Text style={[styles.notFoundText, { marginTop: 4, textAlign: "center", paddingHorizontal: 40 }]}>
            Unpaid work stays in Billing until it is paid.
          </Text>
        </View>
      </>
    );
  }

  const confirmCancel = () => {
    const openJobs = jobs.filter((j) => OPEN_STAGES.has(j.stage));
    const unpaid = jobs.filter((j) => j.stage === "completed");
    const lines: string[] = [
      `${location.businessName} will disappear from Customers, Due and every list right away.`,
    ];
    if (openJobs.length > 0) {
      lines.push(
        `${openJobs.length} open job${openJobs.length === 1 ? "" : "s"} (quoted, scheduled or in progress) will be deleted.`
      );
    }
    if (unpaid.length > 0) {
      lines.push(
        `${unpaid.length} unpaid job${unpaid.length === 1 ? "" : "s"} (${formatMoney(
          unpaid.reduce((a, j) => a + j.amount, 0)
        )}) will stay in Billing under "Canceled accounts: still open" until paid.`
      );
    }
    lines.push("Paid history is kept as \u201cUnlinked \u00b7 " + location.businessName + "\u201d.");
    Alert.alert("Cancel this account?", lines.join("\n\n"), [
      { text: "Keep account", style: "cancel" },
      {
        text: openJobs.length > 0 ? `Cancel & delete ${openJobs.length}` : "Cancel account",
        style: "destructive",
        onPress: () => {
          if (openJobs.length > 0) deleteJobs(openJobs.map((j) => j.id));
          updateLocation(location.id, { canceledAt: todayKey() });
          if (router.canGoBack()) router.back();
          else router.replace("/(drawer)/routes/customers");
        },
      },
    ]);
  };

  const callPhone = () => {
    if (location.contactPhone) Linking.openURL(`tel:${location.contactPhone}`).catch(() => {});
  };
  const email = () => {
    if (location.contactEmail) Linking.openURL(`mailto:${location.contactEmail}`).catch(() => {});
  };
  const openMaps = () => {
    const q = encodeURIComponent(location.address || location.businessName);
    const url = Platform.select({
      ios: `http://maps.apple.com/?q=${q}`,
      android: `geo:0,0?q=${q}`,
      default: `https://maps.google.com/?q=${q}`,
    });
    if (url) Linking.openURL(url).catch(() => {});
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: location.businessName,
          headerRight: () => (
            <Pressable
              onPress={() => router.push(`/location/edit/${location.id}`)}
              hitSlop={12}
              style={{ marginRight: 6 }}
            >
              <Text style={{ color: Colors.navy, fontWeight: "700", fontSize: 14 }}>Edit</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: Colors.cream }}
        contentContainerStyle={styles.content}
      >
        <View style={styles.hero}>
          <View style={[styles.badge, { backgroundColor: "rgba(52,211,153,0.16)" }]}>
            <Text style={[styles.badgeText, { color: Colors.brandText }]}>Account</Text>
          </View>
          <Text style={styles.heroName}>{location.businessName}</Text>
          {location.contactName ? (
            <Text style={styles.heroContact}>{location.contactName}</Text>
          ) : null}
        </View>

        <View style={styles.moneyGrid}>
          <View style={[styles.moneyCard, { borderColor: Colors.brandText }]}>
            <DollarSign size={16} color={Colors.brandText} />
            <Text style={[styles.moneyValue, { color: Colors.brandText }]}>{formatMoney(totals.paid)}</Text>
            <Text style={styles.moneyLabel}>Total paid</Text>
          </View>
          <View style={[styles.moneyCard, { borderColor: Colors.danger }]}>
            <Wallet size={16} color={Colors.danger} />
            <Text style={[styles.moneyValue, { color: Colors.danger }]}>{formatMoney(totals.owed)}</Text>
            <Text style={styles.moneyLabel}>Still owed</Text>
          </View>
        </View>

        {(location.address || location.contactPhone || location.contactEmail) && (
          <View style={styles.card}>
            {location.address ? (
              <Pressable style={styles.detailRow} onPress={openMaps}>
                <MapPin size={16} color={Colors.inkSoft} />
                <Text style={styles.detailText}>{location.address}</Text>
              </Pressable>
            ) : null}
            {location.contactPhone ? (
              <Pressable style={styles.detailRow} onPress={callPhone}>
                <Phone size={16} color={Colors.inkSoft} />
                <Text style={styles.detailText}>{location.contactPhone}</Text>
              </Pressable>
            ) : null}
            {location.contactEmail ? (
              <Pressable style={styles.detailRow} onPress={email}>
                <Mail size={16} color={Colors.inkSoft} />
                <Text style={styles.detailText}>{location.contactEmail}</Text>
              </Pressable>
            ) : null}
            {location.notes ? (
              <View style={{ marginTop: 8 }}>
                <Text style={styles.cardLabel}>NOTES</Text>
                <Text style={styles.notesText}>{location.notes}</Text>
              </View>
            ) : null}
          </View>
        )}

        {serviceOn ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>SERVICE</Text>
            <Text style={styles.serviceFreq}>{frequencyLabel(location)}</Text>
            <Text style={styles.serviceSub}>
              {stop?.lastServiceKey
                ? `Last service ${keyToDisplay(stop.lastServiceKey)}`
                : "No services logged yet"}
              {stop?.nextDueKey ? ` · next due ${keyToDisplay(stop.nextDueKey)}` : ""}
            </Text>
            <Pressable
              onPress={() => router.push(`/service/${location.id}`)}
              style={({ pressed }) => [styles.logBtn, pressed && { opacity: 0.9 }]}
              testID="log-service-btn"
            >
              <Wrench size={15} color={Colors.onPrimary} strokeWidth={2.5} />
              <Text style={styles.logBtnText}>Log service</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.jobHeader}>
            <Text style={styles.cardLabel}>
              JOBS · {jobs.length}
              {totals.open > 0 ? ` · ${formatMoney(totals.open)} in pipeline` : ""}
            </Text>
            <View style={styles.jobActions}>
              {invoiceOn && totals.owed > 0 ? (
                <Pressable
                  onPress={() => router.push(`/invoice/${location.id}`)}
                  style={styles.invoiceBtn}
                  testID="account-invoice"
                >
                  <Receipt size={13} color={Colors.onPrimary} strokeWidth={2.5} />
                  <Text style={styles.invoiceBtnText}>Invoice</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => router.push(`/job/new?accountId=${location.id}`)}
                style={styles.addJobBtn}
                testID="add-account-job"
              >
                <Plus size={14} color={Colors.onPrimary} strokeWidth={2.5} />
                <Text style={styles.addJobText}>Add job</Text>
              </Pressable>
            </View>
          </View>
          {jobs.length === 0 ? (
            <View style={styles.emptyJobs}>
              <Briefcase size={18} color={Colors.inkMuted} />
              <Text style={styles.emptyJobsText}>
                No jobs yet for this account.
              </Text>
            </View>
          ) : (
            <View style={{ marginTop: 4 }}>
              {jobs.map((j) => {
                const sm = STAGE_META[j.stage];
                return (
                  <Pressable
                    key={j.id}
                    onPress={() => router.push(`/job/${j.id}`)}
                    style={styles.jobRow}
                    testID={`account-job-${j.id}`}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={styles.jobTitle} numberOfLines={1}>
                          {j.title}
                        </Text>
                        <Text style={styles.jobDate}>{jobDateLabel(j)}</Text>
                      </View>
                      <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
                        <View style={[styles.stageMini, { backgroundColor: sm.bg, marginTop: 0 }]}>
                          <Text style={[styles.stageMiniText, { color: sm.color }]}>
                            {sm.label}
                          </Text>
                        </View>
                        {j.invoicedAt ? (
                          <View
                            style={[
                              styles.stageMini,
                              { backgroundColor: "rgba(17,115,66,0.12)", marginTop: 0 },
                            ]}
                          >
                            <Text
                              style={[styles.stageMiniText, { color: Colors.brandText }]}
                            >
                              Invoiced {j.invoicedAt ? keyToDisplay(j.invoicedAt) : ""}
                              {j.invoiceNumber ? ` · ${j.invoiceNumber}` : ""}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <Text style={styles.jobAmount}>{formatMoney(j.amount)}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <Pressable onPress={openMaps} style={styles.dirBtn}>
          <Navigation size={16} color={Colors.navy} />
          <Text style={styles.dirText}>Get directions</Text>
        </Pressable>

        {cancelOn ? (
          <Pressable
            onPress={confirmCancel}
            style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.8 }]}
            testID="cancel-account"
          >
            <XCircle size={16} color={Colors.danger} />
            <Text style={styles.cancelText}>Cancel account</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
  content: { padding: 20, paddingBottom: 60, gap: 14 },
  notFound: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Colors.cream },
  notFoundText: { color: Colors.inkSoft },
  hero: {
    backgroundColor: Colors.paper,
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.line,
    gap: 8,
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  badgeText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase" },
  heroName: { fontSize: 22, fontWeight: "800", color: Colors.ink, letterSpacing: -0.3 },
  heroContact: { fontSize: 14, color: Colors.inkSoft, marginTop: 2 },
  moneyGrid: { flexDirection: "row", gap: 12 },
  moneyCard: {
    flex: 1,
    backgroundColor: Colors.paper,
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    gap: 4,
  },
  moneyValue: { fontSize: 20, fontWeight: "800" },
  moneyLabel: { fontSize: 12, color: Colors.inkSoft, fontWeight: "600" },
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
    marginBottom: 6,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  detailText: { flex: 1, fontSize: 14, color: Colors.ink },
  notesText: { fontSize: 14, color: Colors.ink, lineHeight: 21 },
  jobHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    gap: 8,
  },
  jobActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  invoiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.brand,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  invoiceBtnText: { color: Colors.onPrimary, fontSize: 12, fontWeight: "700" },
  addJobBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.brand,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  addJobText: { color: Colors.onPrimary, fontSize: 12, fontWeight: "700" },
  emptyJobs: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
  },
  emptyJobsText: { fontSize: 13, color: Colors.inkMuted },
  jobRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
  },
  jobTitle: { flex: 1, fontSize: 14, fontWeight: "600", color: Colors.ink },
  jobDate: { fontSize: 12, color: Colors.inkMuted, fontWeight: "600" },
  serviceFreq: { fontSize: 17, fontWeight: "800", color: Colors.ink },
  serviceSub: { fontSize: 13, color: Colors.inkSoft, marginTop: 3, marginBottom: 12 },
  logBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: Colors.brand,
    borderRadius: 12,
    paddingVertical: 12,
  },
  logBtnText: { color: Colors.onPrimary, fontSize: 14, fontWeight: "800" },
  stageMini: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  stageMiniText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    textAlign: "center",
  },
  jobAmount: { fontSize: 14, fontWeight: "700", color: Colors.brandText },
  dirBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.paper,
  },
  dirText: { color: Colors.navy, fontSize: 14, fontWeight: "700" },
  cancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(220,38,38,0.25)",
    backgroundColor: "rgba(220,38,38,0.05)",
  },
  cancelText: { color: Colors.danger, fontSize: 14, fontWeight: "700" },
  });
