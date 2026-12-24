import { useSyncExternalStore } from "react";
import { currentMeasures, onMeasuresChange, type Measures } from "../lib/measures";

// The recipe files are made without a browser, so they show amounts as written.
export function useMeasures(): Measures {
  return useSyncExternalStore(onMeasuresChange, currentMeasures, () => "original");
}
