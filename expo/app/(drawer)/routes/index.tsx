import React, { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MapPin, Route as RouteIcon } from "lucide-react-native";
import Colors, { type ThemeColors } from "@/constants/colors";
import DrawerMenuButton from "@/components/DrawerMenuButton";
import { useLocations } from "@/providers/LocationsProvider";
import { useJobs } from "@/providers/JobsProvider";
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
  const today = todayKey();

  const stops = useMemo(() => {
    return locations
      .filter((l) => l.isAccount)
      .map((loc) => ({ loc, info: computeStop(loc, jobs) }))
      .filter((s): s is Stop => s.info !== null && s.info.status !== "upcoming")
      .sort((a, b) => {
        // Overdue first, most-overdue first; never-serviced ranks with due.
        const rank = (s: Stop) => (s.info.status === "overdue" ? 0 : 1);
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        if (a.info.nextDueKey && b.info.nextDueKey && a.info.nextDueKey !== b.info.nextDueKey) {
          return a.info.nextDueKey < b.info.nextDueKey ? -1 : 1;
        }
        return a.loc.businessName.localeCompare(b.loc.businessName);
      });
  }, [locations, jobs]);

  const overdueCount = stops.filter((s) => s.info.status === "overdue").length;

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <FlatList
        data={stops}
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
          </View>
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
        renderItem={({ item }) => {
          const { loc, info } = item;
          const overdue = info.status === "overdue";
          return (
            <Pressable
              onPress={() => router.push(`/account/${loc.id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
              testID={`stop-${loc.id}`}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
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
              <MapPin size={16} color={Colors.inkMuted} />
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
    cardTitle: { fontSize: 15, fontWeight: "700", color: Colors.ink },
    cardSub: { fontSize: 12, color: Colors.inkSoft, marginTop: 3 },
    pill: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 9,
    },
    pillText: { fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
    empty: {
      alignItems: "center",
      gap: 8,
      paddingVertical: 40,
      paddingHorizontal: 20,
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink },
    emptyText: { fontSize: 13, color: Colors.inkMuted, textAlign: "center", lineHeight: 19 },
  });
