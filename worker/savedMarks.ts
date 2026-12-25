import { recipes } from "virtual:recipe-index";
import type { RecipeMarks } from "../src/lib/recipeMarks";
import { recipeUrl } from "./agentRecipe";
import { sendToDatabase, type SaveConfig } from "./database";

interface MarksRow extends RecipeMarks {
  recipe_id: string;
}

export const markFilters = ["all", "tried", "favorite", "rated", "with_note"] as const;
export type MarkFilter = (typeof markFilters)[number];

type Marks = Pick<RecipeMarks, "tried" | "favorite">;

const recipeNames = new Map(recipes.map(({ id, name }) => [id, name]));

const isShown: Record<MarkFilter, (row: MarksRow) => boolean> = {
  all: ({ tried, favorite, rating, note }) => tried || favorite || rating !== null || note !== "",
  tried: ({ tried }) => tried,
  favorite: ({ favorite }) => favorite,
  rated: ({ rating }) => rating !== null,
  with_note: ({ note }) => note !== "",
};

// Favorites first, then the best rated.
const compare = (a: MarksRow, b: MarksRow) =>
  Number(b.favorite) - Number(a.favorite) ||
  (b.rating ?? 0) - (a.rating ?? 0) ||
  a.recipe_id.localeCompare(b.recipe_id);

// What one person marked, rated, and noted, as a connected agent may use
// it. It can only change the marks; the database refuses the rest.
export class SavedMarks {
  private constructor(
    private readonly rows: MarksRow[],
    private readonly token: string,
    private readonly config: SaveConfig,
  ) {}

  // Throws a LoginError when the agent is not, or no longer, connected.
  static async load(token: string, config: SaveConfig): Promise<SavedMarks> {
    const response = await sendToDatabase(
      { method: "GET", path: "recipe_marks?select=recipe_id,tried,favorite,rating,note" },
      token,
      config,
    );
    // A recipe can leave the catalog. The site doesn't show its marks either.
    const rows = ((await response.json()) as MarksRow[]).filter(({ recipe_id }) =>
      recipeNames.has(recipe_id),
    );
    return new SavedMarks(rows, token, config);
  }

  list(filter: MarkFilter, limit: number) {
    const shown = this.rows.filter(isShown[filter]).sort(compare);
    return {
      total: shown.length,
      cocktails: shown.slice(0, limit).map(({ recipe_id, tried, favorite, rating, note }) => ({
        id: recipe_id,
        name: recipeNames.get(recipe_id),
        url: recipeUrl(recipe_id),
        tried,
        favorite,
        rating,
        note: note || null,
      })),
    };
  }

  // The recipe has to be in the catalog.
  async set(recipeId: string, wanted: Partial<Marks>) {
    const saved = this.rows.find(({ recipe_id }) => recipe_id === recipeId);
    const before: Marks = { tried: saved?.tried ?? false, favorite: saved?.favorite ?? false };
    const changed = (["tried", "favorite"] as const).filter(
      (mark) => wanted[mark] !== undefined && wanted[mark] !== before[mark],
    );
    const changes = Object.fromEntries(changed.map((mark) => [mark, wanted[mark]]));
    if (changed.length > 0) {
      // Sends only what changes, so it never overwrites anything else.
      await sendToDatabase(
        {
          method: "POST",
          path: "recipe_marks?on_conflict=user_id,recipe_id",
          prefer: "resolution=merge-duplicates,return=minimal",
          body: { recipe_id: recipeId, ...changes },
        },
        this.token,
        this.config,
      );
    }
    return {
      id: recipeId,
      name: recipeNames.get(recipeId),
      ...before,
      ...changes,
      changed,
    };
  }
}
