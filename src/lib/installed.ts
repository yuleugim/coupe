const storageKey = "coupe-installed";

// Whether this window was opened from the home screen icon.
export function isInstalledWindow(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    // Older versions of Safari on iPhones and iPads.
    (navigator as { standalone?: boolean }).standalone === true
  );
}

// Whether Coupe was installed from this browser. Only then is anything kept for
// opening it offline, so someone who just visits doesn't store any of that.
export function isInstalled(): boolean {
  if (isInstalledWindow()) return true;
  try {
    return localStorage.getItem(storageKey) === "yes";
  } catch {
    return false;
  }
}

export function rememberInstalled(): void {
  try {
    localStorage.setItem(storageKey, "yes");
  } catch {
    // Storage is blocked. The installed window still knows by itself.
  }
}
