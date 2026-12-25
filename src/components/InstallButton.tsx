import { useEffect, useRef, useState } from "react";
import { install, useInstallWay } from "../lib/install";

// In the header, only where Coupe can be installed and isn't yet. Browsers on iPhones
// and iPads have no way to start it from a page, so there it explains the steps.
export function InstallButton({ signedIn }: { signedIn: boolean }) {
  const way = useInstallWay();
  const [open, setOpen] = useState(false);
  if (!way) return null;

  return (
    <>
      <button
        className="button install-button"
        type="button"
        title="Install Coupe"
        aria-label="Install Coupe"
        aria-haspopup={way === "share-menu" ? "dialog" : undefined}
        onClick={() => (way === "button" ? void install() : setOpen(true))}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v10M8 10.5l4 4 4-4M5 19.5h14" />
        </svg>
        <span>Install</span>
      </button>
      {open && <InstallSteps signedIn={signedIn} onClose={() => setOpen(false)} />}
    </>
  );
}

function InstallSteps({ signedIn, onClose }: { signedIn: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  // The browser keeps focus inside, closes on Escape, and returns focus to the button.
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="install-steps"
      aria-labelledby="install-title"
      onClose={onClose}
      onClick={(event) => {
        // The content covers the dialog, so only the area around it counts.
        if (event.target === dialog.current) close();
      }}
    >
      <div className="install-steps-content">
        <h2 id="install-title">Install Coupe</h2>
        <p>Adds an icon to your home screen that also opens without a connection.</p>
        <ol>
          <li>
            Tap <strong>Share</strong>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 15V3.5M8 7l4-3.5L16 7M8 10.5H5.5v10h13v-10H16" />
            </svg>
            in your browser. In Safari, it can be behind the <strong>•••</strong> button.
          </li>
          <li>Choose <strong>Add to Home Screen</strong>. You may need to scroll down.</li>
          <li>Tap <strong>Add</strong>.</li>
        </ol>
        <p className="install-note">
          The installed app starts with an empty bar until you sign in there.
          {!signedIn && " To bring the bar you have now, sign in here first."}
        </p>
        <button className="button" type="button" onClick={close}>Got it</button>
      </div>
    </dialog>
  );
}
