import { useEffect, useState } from "react";

// Keeps the screen on while the component is shown. Returns false when the
// browser can't or won't, for example because the phone is saving battery.
export function useScreenAwake(): boolean {
  const [awake, setAwake] = useState(true);

  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let left = false;

    async function keepAwake() {
      // The browser lets go whenever the page is hidden, so this runs again
      // each time the page is back.
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const newLock = await navigator.wakeLock.request("screen");
        if (left) return void newLock.release();
        lock = newLock;
        // The phone can also let go by itself, such as when its battery is low.
        lock.addEventListener("release", () => {
          if (!left && document.visibilityState === "visible") setAwake(false);
        });
        setAwake(true);
      } catch {
        // Also when the browser has no `wakeLock` at all.
        if (!left && document.visibilityState === "visible") setAwake(false);
      }
    }

    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      left = true;
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
    };
  }, []);

  return awake;
}
