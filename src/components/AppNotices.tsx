import { useEffect, useState } from "react";
import { isInstalledWindow } from "../lib/installed";
import { hasNewVersion } from "../lib/updates";
import { useReadOnly } from "./useReadOnly";

const reload = () => window.location.reload();

// Phones keep an installed app open for days, and it has no reload button.
function useNewVersion(): boolean {
  const [found, setFound] = useState(false);
  useEffect(() => {
    if (!isInstalledWindow() || found) return;
    let active = true;
    const check = async () => {
      if (document.visibilityState !== "visible" || !(await hasNewVersion()) || !active) return;
      setFound(true);
      // Also updates what is kept for opening it offline.
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update().catch(() => {});
    };
    void check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [found]);
  return found;
}

export function AppNotices() {
  const readOnly = useReadOnly();
  const newVersion = useNewVersion();

  if (readOnly) {
    return (
      <div className="message message-warning app-notice" role="status">
        <p>
          You're offline. You can still look at your bar and recipes, but changing anything needs a
          connection.
        </p>
        <button className="button button-small button-secondary" type="button" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }
  if (newVersion) {
    return (
      <div className="message app-notice" role="status">
        <p>There is a new version of Coupe.</p>
        <button className="button button-small button-secondary" type="button" onClick={reload}>
          Update
        </button>
      </div>
    );
  }
  return null;
}
