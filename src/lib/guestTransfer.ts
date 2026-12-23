import {
  clearGuestRecord,
  readGuestRecord,
  removeGuestIngredient,
  saveGuestMark,
  updateGuestRecord,
} from "./guestStorage";
import { SaveError } from "./saveApi";
import type { SavedData } from "./savedData";

const savesAtOnce = 6;

// Runs when a guest signs in. An account that already has something saved wins,
// and the guest's data stays in the browser unused. An empty account gets a
// copy of it, which is then removed from the browser.
export async function moveGuestDataToAccount(account: SavedData, userId: string): Promise<void> {
  const { active, ingredients, marks } = readGuestRecord();
  if (!active) return;

  if (ingredients.length > 0 || Object.keys(marks).length > 0) {
    // A copy that stopped halfway leaves the account no longer empty.
    if (readGuestRecord().copyingTo !== userId) {
      const [savedIngredients, savedMarks] = await Promise.all([
        account.listIngredients(),
        account.listMarks(),
      ]);
      if (savedIngredients.length > 0 || savedMarks.size > 0) {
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
  const { ingredients, marks } = readGuestRecord();
  const saves = ingredients.map(({ id, name, normalized_name }) => async () => {
    await skipUnknown(account.addIngredient(name, normalized_name));
    removeGuestIngredient(id);
  });
  for (const [recipeId, values] of Object.entries(marks)) {
    for (const mark of ["tried", "favorite"] as const) {
      if (!values[mark]) continue;
      saves.push(async () => {
        await skipUnknown(account.saveMark(recipeId, mark, true));
        saveGuestMark(recipeId, mark, false);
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
