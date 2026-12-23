import type { BarIngredient } from "./bar";
import { noMarks, type RecipeMark, type RecipeMarks } from "./recipeMarks";

export interface GuestRecord {
  // Whether someone is using Coupe without an account in this browser.
  active: boolean;
  // The account this data is being copied to, kept so an interrupted copy can finish.
  copyingTo?: string;
  ingredients: BarIngredient[];
  marks: Record<string, RecipeMarks>;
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

export function clearGuestRecord(): void {
  localStorage.removeItem(storageKey);
}

export function addGuestIngredient(name: string, normalizedName: string): void {
  updateGuestRecord(({ ingredients }) => ({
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

export function saveGuestMark(recipeId: string, mark: RecipeMark, value: boolean): void {
  updateGuestRecord(({ marks }) => {
    const { [recipeId]: current, ...others } = marks;
    const next = { ...(current ?? noMarks), [mark]: value };
    return { marks: next.tried || next.favorite ? { ...others, [recipeId]: next } : others };
  });
}
