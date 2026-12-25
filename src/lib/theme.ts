import { readSetting, saveSetting } from "./deviceSettings";

// The look of the site. "system" follows the light or dark setting of the device.
export const themeChoices = ["system", "light", "dark", "cyberpunk"] as const;

export type ThemeChoice = (typeof themeChoices)[number];
export type Theme = Exclude<ThemeChoice, "system">;

// index.html reads the same key before the page first draws, so change both.
export const themeStorageKey = "coupe-theme";

const deviceIsDark = "(prefers-color-scheme: dark)";

let current: ThemeChoice = "system";

function applyTheme(choice: ThemeChoice): void {
  current = choice;
  const theme: Theme =
    choice === "system" ? (window.matchMedia(deviceIsDark).matches ? "dark" : "light") : choice;
  document.documentElement.dataset.theme = theme;

  // Colors the browser's own bar on phones to match the page.
  const background = getComputedStyle(document.documentElement).getPropertyValue("--browser-bar").trim();
  if (background) {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", background);
  }
}

export function currentThemeChoice(): ThemeChoice {
  return current;
}

// Shows the theme even when it can't be saved, so the choice works until the page closes.
export function chooseTheme(choice: ThemeChoice): void {
  applyTheme(choice);
  saveSetting(themeStorageKey, choice);
}

// Applies the saved theme and keeps it up to date when the device's setting changes.
export function startTheme(): () => void {
  applyTheme(readSetting(themeStorageKey, themeChoices, "system"));
  const device = window.matchMedia(deviceIsDark);
  const update = () => applyTheme(current);
  device.addEventListener("change", update);
  return () => device.removeEventListener("change", update);
}
