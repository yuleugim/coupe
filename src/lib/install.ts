import { useSyncExternalStore } from "react";
import { isInstalledWindow, rememberInstalled } from "./installed";

// Chrome, Edge, and other browsers based on Chromium offer to install through this event.
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

let installPrompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();

function setInstallPrompt(next: InstallPrompt | null): void {
  installPrompt = next;
  listeners.forEach((listener) => listener());
}

// Downloads the app for opening it offline; see src/serviceWorker.js. `npm run dev` has none.
async function keepOffline(): Promise<void> {
  rememberInstalled();
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js");
  } catch {
    // Coupe still works with a connection, and tries again when it opens next.
  }
}

export function startInstall(): void {
  if (isInstalledWindow()) void keepOffline();
  window.addEventListener("beforeinstallprompt", (event) => {
    // Offered in the settings instead of over the page.
    event.preventDefault();
    setInstallPrompt(event as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => {
    setInstallPrompt(null);
    void keepOffline();
  });
}

export type InstallWay = "button" | "share-menu" | null;

// iPhones and iPads can only install from Safari's share menu. iPads say they are Macs.
function isAppleTouchDevice(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

function currentWay(): InstallWay {
  if (isInstalledWindow()) return null;
  if (installPrompt) return "button";
  return isAppleTouchDevice() ? "share-menu" : null;
}

export function useInstallWay(): InstallWay {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    currentWay,
    () => null,
  );
}

export async function install(): Promise<void> {
  const prompt = installPrompt;
  // The browser lets each one be used only once.
  setInstallPrompt(null);
  await prompt?.prompt();
}
