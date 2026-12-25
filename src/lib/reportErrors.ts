import { describeError } from "./errorDetails";
import { pageType, readBrowser, type ErrorReport } from "./errorReport";

const countKey = "coupe-error-reports";
// For each tab. One error can happen again and again.
const maxReports = 5;
// Lost connections, and requests that stopped because the page was left. Nothing in
// Coupe can fix those.
const connectionProblem =
  /failed to fetch|load failed|networkerror|network connection|dynamically imported module|importing a module script/i;

function mayReport(key: string): boolean {
  try {
    const sent: string[] = JSON.parse(sessionStorage.getItem(countKey) ?? "[]");
    if (sent.length >= maxReports || sent.includes(key)) return false;
    sessionStorage.setItem(countKey, JSON.stringify([...sent, key]));
    return true;
  } catch {
    // Without a way to count, an error that repeats could be sent without end.
    return false;
  }
}

function report(cause: unknown): void {
  try {
    if (!navigator.onLine || !(cause instanceof Error) || cause.name === "AbortError") return;
    if (connectionProblem.test(cause.message)) return;

    // Errors of browser extensions and other scripts have no place in Coupe's files.
    const details = describeError(cause, `${window.location.origin}/assets/`);
    const version = document
      .querySelector('script[src^="/assets/"]')
      ?.getAttribute("src")
      ?.replace("/assets/", "");
    if (details.places.length === 0 || !version || !mayReport(details.places[0])) return;

    const body: ErrorReport = {
      ...details,
      page: pageType(window.location.pathname),
      ...readBrowser(navigator.userAgent),
      version,
    };
    // keepalive lets it finish when the page is being closed.
    fetch("/api/errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "omit",
      keepalive: true,
      body: JSON.stringify(body),
    }).catch(() => {});
  } catch {
    // Reporting an error must never cause another one.
  }
}

// Sends errors that nothing in Coupe handled to its own logs; see worker/errorReports.ts.
// React passes on what goes wrong while drawing a page.
export function reportErrors(): () => void {
  const onError = (event: ErrorEvent) => report(event.error);
  const onRejection = (event: PromiseRejectionEvent) => report(event.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
