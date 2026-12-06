import { useEffect, useRef } from "react";
import { useJobs } from "@/providers/JobsProvider";
import { useLocations } from "@/providers/LocationsProvider";

/**
 * Finishes canceled accounts: once every job left on a canceled account is
 * paid (or it has none), its jobs are kept as "Unlinked · name" and the
 * account itself is removed. Runs only after both lists have loaded.
 */
export default function CanceledAccountsSweeper() {
  const { allLocations, isLoading: locLoading, deleteLocation } = useLocations();
  const { jobs, isLoading: jobsLoading, unlinkAccountJobs } = useJobs();
  const done = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (locLoading || jobsLoading) return;
    for (const loc of allLocations) {
      if (!loc.canceledAt || done.current.has(loc.id)) continue;
      const own = jobs.filter((j) => j.accountId === loc.id);
      if (own.some((j) => j.stage !== "paid")) continue;
      done.current.add(loc.id);
      if (own.length > 0) {
        unlinkAccountJobs(loc.id, loc.businessName || "Account");
      }
      deleteLocation(loc.id);
    }
  }, [allLocations, jobs, locLoading, jobsLoading, unlinkAccountJobs, deleteLocation]);

  return null;
}
