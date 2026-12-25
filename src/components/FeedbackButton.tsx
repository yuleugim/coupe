import { feedbackUrl } from "../lib/feedback";

const label = "Send feedback on GitHub";

// In the menu, and in the footer where styles.css hides the floating button.
export function FeedbackLink({ onClick }: { onClick?: () => void }) {
  return (
    <a href={feedbackUrl} target="_blank" rel="noreferrer" title={label} onClick={onClick}>
      Feedback
    </a>
  );
}

// Floats in the lower right corner of a page, except on phones. It goes inside
// <main>, so open menus cover it. Panels cover the page, so they have their own
// in the footer.
export function FeedbackButton({ inPanel = false }: { inPanel?: boolean }) {
  return (
    <a
      className={`button button-secondary ${inPanel ? "icon-button" : "feedback-button"}`}
      href={feedbackUrl}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 5h16v11h-8l-5 4v-4H4zM8 9h8M8 12h5" />
      </svg>
      {!inPanel && <span>Feedback</span>}
    </a>
  );
}
