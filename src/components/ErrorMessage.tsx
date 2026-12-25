import type { ReactNode } from "react";

// The icon says "error" to people who can't tell the red apart.
export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p className="message message-error" role="alert">
      <svg className="message-icon back-bar-only" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3a9 9 0 1 0 .1 0ZM12 7.5v5.5M12 16.5v.01" />
      </svg>
      <span>{children}</span>
    </p>
  );
}
