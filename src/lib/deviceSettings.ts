// Settings that are kept in this browser, not in the account.

export function readSetting<Choice extends string>(
  key: string,
  choices: readonly Choice[],
  fallback: Choice,
): Choice {
  try {
    const saved = localStorage.getItem(key);
    return choices.find((choice) => choice === saved) ?? fallback;
  } catch {
    // Storage is blocked.
    return fallback;
  }
}

export function saveSetting(key: string, choice: string): void {
  try {
    localStorage.setItem(key, choice);
  } catch {
    throw new Error("Your browser did not allow Coupe to save this. It lasts until you close the page.");
  }
}
