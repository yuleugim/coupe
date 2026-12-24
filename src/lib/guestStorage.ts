import type { BarIngredient } from "./bar";
import type { RecipeMark, RecipeMarks } from "./recipeMarks";

export interface GuestRecord {
  // Whether the next account to sign in may get this data. Off once an account
  // had its own, so emptying that account later doesn't bring this back.
  active: boolean;
  // The account this data is being copied to, kept so an interrupted copy can finish.
  copyingTo?: string;
  ingredients: BarIngredient[];
  // Holds only what was set, so data saved before ratings and notes still fits.
  marks: Record<string, Partial<RecipeMarks>>;
}

const storageKey = "coupe-guest";

export function readGuestRecord(): GuestRecord {
  let saved: Partial<GuestRecord> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
  } catch {
    // Storage is blocked or its content is damaged, so start empty.
  }
  return {
    active: saved?.active === true,
    copyingTo: saved?.copyingTo,
    ingredients: Array.isArray(saved?.ingredients) ? saved.ingredients : [],
    marks: saved?.marks ?? {},
  };
}

// Reads the record again before each change, so tabs don't undo each other's.
export function updateGuestRecord(change: (record: GuestRecord) => Partial<GuestRecord>): void {
  const record = readGuestRecord();
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ...record, ...change(record) }));
  } catch {
    throw new Error("Your browser did not allow Coupe to save. Check its storage settings.");
  }
}

export function hasGuestData({ ingredients, marks }: GuestRecord = readGuestRecord()): boolean {
  return ingredients.length > 0 || Object.keys(marks).length > 0;
}

// Runs when someone uses Coupe signed out, since they can see this data again.
export function offerGuestDataToNextAccount(): void {
  const record = readGuestRecord();
  if (record.active || !hasGuestData(record)) return;
  try {
    updateGuestRecord(() => ({ active: true }));
  } catch {
    // Storage is blocked. Saving something shows the error.
  }
}

export function clearGuestRecord(): void {
  localStorage.removeItem(storageKey);
}

export function addGuestIngredient(name: string, normalizedName: string): void {
  updateGuestRecord(({ ingredients }) => ({
    active: true,
    ingredients: [
      ...ingredients.filter((ingredient) => ingredient.id !== normalizedName),
      { id: normalizedName, name, normalized_name: normalizedName },
    ],
  }));
}

export function removeGuestIngredient(id: string): void {
  updateGuestRecord(({ ingredients }) => ({
    ingredients: ingredients.filter((ingredient) => ingredient.id !== id),
  }));
}

export function saveGuestMark<Mark extends RecipeMark>(
  recipeId: string,
  mark: Mark,
  value: RecipeMarks[Mark],
): void {
  updateGuestRecord(({ marks }) => {
    const { [recipeId]: current, ...others } = marks;
    const next = { ...current, [mark]: value };
    return {
      active: true,
      marks: Object.values(next).some(Boolean) ? { ...others, [recipeId]: next } : others,
    };
  });
}
