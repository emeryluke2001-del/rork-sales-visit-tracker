import createContextHook from "@nkzw/create-context-hook";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Preset } from "@/types/preset";

const PRESETS_KEY = "salesmanager.presets.v1";

const PRESET_COLORS = ["#117342", "#F59E0B", "#0E1F3A", "#0F766E", "#B45309", "#6D28D9"];

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

async function loadPresets(): Promise<Preset[]> {
  try {
    const raw = await AsyncStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Preset[];
    if (!Array.isArray(parsed)) return [];
    // Rows left unnamed — or the old "New service" placeholder — are never
    // resurrected: a service without a real name is not kept.
    return parsed.filter(
      (p) =>
        p &&
        typeof p.name === "string" &&
        p.name.trim() !== "" &&
        !(p.name === "New service" && p.defaultPrice === 0)
    );
  } catch (e) {
    console.log("[PresetsProvider] load error", e);
    return [];
  }
}

async function savePresets(presets: Preset[]): Promise<void> {
  await AsyncStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
}

export const [PresetsProvider, usePresets] = createContextHook(() => {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["presets"],
    queryFn: loadPresets,
  });

  const presets: Preset[] = useMemo(() => query.data ?? [], [query.data]);

  const writeMutation = useMutation({
    mutationFn: async (next: Preset[]) => {
      await savePresets(next);
      return next;
    },
    onSuccess: (next) => {
      presetsRef.current = next;
      qc.setQueryData(["presets"], next);
    },
  });

  // Latest committed data, so rapid successive writes never work from a stale array.
  const presetsRef = useRef<Preset[]>([]);
  useEffect(() => {
    presetsRef.current = presets;
  }, [presets]);

  const write = useCallback(
    (updater: (prev: Preset[]) => Preset[]) => {
      const next = updater(presetsRef.current);
      presetsRef.current = next;
      // Awaitable (errors are logged, not thrown) so deletes can be awaited.
      return writeMutation
        .mutateAsync(next)
        .catch((e) => console.log("[PresetsProvider] write error", e));
    },
    [writeMutation]
  );

  const addPreset = useCallback(
    (input: Omit<Preset, "id" | "sortOrder" | "color"> & Partial<Pick<Preset, "color">>) => {
      const preset: Preset = {
        ...input,
        color: input.color ?? PRESET_COLORS[presetsRef.current.length % PRESET_COLORS.length],
        id: uid(),
        sortOrder: presetsRef.current.length,
      };
      write((prev) => [...prev, preset]);
      return preset;
    },
    [write]
  );

  const updatePreset = useCallback(
    (id: string, patch: Partial<Preset>) => {
      write((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    },
    [write]
  );

  const deletePreset = useCallback(
    (id: string) => {
      write((prev) => prev.filter((p) => p.id !== id));
    },
    [write]
  );

  const deleteAllPresets = useCallback(() => {
    write(() => []);
  }, [write]);

  const addStarterSet = useCallback(() => {
    const starters: { name: string; defaultPrice: number; estimatedMinutes: number }[] = [
      { name: "Mowed", defaultPrice: 40, estimatedMinutes: 30 },
      { name: "Edged", defaultPrice: 25, estimatedMinutes: 15 },
      { name: "Leaf cleanup", defaultPrice: 60, estimatedMinutes: 45 },
    ];
    write((prev) => {
      const base = prev.length;
      const created = starters.map((s, i) => ({
        ...s,
        color: PRESET_COLORS[(base + i) % PRESET_COLORS.length],
        id: uid(),
        sortOrder: base + i,
      }));
      return [...prev, ...created];
    });
  }, [write]);

  return {
    presets,
    isLoading: query.isLoading,
    addPreset,
    updatePreset,
    deletePreset,
    deleteAllPresets,
    addStarterSet,
  };
});
