import { Alert, type AlertButton } from "react-native";
import { STATUS_META, VisitStatus } from "@/types/location";

const STATUSES: VisitStatus[] = ["prospect", "active", "closed", "cold"];

/**
 * Tapping a status badge offers all statuses in place. Shared by the Leads
 * list cards and the lead detail hero badge.
 */
export function showStatusPicker(
  current: VisitStatus,
  name: string,
  onPick: (s: VisitStatus) => void
) {
  const buttons: AlertButton[] = STATUSES.map((s) => ({
    text: STATUS_META[s].label + (s === current ? " ✓" : ""),
    onPress: () => {
      if (s !== current) onPick(s);
    },
  }));
  buttons.push({ text: "Cancel", style: "cancel" });
  Alert.alert("Status", name, buttons);
}
