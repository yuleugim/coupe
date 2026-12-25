import type { SupabaseClient } from "@supabase/supabase-js";
import type { BarIngredient } from "./bar";
import { setCopyShown } from "./connection";
import { isInstalled } from "./installed";
import { noMarks, type RecipeMarks } from "./recipeMarks";
import { accountData, type SavedData } from "./savedData";
import type { ShoppingItem } from "./shoppingList";

// What the installed app last loaded from an account, so it can be read without a
// connection. Changes always go to the account; nothing is ever changed only here.
interface CopiedLists {
  ingredients: BarIngredient[];
  shopping: ShoppingItem[];
  marks: Record<string, RecipeMarks>;
}

type OfflineCopy = { userId: string } & Partial<CopiedLists>;

const storageKey = "coupe-offline-copy";
// How long to wait for the account before showing the copy.
const slowAfter = 8_000;

// Who is signed in now. A list that arrives after logging out must not be kept.
let owner: string | null = null;

function readCopy(): OfflineCopy | null {
  try {
    const copy = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    return typeof copy?.userId === "string" ? copy : null;
  } catch {
    return null;
  }
}

function updateCopy(userId: string, change: (copy: OfflineCopy) => Partial<CopiedLists>): void {
  if (owner !== userId || !isInstalled()) return;
  const saved = readCopy();
  const copy = saved?.userId === userId ? saved : { userId };
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ...copy, ...change(copy) }));
  } catch {
    // Storage is full or blocked. An outdated copy would be worse than none.
    removeCopy();
  }
}

function removeCopy(): void {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Storage is blocked, so there is no copy.
  }
}

// The account whose copy is on this device, if there is one.
export function copiedUserId(): string | null {
  return isInstalled() ? (readCopy()?.userId ?? null) : null;
}

// Removes the copy unless it belongs to the one who is signed in.
export function setCopyOwner(userId: string | null): void {
  owner = userId;
  if (readCopy()?.userId !== userId) removeCopy();
  if (userId === null) setCopyShown(false);
}

function inTime<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The connection is too slow.")), slowAfter);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

// An account's data, falling back on the copy when the account can't be reached.
export function accountDataWithCopy(client: SupabaseClient, userId: string): SavedData {
  const account = accountData(client);

  async function load<List extends keyof CopiedLists>(
    list: List,
    fromAccount: () => Promise<CopiedLists[List]>,
  ): Promise<CopiedLists[List]> {
    if (!isInstalled()) return fromAccount();

    async function loadAndKeep(): Promise<CopiedLists[List]> {
      // Without a session the database would answer as if nothing were saved.
      const { data } = await client.auth.getSession();
      if (data.session?.user.id !== userId) throw new Error("Could not reach your account.");
      const loaded = await fromAccount();
      updateCopy(userId, () => ({ [list]: loaded }));
      return loaded;
    }

    const saved = readCopy();
    const copied = (saved?.userId === userId ? saved[list] : undefined) as
      | CopiedLists[List]
      | undefined;
    if (copied === undefined) return loadAndKeep();
    try {
      if (!navigator.onLine) throw new Error("There is no connection.");
      const loaded = await inTime(loadAndKeep());
      setCopyShown(false);
      return loaded;
    } catch {
      // Someone who logged out meanwhile must not see it anymore.
      if (owner !== userId) throw new Error("You are signed out.");
      setCopyShown(true);
      return copied;
    }
  }

  return {
    ...account,
    listIngredients: () => load("ingredients", account.listIngredients),
    listShoppingItems: () => load("shopping", account.listShoppingItems),
    listMarks: async () =>
      new Map(
        Object.entries(
          await load("marks", async () => Object.fromEntries(await account.listMarks())),
        ),
      ),
    saveMark: async (recipeId, mark, value) => {
      await account.saveMark(recipeId, mark, value);
      // The other lists are loaded again after each change, but the marks aren't.
      updateCopy(userId, ({ marks }) =>
        marks ? { marks: { ...marks, [recipeId]: { ...noMarks, ...marks[recipeId], [mark]: value } } } : {},
      );
    },
  };
}
