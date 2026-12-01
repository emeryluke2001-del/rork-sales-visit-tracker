import React, { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Pencil,
  Route as RouteIcon,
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
  info: StopInfo;
}

export default function DueStopsScreen() {
  const styles = makeStyles(Colors);
  const { locations } = useLocations();
  const { jobs } = useJobs();
  const { routeOrder, setRouteOrder, moveStop, resetRouteOrder } = useRouteOrder();
  const [editing, setEditing] = useState(false);
  const today = todayKey();

  // Automatic order: overdue first, most-overdue first.
  const stopsAuto = useMemo(() => {
    return locations
      .filter((l) => l.isAccount)
      .map((loc) => ({ loc, info: computeStop(loc, jobs) }))
      .filter((s): s is Stop => s.info !== null && s.info.status !== "upcoming")
      .sort((a, b) => {
        const rank = (s: Stop) => (s.info.status === "overdue" ? 0 : 1);
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        if (a.info.nextDueKey && b.info.nextDueKey && a.info.nextDueKey !== b.info.nextDueKey) {
          return a.info.nextDueKey < b.info.nextDueKey ? -1 : 1;
        }
        return a.loc.businessName.localeCompare(b.loc.businessName);
      });
  }, [locations, jobs]);

  // Manual route order wins; anything not hand-placed keeps the auto order.
  const stops = useMemo(() => {
    const byId = new Map(stopsAuto.map((s) => [s.loc.id, s]));
    const manual = routeOrder
      .map((id) => byId.get(id))
      .filter((s): s is Stop => s !== undefined);
    const rest = stopsAuto.filter((s) => !routeOrder.includes(s.loc.id));
    return [...manual, ...rest];
  }, [stopsAuto, routeOrder]);

  const overdueCount = stops.filter((s) => s.info.status === "overdue").length;

  const orderedIds = stops.map((s) => s.loc.id);

  const onMove = (id: string, delta: -1 | 1) => {
    // Order the move against the full displayed list so it persists as the
    // standing route order.
    setRouteOrder(orderedIds);
    moveStop(id, orderedIds, delta);
  };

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
            {stops.length > 0 ? (
              <Pressable
                onPress={() => setEditing((e) => !e)}
                style={[styles.editBtn, editing && styles.editBtnOn]}
                testID="edit-route-toggle"
              >
                {editing ? (
                  <Text style={[styles.editBtnText, editing && styles.editBtnTextOn]}>Done</Text>
                ) : (
                  <>
                    <Pencil size={13} color={Colors.navy} strokeWidth={2.5} />
                    <Text style={styles.editBtnText}>Edit route</Text>
                  </>
                )}
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          editing && routeOrder.length > 0 ? (
            <Pressable onPress={resetRouteOrder} style={styles.resetBtn} testID="reset-route-order">
              <Text style={styles.resetBtnText}>Reset to automatic order</Text>
            </Pressable>
          ) : editing ? (
            <Text style={styles.editHint}>
              Use the arrows to put the stops in the order you drive them. Your order is saved.
            </Text>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <RouteIcon size={22} color={Colors.inkMuted} />
            <Text style={styles.emptyTitle}>No stops due</Text>
            <Text style={styles.emptyText}>
              Accounts with a service frequency appear here when they&apos;re due. Set a
              frequency on an account to schedule it.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const { loc, info } = item;
          const overdue = info.status === "overdue";
          const first = index === 0;
          const last = index === stops.length - 1;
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
                  {info.lastServiceKey
                    ? ` · last serviced ${keyToShortLabel(info.lastServiceKey)}`
                    : " · never serviced"}
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: overdue ? "rgba(220,38,38,0.12)" : "rgba(5,150,105,0.12)" }]}>
                <Text style={[styles.pillText, { color: overdue ? Colors.danger : Colors.brandText }]}>
                  {overdue ? "Overdue" : "Due"}
                </Text>
              </View>
              {editing ? null : <MapPin size={16} color={Colors.inkMuted} />}
            </Pressable>
          );
        }}
      />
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
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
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
    pill: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 9,
    },
    pillText: { fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
    resetBtn: { alignSelf: "center", paddingVertical: 10, paddingHorizontal: 14 },
    resetBtnText: { fontSize: 13, fontWeight: "700", color: Colors.danger },
    editHint: { fontSize: 12, color: Colors.inkMuted, textAlign: "center", paddingVertical: 10, lineHeight: 18 },
    empty: {
      alignItems: "center",
      gap: 8,
      paddingVertical: 40,
      paddingHorizontal: 20,
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink },
    emptyText: { fontSize: 13, color: Colors.inkMuted, textAlign: "center", lineHeight: 19 },
  });
