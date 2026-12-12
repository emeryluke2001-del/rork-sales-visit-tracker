import React, { useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Check, Plus, Briefcase, Pencil, Trash2 } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import { useJobs } from "@/providers/JobsProvider";
import { useLocations } from "@/providers/LocationsProvider";
import { Job, JobStage, STAGE_META, STAGE_ORDER, formatMoney } from "@/types/job";
import { todayKey, keyToDisplay, addDaysKey, parseDisplay, formatDateInputDigits } from "@/utils/serviceSchedule";
import * as Haptics from "expo-haptics";
import DrawerMenuButton from "@/components/DrawerMenuButton";
import { useFeatures } from "@/hooks/useFeatures";

/**
 * pipeline: Sales jobs (quotes to paid). With Accounts on, jobs logged from a
 * service preset belong to Work, not the pipeline.
 * work: jobs on active accounts; no Quoted stage (that is sales).
 */
export type JobsScope = "pipeline" | "work";

type RangeKey = "all" | "week" | "month" | "custom";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "all", label: "All time" },
  { key: "week", label: "Last 7 days" },
  { key: "month", label: "Last month" },
  { key: "custom", label: "Custom" },
];

const WORK_STAGES: JobStage[] = STAGE_ORDER.filter((s) => s !== "quoted");

function filtersFor(stages: JobStage[]): { key: "all" | JobStage; label: string }[] {
  return [
    { key: "all", label: "All" },
    ...stages.map((s) => ({ key: s as "all" | JobStage, label: STAGE_META[s].label })),
  ];
}

function StageChip({
  stage,
  onPress,
}: {
  stage: JobStage;
  onPress: () => void;
}) {
  const styles = makeStyles(Colors);
  const meta = STAGE_META[stage];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={[styles.stageChip, { backgroundColor: meta.bg }]}
      testID={`stage-chip-${stage}`}
    >
      <Text style={[styles.stageChipText, { color: meta.color }]}>{meta.label}</Text>
    </Pressable>
  );
}

