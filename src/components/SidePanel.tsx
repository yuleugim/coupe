import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FeedbackButton } from "./FeedbackButton";

interface SidePanelProps {
  title: string;
  // Beside the title, or below it when there is no room.
  titleNotes?: ReactNode;
  closeLabel: string;
  // How many steps in the browser's history the panel takes up now.
  steps?: number;
  // Goes back to what the panel showed before.
  back?: { label: string };
  footer?: ReactNode;
  children: ReactNode;
}

// How far each place in the history was scrolled, so going back within a panel,
// or to it from a full recipe, finds the same spot.
const scrollTops = new Map<string, number>();

// A panel over the page, which stays as it was. What it shows is kept in the
// browser's history; see lib/recipePanel.ts.
export function SidePanel({
  title,
  titleNotes,
  closeLabel,
  steps = 1,
  back,
  footer,
  children,
}: SidePanelProps) {
  const navigate = useNavigate();
  const { key } = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const currentSteps = useRef(steps);
  currentSteps.current = steps;

  // The browser keeps focus inside, closes on Escape, and returns focus to what
  // opened it. Closing steps back in the history, which then removes the panel.
  useLayoutEffect(() => {
    const element = dialog.current!;
    const goBack = () => navigate(-currentSteps.current);
    element.showModal();
    element.addEventListener("close", goBack);
    return () => {
      element.removeEventListener("close", goBack);
      element.close();
    };
    // `navigate` changes with the address, which must not reopen the panel.
  }, []);

  useLayoutEffect(() => {
    dialog.current!.scrollTop = scrollTops.get(key) ?? 0;
  }, [key]);

  // The panel's content covers the dialog, so only the area around it counts.
  // Pressing must start there too, so selecting text past the edge is safe.
  const isOutside = (event: MouseEvent) => event.target === dialog.current;

  return (
    <dialog
      ref={dialog}
      className="recipe-panel"
      aria-labelledby="panel-title"
      onScroll={() => scrollTops.set(key, dialog.current!.scrollTop)}
      onMouseDown={(event) => {
        pressedOutside.current = isOutside(event);
      }}
      onClick={(event) => {
        if (pressedOutside.current && isOutside(event)) dialog.current?.close();
      }}
    >
      <div className="recipe-panel-content">
        <header className="recipe-panel-header">
          {back && (
            <button
              className="button button-secondary icon-button"
              type="button"
              aria-label={back.label}
              title="Back"
              // The card that had focus is gone, so this keeps it in the panel.
              autoFocus
              onClick={() => navigate(-1)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          )}
          <div className="recipe-title">
            <h2 id="panel-title">{title}</h2>
            {titleNotes}
          </div>
          <button
            className="button button-secondary icon-button"
            type="button"
            aria-label={closeLabel}
            title="Close"
            onClick={() => dialog.current?.close()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div className="recipe-panel-body">{children}</div>
        <footer className="recipe-panel-footer">
          {footer}
          <FeedbackButton inPanel />
        </footer>
      </div>
    </dialog>
  );
}
