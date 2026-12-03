import createContextHook from "@nkzw/create-context-hook";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";

const INVOICES_KEY = "salesmanager.invoices.v1";

/** What an invoice contained when it was sent, so later sessions can prefill it. */
export interface InvoiceRecord {
  number: string;
  /** Local YYYY-MM-DD key the invoice was issued on. */
  issueDateKey: string;
  fromName?: string;
  poNumber?: string;
  /** Thank-you note as sent (falls back to the Settings default). */
  message?: string;
  /** Payment instructions as sent (falls back to the Settings default). */
  payInstructions?: string;
  /** Job ids billed on this invoice. */
  jobIds: string[];
  /** Job ids the user removed from the lines before sending. */
  excludedJobIds?: string[];
  createdAt: string;
}

async function loadInvoices(): Promise<InvoiceRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(INVOICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as InvoiceRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.log("[InvoicesProvider] load error", e);
    return [];
  }
}

async function saveInvoices(records: InvoiceRecord[]): Promise<void> {
  await AsyncStorage.setItem(INVOICES_KEY, JSON.stringify(records));
}

export const [InvoicesProvider, useInvoices] = createContextHook(() => {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["invoices"],
    queryFn: loadInvoices,
  });

  const invoices: InvoiceRecord[] = useMemo(() => query.data ?? [], [query.data]);

  const writeMutation = useMutation({
    mutationFn: async (next: InvoiceRecord[]) => {
      await saveInvoices(next);
      return next;
    },
    onSuccess: (next) => {
      invoicesRef.current = next;
      qc.setQueryData(["invoices"], next);
    },
  });

  // Latest committed data, so rapid successive writes never work from a stale array.
  const invoicesRef = useRef<InvoiceRecord[]>([]);
  useEffect(() => {
    invoicesRef.current = invoices;
  }, [invoices]);

  const write = useCallback(
    (updater: (prev: InvoiceRecord[]) => InvoiceRecord[]) => {
      const next = updater(invoicesRef.current);
      invoicesRef.current = next;
      // Awaitable (errors are logged, not thrown) so deletes can be awaited.
      return writeMutation
        .mutateAsync(next)
        .catch((e) => console.log("[InvoicesProvider] write error", e));
    },
    [writeMutation]
  );

  /** Insert or replace by invoice number. */
  const upsertInvoice = useCallback(
    (record: InvoiceRecord) => {
      write((prev) => {
        const i = prev.findIndex((r) => r.number === record.number);
        if (i === -1) return [...prev, record];
        const next = [...prev];
        next[i] = record;
        return next;
      });
    },
    [write]
  );

  const deleteAllInvoices = useCallback(() => {
    write(() => []);
  }, [write]);

  return { invoices, isLoading: query.isLoading, upsertInvoice, deleteAllInvoices };
});
