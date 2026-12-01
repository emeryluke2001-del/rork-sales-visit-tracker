import createContextHook from "@nkzw/create-context-hook";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";

// Standing manual route order: location ids in the order the user drives
// them. Stops without an entry fall back to the automatic due/overdue sort.
const ROUTE_ORDER_KEY = "routelog.routeorder.v1";

async function loadRouteOrder(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(ROUTE_ORDER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch (e) {
    console.log("[RouteOrderProvider] load error", e);
    return [];
  }
}

async function saveRouteOrder(order: string[]): Promise<void> {
  await AsyncStorage.setItem(ROUTE_ORDER_KEY, JSON.stringify(order));
}

export const [RouteOrderProvider, useRouteOrder] = createContextHook(() => {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["routeOrder"],
    queryFn: loadRouteOrder,
  });

  const routeOrder: string[] = useMemo(() => query.data ?? [], [query.data]);

  const writeMutation = useMutation({
    mutationFn: async (next: string[]) => {
      await saveRouteOrder(next);
      return next;
    },
    onSuccess: (next) => {
      orderRef.current = next;
      qc.setQueryData(["routeOrder"], next);
    },
  });

  // Latest committed data, so rapid successive writes never work from a stale array.
  const orderRef = useRef<string[]>([]);
  useEffect(() => {
    orderRef.current = routeOrder;
  }, [routeOrder]);

  const setRouteOrder = useCallback(
    (next: string[]) => {
      orderRef.current = next;
      writeMutation.mutate(next);
    },
    [writeMutation]
  );

  const moveStop = useCallback(
    (id: string, orderedIds: string[], delta: -1 | 1) => {
      const from = orderedIds.indexOf(id);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= orderedIds.length) return;
      const next = [...orderedIds];
      next.splice(to, 0, next.splice(from, 1)[0]);
      setRouteOrder(next);
    },
    [setRouteOrder]
  );

  const resetRouteOrder = useCallback(() => {
    setRouteOrder([]);
  }, [setRouteOrder]);

  return {
    routeOrder,
    isLoading: query.isLoading,
    setRouteOrder,
    moveStop,
    resetRouteOrder,
  };
});
