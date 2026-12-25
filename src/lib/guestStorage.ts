import type { BarIngredient } from "./bar";
import type { RecipeMark, RecipeMarks } from "./recipeMarks";
import type { NewShoppingItem, ShoppingItem } from "./shoppingList";

export interface GuestRecord {
  // Whether the next account to sign in may get this data. Off once an account
  // had its own, so emptying that account later doesn't bring this back.
  active: boolean;
  // The account this data is being copied to, kept so an interrupted copy can finish.
  copyingTo?: string;
  ingredients: BarIngredient[];
  shopping: ShoppingItem[];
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
    shopping: Array.isArray(saved?.shopping) ? saved.shopping : [],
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

export function hasGuestData(
  { ingredients, shopping, marks }: GuestRecord = readGuestRecord(),
): boolean {
  return ingredients.length > 0 || shopping.length > 0 || Object.keys(marks).length > 0;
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
  updateGuestRecord(({ ingredients, shopping }) => ({
    active: true,
    shopping: shopping.filter((item) => item.id !== normalizedName),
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

export function addGuestShoppingItems(items: NewShoppingItem[]): void {
  updateGuestRecord(({ shopping }) => {
    const added = items.map((item) => ({ id: item.normalized_name, ...item }));
    const addedIds = new Set(added.map(({ id }) => id));
    return { active: true, shopping: [...shopping.filter(({ id }) => !addedIds.has(id)), ...added] };
  });
}

export function removeGuestShoppingItem(id: string): void {
  updateGuestRecord(({ shopping }) => ({ shopping: shopping.filter((item) => item.id !== id) }));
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
