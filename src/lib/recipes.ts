import catalogJson from "../data/cocktails.json";
import { isAlwaysAvailable } from "./alwaysAvailable";
import { ingredientCatalog, normalizeIngredientName } from "./ingredients";
import { getDrinkId, groupVersions } from "./versions";

export { ingredientCatalog, normalizeIngredientName };
export { tastingNoteNames } from "./tastingNotes";
export type { CanonicalIngredient, IngredientCatalog } from "./ingredients";

// How the data says that a source doesn't give a value.
export const unspecified = "Not specified";

export interface CocktailIngredient {
  name: string;
  normalizedName: string;
  // The version this recipe specifies, such as Cointreau for triple sec.
  variant?: string;
  // What the source calls it, when that is only another name for the same
  // product. Kept for reference, and not shown.
  sourceName?: string;
  aliases: string[];
  amount: number | null;
  unit: string | null;
  required: boolean;
  optional: boolean;
  garnish: boolean;
  note: string | null;
  substitutes?: string[];
}

export interface IngredientOption {
  value: string;
  label: string;
  names: string[];
  searchTerms: string[];
}

export interface RecipeSource {
  id: string;
  name: string;
  url: string;
  attribution: string;
  reuseNote: string;
  // The day Coupe last changed what it copied, such as 2026-12-26.
  changedByCoupe?: string;
}

export interface RecipeAttribution {
  role: string;
  name: string;
  location: string | null;
  url: string | null;
}

export interface RecipeReference {
  type: string;
  title: string;
  detail: string | null;
  url: string | null;
}

export interface TastingNote {
  name: string;
  // Worked out from the ingredients, because the source doesn't give it.
  estimated: boolean;
}

// Ice in the finished drink.
export type Ice = "cubes" | "large" | "crushed" | "blended";

export interface Cocktail {
  id: string;
  name: string;
  // What tells it apart from others with the same name, mostly the book or site it is from.
  version?: string;
  // The first recipe of the drink, when this is another version of it.
  versionOf?: string;
  // The same recipe as this one. Only links and saved marks still lead here.
  sameAs?: string;
  // Only Bar Assistant recipes have one.
  description?: string;
  ingredients: CocktailIngredient[];
  method: string;
  // Empty when only the recipe's video shows how to make it.
  steps: string[];
  glass: string;
  // Ice and serving style. Only Indexotica recipes have it.
  servedOn?: string;
  // For the drawing. Missing when there is none, and when the recipe doesn't say.
  ice?: Ice;
  // How many drinks the amounts make, when it is more than one.
  servings?: number;
  garnish: string;
  // Not shown. Search pages use "IBA Cocktail" and "Classic".
  tags: string[];
  // The source's own notes come first.
  tastingNotes: TastingNote[];
  // Who made the drink.
  attributions: RecipeAttribution[];
  // Where the recipe was published.
  references: RecipeReference[];
  source: RecipeSource;
}

export interface CatalogSource {
  id: string;
  name: string;
  url: string;
  license: string;
  licenseUrl: string;
  copyright: string;
  attribution: string;
  reuseNote: string;
  licenseNoticeFile: string;
}

export interface CocktailCatalog {
  version: number;
  recipes: Cocktail[];
  sources: CatalogSource[];
}

export const cocktailCatalog = catalogJson as CocktailCatalog;
export const cocktails = cocktailCatalog.recipes;

const versionsByDrink = groupVersions(cocktails);
// Every version counts as one drink.
export const drinkCount = versionsByDrink.size;

// The drink's first recipe comes first.
export function getOtherVersions(recipe: Cocktail): Cocktail[] {
  return versionsByDrink
    .get(getDrinkId(recipe))!
    .filter(({ id }) => id !== recipe.id && id !== recipe.sameAs);
}

export const ingredientOptions: IngredientOption[] = ingredientCatalog.ingredients
  .filter(({ normalizedName }) => !isAlwaysAvailable(normalizedName))
  .map(({ name, normalizedName, aliases, substituteSearchTerms }) => {
    const names = [normalizedName, ...aliases];
    return {
      value: normalizedName,
      label: name,
      names,
      searchTerms: [...names, ...substituteSearchTerms],
    };
  })
  .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));

// Lower ranks come first. Matches that come only from a substitute rank last,
// so "gin" does not put Tequila Blanco next to Gin.
function searchRank(option: IngredientOption, query: string): number {
  if (option.value === query) return 0;
  if (option.names.includes(query)) return 1;
  if (option.value.startsWith(query)) return 2;
  if (option.names.some((name) => ` ${name}`.includes(` ${query}`))) return 3;
  if (option.names.some((name) => name.includes(query))) return 4;
  return 5;
}

export function filterIngredientOptions(query: string): IngredientOption[] {
  const normalizedQuery = normalizeIngredientName(query);
  if (!normalizedQuery) return ingredientOptions;

  // The sort is stable, so options with the same rank stay alphabetical.
  return ingredientOptions
    .filter((option) => option.searchTerms.some((term) => term.includes(normalizedQuery)))
    .sort((a, b) => searchRank(a, normalizedQuery) - searchRank(b, normalizedQuery));
}

export function getRecipeById(id: string | undefined): Cocktail | undefined {
  if (!id) return undefined;
  return cocktails.find((recipe) => recipe.id === id);
}
