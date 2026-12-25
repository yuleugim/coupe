import { useSyncExternalStore } from "react";

// Whether the account can be reached, for the installed app. It is out of reach
// when the device is offline, or when loading had to fall back on the offline copy.
let copyShown = false;
let reloads = 0;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export function setCopyShown(shown: boolean): void {
  if (copyShown === shown) return;
  copyShown = shown;
  notify();
}

// Loads the account again, but only if what is on screen is the offline copy.
export function replaceShownCopy(): void {
  if (!copyShown || !navigator.onLine) return;
  reloads += 1;
  notify();
}

export function watchConnection(): () => void {
  const whenVisible = () => {
    if (document.visibilityState === "visible") replaceShownCopy();
  };
  window.addEventListener("online", replaceShownCopy);
  document.addEventListener("visibilitychange", whenVisible);
  return () => {
    window.removeEventListener("online", replaceShownCopy);
    document.removeEventListener("visibilitychange", whenVisible);
  };
}

export function useAccountOutOfReach(): boolean {
  return useSyncExternalStore(subscribe, () => copyShown || !navigator.onLine, () => false);
}

// Goes up each time the pages should load the account again.
export function useAccountReloads(): number {
  return useSyncExternalStore(subscribe, () => reloads, () => 0);
}
