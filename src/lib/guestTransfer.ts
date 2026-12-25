import {
  clearGuestRecord,
  hasGuestData,
  readGuestRecord,
  removeGuestIngredient,
  removeGuestShoppingItem,
  saveGuestMark,
  updateGuestRecord,
} from "./guestStorage";
import { noMarks, type RecipeMark } from "./recipeMarks";
import { SaveError } from "./saveApi";
import type { SavedData } from "./savedData";

const savesAtOnce = 6;

// Runs when a guest signs in. An account that already has something saved wins,
// and the guest's data stays in the browser unused. An empty account gets a
// copy of it, which is then removed from the browser.
export async function moveGuestDataToAccount(account: SavedData, userId: string): Promise<void> {
  const record = readGuestRecord();
  if (!record.active) return;

  if (hasGuestData(record)) {
    // A copy that stopped halfway leaves the account no longer empty.
    if (record.copyingTo !== userId) {
      const [savedIngredients, savedShopping, savedMarks] = await Promise.all([
        account.listIngredients(),
        account.listShoppingItems(),
        account.listMarks(),
      ]);
      if (savedIngredients.length > 0 || savedShopping.length > 0 || savedMarks.size > 0) {
        updateGuestRecord(() => ({ active: false, copyingTo: undefined }));
        return;
      }
      updateGuestRecord(() => ({ copyingTo: userId }));
    }
    await copyGuestData(account);
  }
  clearGuestRecord();
}

// Removes each item from the browser once the account has it, so trying again
// after a failure continues with the rest.
async function copyGuestData(account: SavedData): Promise<void> {
  const { ingredients, shopping, marks } = readGuestRecord();
  const saves = ingredients.map(({ id, name, normalized_name }) => async () => {
    await skipUnknown(account.addIngredient(name, normalized_name));
    removeGuestIngredient(id);
  });
  for (const { id, name, normalized_name } of shopping) {
    saves.push(async () => {
      await skipUnknown(account.addShoppingItems([{ name, normalized_name }]));
      removeGuestShoppingItem(id);
    });
  }
  for (const [recipeId, values] of Object.entries(marks)) {
    for (const mark of Object.keys(noMarks) as RecipeMark[]) {
      const value = values[mark];
      if (!value) continue;
      saves.push(async () => {
        await skipUnknown(account.saveMark(recipeId, mark, value));
        saveGuestMark(recipeId, mark, noMarks[mark]);
      });
    }
  }

  while (saves.length > 0) {
    await Promise.all(saves.splice(0, savesAtOnce).map((save) => save()));
  }
}

// The endpoint refuses items that have since left the catalog. They can't be
// saved to any account, so they must not block the rest.
async function skipUnknown(save: Promise<void>): Promise<void> {
  try {
    await save;
  } catch (cause) {
    if (!(cause instanceof SaveError && cause.status === 400)) throw cause;
  }
}
