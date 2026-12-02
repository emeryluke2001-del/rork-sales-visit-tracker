import React, { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Plus,
  X,
} from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import DrawerMenuButton from "@/components/DrawerMenuButton";
import { useLocations } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
import { useRouteOrder } from "@/providers/RouteOrderProvider";
import { Location } from "@/types/location";
import {
  StopInfo,
  computeStop,
  frequencyLabel,
  keyToShortLabel,
  todayKey,
} from "@/utils/serviceSchedule";

interface Stop {
  loc: Location;
  /** Null when the account has no usable service frequency (manually added). */
  info: StopInfo | null;
}

export default function DueStopsScreen() {
  const styles = makeStyles(Colors);
  const { locations } = useLocations();
  const { jobs } = useJobs();
  const { routeOrder, setRouteOrder, moveStop, resetRouteOrder } = useRouteOrder();
  const [editing, setEditing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const today = todayKey();

  // Everything that could be a stop: any account, scheduled or not.
  const allStops = useMemo(
    () =>
      locations
        .filter((l) => l.isAccount)
        .map((loc) => ({ loc, info: computeStop(loc, jobs) })),
    [locations, jobs]
  );

  // Automatic candidates: due or overdue accounts, most-overdue first.
  const stopsAuto = useMemo(() => {
    return allStops
      .filter((s): s is Stop & { info: StopInfo } => s.info !== null && s.info.status !== "upcoming")
      .sort((a, b) => {
        const rank = (s: { info: StopInfo }) => (s.info.status === "overdue" ? 0 : 1);
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        if (a.info.nextDueKey && b.info.nextDueKey && a.info.nextDueKey !== b.info.nextDueKey) {
          return a.info.nextDueKey < b.info.nextDueKey ? -1 : 1;
        }
        return a.loc.businessName.localeCompare(b.loc.businessName);
      });
  }, [allStops]);

  const byId = useMemo(() => new Map(allStops.map((s) => [s.loc.id, s])), [allStops]);

  // Manual route order wins and may include accounts that aren't due (or have
  // no schedule at all); everything else keeps the automatic order.
  const stops = useMemo(() => {
    const manual = routeOrder
      .map((id) => byId.get(id))
      .filter((s): s is Stop => s !== undefined);
    const rest = stopsAuto.filter((s) => !routeOrder.includes(s.loc.id));
    return [...manual, ...rest];
  }, [byId, stopsAuto, routeOrder]);

  const overdueCount = stops.filter((s) => s.info?.status === "overdue").length;
  const orderedIds = stops.map((s) => s.loc.id);
  const addable = allStops.filter((s) => !orderedIds.includes(s.loc.id));

  const onMove = (id: string, delta: -1 | 1) => {
    // Order the move against the full displayed list so it persists as the
    // standing route order.
    setRouteOrder(orderedIds);
    moveStop(id, orderedIds, delta);
  };

  const onRemove = (id: string) => {
    setRouteOrder(routeOrder.filter((x) => x !== id));
  };

  const onAddStop = (id: string) => {
    setRouteOrder([...orderedIds, id]);
    setPickerOpen(false);
  };

  const anyAccount = locations.some((l) => l.isAccount);

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <FlatList
        data={stops}
        extraData={editing}
        keyExtractor={(s) => s.loc.id}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerRow}>
            <DrawerMenuButton />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Due</Text>
              <Text style={styles.subtitle}>
                {keyToShortLabel(today)} · {stops.length} stop
                {stops.length === 1 ? "" : "s"}
                {overdueCount > 0 ? ` · ${overdueCount} overdue` : ""}
              </Text>
            </View>
            {anyAccount ? (
              <Pressable
                onPress={() => setEditing((e) => !e)}
                style={[styles.editBtn, editing && styles.editBtnOn]}
                testID="edit-route-toggle"
              >
                {editing ? (
                  <Text style={[styles.editBtnText, editing && styles.editBtnTextOn]}>Done</Text>
                ) : (
                  <Text style={styles.editBtnText}>Edit route</Text>
                )}
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          editing ? (
            <View style={styles.footerGap}>
              <Pressable
                onPress={() => setPickerOpen(true)}
                style={styles.addStopBtn}
                disabled={addable.length === 0}
                testID="add-route-stop"
              >
                <Plus size={16} color={addable.length === 0 ? Colors.inkMuted : Colors.navy} />
                <Text
                  style={[
                    styles.addStopText,
                    addable.length === 0 && { color: Colors.inkMuted },
                  ]}
                >
                  {addable.length === 0 ? "All accounts are on the route" : "Add stop"}
                </Text>
              </Pressable>
              {routeOrder.length > 0 ? (
                <Pressable onPress={resetRouteOrder} style={styles.resetBtn} testID="reset-route-order">
                  <Text style={styles.resetBtnText}>Reset to automatic order</Text>
                </Pressable>
              ) : null}
              <Text style={styles.editHint}>
                Order stops with the arrows; X removes one. Added accounts without a schedule
                stay on the route until you remove them.
              </Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <MapPin size={22} color={Colors.inkMuted} />
            <Text style={styles.emptyTitle}>No stops yet</Text>
            <Text style={styles.emptyText}>
              Accounts with a service frequency appear here when they&apos;re due. Tap Edit
              route to add any account as a stop, or set a frequency on an account to schedule
              it.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const { loc, info } = item;
          const statusPill = !info
            ? { text: "Added", bg: "rgba(14,31,58,0.08)", color: Colors.navy }
            : info.status === "overdue"
              ? { text: "Overdue", bg: "rgba(220,38,38,0.12)", color: Colors.danger }
              : info.status === "due"
                ? { text: "Due", bg: "rgba(5,150,105,0.12)", color: Colors.brandText }
                : { text: "Upcoming", bg: "rgba(14,31,58,0.08)", color: Colors.inkSoft };
          const first = index === 0;
          const last = index === stops.length - 1;
          const inManual = routeOrder.includes(loc.id);
          return (
            <Pressable
              onPress={() => {
                if (!editing) router.push(`/account/${loc.id}`);
              }}
              style={({ pressed }) => [
                styles.card,
                editing && styles.cardEditing,
                !editing && pressed && { opacity: 0.85 },
              ]}
              testID={`stop-${loc.id}`}
            >
              {editing ? (
                <View style={styles.reorderCol}>
                  <Pressable
                    onPress={() => onMove(loc.id, -1)}
                    disabled={first}
                    hitSlop={6}
                    style={styles.reorderBtn}
                    testID={`move-up-${loc.id}`}
                  >
                    <ChevronUp size={18} color={first ? Colors.line : Colors.navy} />
                  </Pressable>
                  <Pressable
                    onPress={() => onMove(loc.id, 1)}
                    disabled={last}
                    hitSlop={6}
                    style={styles.reorderBtn}
                    testID={`move-down-${loc.id}`}
                  >
                    <ChevronDown size={18} color={last ? Colors.line : Colors.navy} />
                  </Pressable>
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {editing ? `${index + 1}. ` : ""}
                  {loc.businessName}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {frequencyLabel(loc)}
                  {info
                    ? info.lastServiceKey
                      ? ` · last serviced ${keyToShortLabel(info.lastServiceKey)}`
                      : " · never serviced"
                    : inManual
                      ? " · added to route"
                      : ""}
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: statusPill.bg }]}>
                <Text style={[styles.pillText, { color: statusPill.color }]}>{statusPill.text}</Text>
              </View>
              {editing && inManual ? (
                <Pressable
                  onPress={() => onRemove(loc.id)}
                  hitSlop={8}
                  style={styles.removeBtn}
                  testID={`remove-stop-${loc.id}`}
                >
                  <X size={16} color={Colors.danger} />
                </Pressable>
              ) : editing ? null : (
                <MapPin size={16} color={Colors.inkMuted} />
              )}
            </Pressable>
          );
        }}
      />

      {/* Add-stop picker */}
      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.pickerOverlay} onPress={() => setPickerOpen(false)}>
          <Pressable style={styles.pickerCard} onPress={() => {}}>
            <Text style={styles.pickerTitle}>Add stop</Text>
            <Text style={styles.pickerSub}>Tap an account to add it to the route.</Text>
            <FlatList
              data={addable}
              keyExtractor={(s) => s.loc.id}
              style={styles.pickerList}
              ListEmptyComponent={
                <Text style={styles.pickerEmpty}>No other accounts.</Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => onAddStop(item.loc.id)}
                  style={styles.pickerRow}
                  testID={`pick-stop-${item.loc.id}`}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerName} numberOfLines={1}>
                      {item.loc.businessName}
                    </Text>
                    <Text style={styles.pickerSubLine} numberOfLines={1}>
                      {frequencyLabel(item.loc)}
                      {item.info?.nextDueKey
                        ? ` · next due ${keyToShortLabel(item.info.nextDueKey)}`
                        : ""}
                    </Text>
                  </View>
                  <Plus size={16} color={Colors.navy} />
                </Pressable>
              )}
            />
            <Pressable onPress={() => setPickerOpen(false)} style={styles.pickerCancel}>
              <Text style={styles.pickerCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.cream },
    content: { padding: 20, paddingBottom: 40, gap: 10 },
    headerRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 4,
      marginBottom: 12,
      marginLeft: -8,
    },
    title: { fontSize: 28, fontWeight: "800", color: Colors.ink, letterSpacing: -0.5 },
    subtitle: { fontSize: 13, color: Colors.inkSoft, marginTop: 4 },
    editBtn: {
      alignSelf: "flex-start",
      marginTop: 6,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.paper,
    },
    editBtnOn: { backgroundColor: Colors.navy, borderColor: Colors.navy },
    editBtnText: { fontSize: 12, fontWeight: "800", color: Colors.navy },
    editBtnTextOn: { color: Colors.onPrimary },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: Colors.paper,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: 16,
      padding: 14,
    },
    cardEditing: { borderColor: Colors.navy },
    cardTitle: { fontSize: 15, fontWeight: "700", color: Colors.ink },
    cardSub: { fontSize: 12, color: Colors.inkSoft, marginTop: 3 },
    reorderCol: { gap: 2 },
    reorderBtn: { padding: 2 },
    removeBtn: { padding: 4 },
    pill: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 9,
    },
    pillText: { fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
    footerGap: { gap: 6, marginTop: 4 },
    addStopBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 13,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: Colors.line,
      backgroundColor: Colors.paper,
      borderStyle: "dashed",
    },
    addStopText: { fontSize: 14, fontWeight: "800", color: Colors.navy },
    resetBtn: { alignSelf: "center", paddingVertical: 8, paddingHorizontal: 14 },
    resetBtnText: { fontSize: 13, fontWeight: "700", color: Colors.danger },
    editHint: { fontSize: 12, color: Colors.inkMuted, textAlign: "center", paddingVertical: 6, lineHeight: 18 },
    empty: {
      alignItems: "center",
      gap: 8,
      paddingVertical: 40,
      paddingHorizontal: 20,
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink },
    emptyText: { fontSize: 13, color: Colors.inkMuted, textAlign: "center", lineHeight: 19 },
    pickerOverlay: {
      flex: 1,
      backgroundColor: "rgba(8,19,39,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    pickerCard: {
      width: "100%",
      maxHeight: "80%",
      backgroundColor: Colors.paper,
      borderRadius: 18,
      padding: 18,
    },
    pickerTitle: { fontSize: 18, fontWeight: "800", color: Colors.ink },
    pickerSub: { fontSize: 12, color: Colors.inkMuted, marginTop: 2, marginBottom: 10 },
    pickerList: { flexGrow: 0 },
    pickerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 11,
      borderTopWidth: 1,
      borderTopColor: Colors.line,
    },
    pickerName: { fontSize: 14, fontWeight: "700", color: Colors.ink },
    pickerSubLine: { fontSize: 11, color: Colors.inkMuted, marginTop: 2 },
    pickerEmpty: { fontSize: 13, color: Colors.inkMuted, textAlign: "center", paddingVertical: 20 },
    pickerCancel: {
      marginTop: 10,
      alignItems: "center",
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: Colors.cream,
    },
    pickerCancelText: { fontSize: 14, fontWeight: "700", color: Colors.navy },
  });