export default function JobsListScreen({ scope }: { scope: JobsScope }) {
  const styles = makeStyles(Colors);
  const { jobs: allJobs, updateJob, deleteJob } = useJobs();
  const { locations, allLocations } = useLocations();
  const { can } = useFeatures();
  const accountsOn = can("workspace.accounts");
  const stages = scope === "work" ? WORK_STAGES : STAGE_ORDER;
  const FILTERS = useMemo(() => filtersFor(stages), [stages]);
  const [filter, setFilter] = useState<"all" | JobStage>("all");

  // Work screen: how far back the list reaches. "Done" means the job's
  // completed date (falls back to the paid date). All time shows everything.
  const [range, setRange] = useState<RangeKey>("all");
  const [customRange, setCustomRange] = useState<{ start: string; end: string } | null>(null);
  const [rangeSheetOpen, setRangeSheetOpen] = useState<boolean>(false);
  const [fromText, setFromText] = useState<string>("");
  const [toText, setToText] = useState<string>("");
  const [rangeError, setRangeError] = useState<string | null>(null);

  const rangeWindow = useMemo<{ start?: string; end?: string }>(() => {
    if (range === "week") {
      const today = todayKey();
      return { start: addDaysKey(today, -6) ?? today, end: today };
    }
    if (range === "month") {
      const today = todayKey();
      return { start: addDaysKey(today, -29) ?? today, end: today };
    }
    if (range === "custom" && customRange) return customRange;
    return {};
  }, [range, customRange]);

  const openRangeSheet = () => {
    const from = customRange?.start ? keyToDisplay(customRange.start) : "";
    const to = customRange?.end ? keyToDisplay(customRange.end) : "";
    setFromText(from);
    setToText(to);
    setRangeError(null);
    setRangeSheetOpen(true);
  };

  const applyCustomRange = () => {
    const start = parseDisplay(fromText);
    const end = parseDisplay(toText);
    if (!start || !end) {
      setRangeError("Enter both dates as MM/DD/YY or MM/DD/YYYY");
      return;
    }
    if (start > end) {
      setRangeError("From date must be on or before To date");
      return;
    }
    setRangeError(null);
    setCustomRange({ start, end });
    setRange("custom");
    setRangeSheetOpen(false);
  };

  const jobs = useMemo(() => {
    const canceled = new Set(allLocations.filter((l) => l.canceledAt).map((l) => l.id));
    const activeAccounts = new Set(locations.filter((l) => l.isAccount).map((l) => l.id));
    return allJobs.filter((j) => {
      // Canceled accounts are hidden everywhere except Billing.
      if (j.accountId && canceled.has(j.accountId)) return false;
      if (scope === "work") {
        return !!j.accountId && activeAccounts.has(j.accountId) && j.stage !== "quoted";
      }
      return accountsOn ? !j.presetId : true;
    });
  }, [allJobs, allLocations, locations, scope, accountsOn]);

  // Date range (Work only): keep jobs whose done date falls in the window.
  const rangedJobs = useMemo(() => {
    if (scope !== "work" || range === "all") return jobs;
    const { start, end } = rangeWindow;
    if (!start || !end) return jobs;
    return jobs.filter((j) => {
      const doneKey = j.completedDate ?? j.paidDate;
      return !!doneKey && doneKey >= start && doneKey <= end;
    });
  }, [jobs, scope, range, rangeWindow]);
  // Stage picker replaces the native Alert (which could not be styled).
  const [stageTarget, setStageTarget] = useState<Job | null>(null);

  const accountName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const l of locations) map[l.id] = l.businessName;
    return map;
  }, [locations]);

  const visible = useMemo(() => {
    const filtered = rangedJobs.filter((j) => filter === "all" || j.stage === filter);
    const open = filtered.filter((j) => j.stage !== "paid");
    const paid = filtered.filter((j) => j.stage === "paid");
    return [...open, ...paid];
  }, [rangedJobs, filter]);

  const haptic = () => {
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
  };

  const pickStage = (job: Job, s: JobStage) => {
    const patch: Partial<Job> = { stage: s };
    if (s === "paid") {
      // Stamp the day it was paid; keep an existing paid date.
      if (!job.paidDate) patch.paidDate = todayKey();
    } else if (job.stage === "paid") {
      // Leaving Paid clears the paid date.
      patch.paidDate = undefined;
    }
    if ((s === "completed" || s === "paid") && !job.completedDate) {
      patch.completedDate = todayKey();
    }
    updateJob(job.id, patch);
    setStageTarget(null);
  };

  const confirmDelete = (job: Job) => {
    Alert.alert("Delete job?", `"${job.title}" will be removed permanently.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteJob(job.id),
      },
    ]);
  };

  const outstanding = useMemo(
    () => rangedJobs.filter((j) => j.stage === "completed").reduce((a, j) => a + j.amount, 0),
    [rangedJobs]
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flex: 1 }}>
          <DrawerMenuButton />
          <View style={{ flex: 1 }}>
            <Text style={styles.hello}>{scope === "work" ? "Work" : "Pipeline"}</Text>
            <Text style={styles.subhello}>
              {range === "all"
                ? `${rangedJobs.length} job${rangedJobs.length === 1 ? "" : "s"} · ${formatMoney(outstanding)} outstanding`
                : `${rangedJobs.length} done · ${formatMoney(outstanding)} outstanding`}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => {
            haptic();
            router.push("/job/new");
          }}
          style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.85 }]}
          testID="add-job-button"
        >
          <Plus size={20} color={Colors.onPrimary} strokeWidth={2.5} />
        </Pressable>
      </View>

      {/* Stage filter tabs — same structure and styles as the Sales screen's
          chip row (row wrapper + plain text), which renders correctly on
          device; the text sets its own height so nothing clips it. */}
      <View style={styles.filterRow}>
        <FlatList
          horizontal
          data={FILTERS}
          keyExtractor={(i) => i.key}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 16 }}
          renderItem={({ item }) => {
            const active = filter === item.key;
            return (
              <Pressable
                onPress={() => {
                  haptic();
                  setFilter(item.key);
                }}
                style={[styles.chip, active && styles.chipActive]}
                testID={`filter-${item.key}`}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      {/* Work only: date range of the work shown. */}
      {scope === "work" ? (
        <View style={styles.filterRow}>
          <FlatList
            horizontal
            data={RANGES}
            keyExtractor={(i) => i.key}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingRight: 16 }}
            renderItem={({ item }) => {
              const active =
                range === item.key || (item.key === "custom" && range === "custom");
              return (
                <Pressable
                  onPress={() => {
                    haptic();
                    if (item.key === "custom") {
                      openRangeSheet();
                    } else {
                      setRange(item.key);
                    }
                  }}
                  style={[styles.chip, active && styles.chipActive]}
                  testID={`range-${item.key}`}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {item.key === "custom" && range === "custom" && customRange
                      ? `${keyToDisplay(customRange.start)}–${keyToDisplay(customRange.end)}`
                      : item.label}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>
      ) : null}

      <FlatList
        data={visible}
        keyExtractor={(i) => i.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          return (
            <View style={styles.card}>
              <Pressable
                onPress={() => router.push(`/job/${item.id}`)}
                style={({ pressed }) => [pressed && { opacity: 0.8 }]}
                testID={`job-card-${item.id}`}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {item.accountId
                        ? accountName[item.accountId] ?? "Account"
                        : item.unlinkedName
                          ? `Unlinked · ${item.unlinkedName}`
                          : "No account"}
                      {item.completedDate
                        ? ` · done ${keyToDisplay(item.completedDate)}`
                        : item.scheduledDate
                          ? ` · sched ${keyToDisplay(item.scheduledDate)}`
                          : ""}
                    </Text>
                  </View>
                  <Text style={styles.amount}>{formatMoney(item.amount)}</Text>
                </View>
              </Pressable>
              <View style={styles.cardFooter}>
                <StageChip stage={item.stage} onPress={() => setStageTarget(item)} />
                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() => router.push(`/job/edit/${item.id}`)}
                    hitSlop={10}
                    style={styles.iconBtn}
                    testID={`edit-job-${item.id}`}
                  >
                    <Pencil size={16} color={Colors.inkSoft} />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDelete(item)}
                    hitSlop={10}
                    style={styles.iconBtn}
                    testID={`delete-job-${item.id}`}
                  >
                    <Trash2 size={16} color={Colors.danger} />
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Briefcase size={28} color={Colors.navy} />
            </View>
            <Text style={styles.emptyTitle}>
              {rangedJobs.length === 0
                ? range === "all"
                  ? scope === "work"
                    ? "No work logged yet"
                    : "No deals yet"
                  : "No work in this range"
                : "Nothing in this stage"}
            </Text>
            <Text style={styles.emptyText}>
              {rangedJobs.length === 0
                ? range === "all"
                  ? scope === "work"
                    ? "Work logged on your customers shows up here. Tap + to add a job."
                    : "Tap + to add a quote or job. Link it to a lead or account to track income."
                  : "Try a wider date range."
                : "Try a different stage filter."}
            </Text>
          </View>
        }
      />

      {/* Stage picker — a styled sheet instead of the native alert. */}
      <Modal
        visible={stageTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setStageTarget(null)}
      >
        <Pressable style={styles.pickerOverlay} onPress={() => setStageTarget(null)}>
          <View style={styles.pickerContent}>
            <Text style={styles.pickerTitle}>Set stage</Text>
            {stageTarget ? (
              <Text style={styles.pickerSub} numberOfLines={1}>
                {stageTarget.title}
              </Text>
            ) : null}
            {stages.map((s) => {
              const meta = STAGE_META[s];
              const active = stageTarget?.stage === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => stageTarget && pickStage(stageTarget, s)}
                  style={[styles.pickerRow, active && styles.pickerRowActive]}
                  testID={`picker-stage-${s}`}
                >
                  <Text style={[styles.pickerRowText, active && { color: meta.color, fontWeight: "700" }]}>
                    {meta.label}
                  </Text>
                  {active ? <Check size={16} color={meta.color} /> : null}
                </Pressable>
              );
            })}
            <Pressable onPress={() => setStageTarget(null)} style={styles.pickerCancel}>
              <Text style={styles.pickerCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Custom date range sheet (Work). */}
      <Modal
        visible={rangeSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRangeSheetOpen(false)}
      >
        <Pressable style={styles.pickerOverlay} onPress={() => setRangeSheetOpen(false)}>
          <View style={styles.pickerContent}>
            <Text style={styles.pickerTitle}>Custom range</Text>
            <Text style={styles.pickerSub}>
              Shows work completed between these dates.
            </Text>
            <View style={styles.rangeInputsRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rangeLabel}>From</Text>
                <TextInput
                  value={fromText}
                  onChangeText={(t) => {
                    setFromText(formatDateInputDigits(t));
                    if (rangeError) setRangeError(null);
                  }}
                  placeholder="MM/DD/YYYY"
                  placeholderTextColor={Colors.inkMuted}
                  keyboardType="number-pad"
                  style={styles.rangeInput}
                  testID="range-from"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rangeLabel}>To</Text>
                <TextInput
                  value={toText}
                  onChangeText={(t) => {
                    setToText(formatDateInputDigits(t));
                    if (rangeError) setRangeError(null);
                  }}
                  placeholder="MM/DD/YYYY"
                  placeholderTextColor={Colors.inkMuted}
                  keyboardType="number-pad"
                  style={styles.rangeInput}
                  testID="range-to"
                />
              </View>
            </View>
            {rangeError ? <Text style={styles.rangeError}>{rangeError}</Text> : null}
            <Pressable
              onPress={applyCustomRange}
              style={styles.rangeApply}
              testID="range-apply"
            >
              <Text style={styles.rangeApplyText}>Apply</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setRange("all");
                setRangeSheetOpen(false);
              }}
              style={styles.pickerCancel}
              testID="range-clear"
            >
              <Text style={styles.pickerCancelText}>Back to all time</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.cream },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 12,
    paddingRight: 20,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  hello: { fontSize: 24, fontWeight: "800", color: Colors.ink, letterSpacing: -0.5 },
  subhello: { fontSize: 12, color: Colors.inkSoft, marginTop: 2 },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.brand,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.navy,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 4,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    // Explicit centering + line height so the label sits centered in the pill
    // on web too (browsers lay text out differently than native).
    alignItems: "center",
    justifyContent: "center",
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 20,
    paddingVertical: 12,
  },
  chipText: { fontSize: 13, color: Colors.inkSoft, fontWeight: "600" },
  chipTextActive: { color: Colors.onPrimary },
  listContent: { paddingHorizontal: 20, paddingBottom: 100, gap: 12, paddingTop: 4 },
  card: {
    backgroundColor: Colors.paper,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.line,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink },
  cardSub: { fontSize: 12, color: Colors.inkSoft, marginTop: 3 },
  amount: { fontSize: 15, fontWeight: "800", color: Colors.brandText },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stageChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  stageChipText: {
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
    // No fixed lineHeight: with the phone's font scale the glyphs grow past a
    // hardcoded line box and get clipped at the bottom. The text sets its own
    // height; the chip's centering keeps the label seated in the pill.
    includeFontPadding: false,
  },
  cardActions: { flexDirection: "row", gap: 8 },
  iconBtn: { padding: 6 },
  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 40 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.paper,
    borderWidth: 1,
    borderColor: Colors.line,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: Colors.ink, marginBottom: 6 },
  emptyText: { fontSize: 14, color: Colors.inkSoft, textAlign: "center", lineHeight: 20 },
  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(8,19,39,0.5)",
    justifyContent: "flex-end",
  },
  pickerContent: {
    backgroundColor: Colors.paper,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  pickerTitle: { fontSize: 17, fontWeight: "800", color: Colors.ink },
  pickerSub: { fontSize: 13, color: Colors.inkSoft, marginTop: 2, marginBottom: 8 },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  pickerRowActive: { backgroundColor: "rgba(17,115,66,0.08)" },
  pickerRowText: { fontSize: 15, color: Colors.ink, fontWeight: "600" },
  pickerCancel: {
    alignItems: "center",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    marginTop: 8,
  },
  pickerCancelText: { fontSize: 14, fontWeight: "700", color: Colors.danger },
  rangeInputsRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  rangeLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: Colors.inkMuted,
    letterSpacing: 1,
    marginBottom: 6,
  },
  rangeInput: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: Colors.ink,
  },
  rangeError: {
    fontSize: 12,
    fontWeight: "600",
    color: Colors.danger,
    marginTop: 8,
  },
  rangeApply: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 12,
  },
  rangeApplyText: { color: Colors.onPrimary, fontSize: 15, fontWeight: "800" },
  });
