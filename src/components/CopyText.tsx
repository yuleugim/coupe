import { useState } from "react";

// Shows text to copy, with a button that copies it. The text can always be
// selected by hand, in case the browser doesn't allow copying.
export function CopyText({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div className="copy-text">
      <code>{text}</code>
      <button className="button button-secondary" type="button" aria-label={label} onClick={copy}>
        Copy
      </button>
      <p role="status">
        {status === "copied" && "Copied."}
        {status === "failed" && "Couldn't copy. Select the text and copy it yourself."}
      </p>
    </div>
  );
}
