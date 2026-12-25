import { isErrorName, isPlace, isPlaces, isReason, type ErrorDetails } from "./errorDetails";
import { pages } from "./pages";

// What the browser sends to /api/errors, and the only things the Worker accepts there.
export interface ErrorReport extends ErrorDetails {
  page: string;
  browser: string;
  system: string;
  version: string;
}

const recipePage = "/recipes/:id";
const otherPage = "other";
const pageTypes = [...Object.keys(pages), recipePage, otherPage];

// The kind of page only, without which recipe it is or what was searched for.
export function pageType(pathname: string): string {
  if (pathname in pages) return pathname;
  return pathname.startsWith("/recipes/") ? recipePage : otherPage;
}

// Edge, Opera, and Samsung also call themselves Chrome, and Chrome also Safari.
const browsers: [string, RegExp][] = [
  ["Edge", /Edg(?:e|A|iOS)?\/(\d{1,4})/],
  ["Opera", /OPR\/(\d{1,4})/],
  ["Samsung Internet", /SamsungBrowser\/(\d{1,4})/],
  ["Firefox", /(?:Firefox|FxiOS)\/(\d{1,4})/],
  ["Chrome", /(?:Chrome|CriOS)\/(\d{1,4})/],
  ["Safari", /Version\/(\d{1,4}).*Safari/],
];
const systems: [string, RegExp][] = [
  ["Android", /Android/],
  ["iOS", /iPhone|iPad|iPod/],
  ["Windows", /Windows/],
  ["Mac", /Macintosh/],
  ["Linux", /Linux|CrOS/],
];
const unknown = "Other";

export function readBrowser(userAgent: string): Pick<ErrorReport, "browser" | "system"> {
  const [name, pattern] = browsers.find(([, test]) => test.test(userAgent)) ?? [];
  return {
    browser: name && pattern ? `${name} ${pattern.exec(userAgent)![1]}` : unknown,
    system: systems.find(([, test]) => test.test(userAgent))?.[0] ?? unknown,
  };
}

const isBrowser = (value: unknown) =>
  value === unknown ||
  (typeof value === "string" &&
    browsers.some(([name]) => value.startsWith(`${name} `) && /^\d{1,4}$/.test(value.slice(name.length + 1))));

// Anyone can send anything to the address, so every value has to be one that Coupe
// itself could have sent. Returns null when one isn't.
export function readErrorReport(value: unknown): ErrorReport | null {
  if (typeof value !== "object" || value === null) return null;
  const { error, reason, places, page, browser, system, version } = value as Record<string, unknown>;
  const valid =
    isErrorName(error) &&
    (reason === undefined || isReason(reason)) &&
    isPlaces(places) &&
    pageTypes.includes(page as string) &&
    isBrowser(browser) &&
    (system === unknown || systems.some(([name]) => name === system)) &&
    typeof version === "string" &&
    isPlace(`${version}:1:1`);
  if (!valid) return null;
  return { error, reason, places, page, browser, system, version } as ErrorReport;
}
