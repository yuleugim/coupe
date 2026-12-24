const storageKey = "coupe-scroll";

// Kept for this tab only, so reloading a page doesn't lose its place.
export function readScrollPositions(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) ?? "null") ?? {};
  } catch {
    return {};
  }
}

export function saveScrollPositions(positions: Record<string, number>): void {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(positions));
  } catch {
    // Storage is blocked. Pages then start at the top after a reload.
  }
}

// Whether the browser loaded this page again, rather than opening it anew.
export function pageWasReopened(): boolean {
  const [entry] = performance.getEntriesByType?.("navigation") ?? [];
  const type = (entry as PerformanceNavigationTiming | undefined)?.type;
  return type === "reload" || type === "back_forward";
}
