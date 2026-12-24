import names from "./always-available.json" with { type: "json" };

// Plain water and ice, which everyone has: they never count as missing, and
// nobody adds them to a bar. Apart from matching.ts so that code which loads
// before the catalogs can use it. scripts/validate-cocktails.cjs reads the list.
const alwaysAvailable: ReadonlySet<string> = new Set(names);

// Expects a normalized name.
export const isAlwaysAvailable = (name: string): boolean => alwaysAvailable.has(name);
