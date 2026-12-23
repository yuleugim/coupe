import catalogJson from "../data/cocktails.json";

export interface CocktailIngredient {
  name: string;
  normalizedName: string;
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
  searchTerms: string[];
}

export interface RecipeSource {
  id: string;
  name: string;
  url: string;
  recipeUrl: string;
  attribution: string;
  reuseNote: string;
}

export interface Cocktail {
  id: string;
  name: string;
  ingredients: CocktailIngredient[];
  method: string;
  steps: string[];
  glass: string;
  garnish: string;
  tags: string[];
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

export function normalizeIngredientName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

const ingredientOptionsByName = new Map<string, IngredientOption>();

for (const cocktail of cocktails) {
  for (const ingredient of cocktail.ingredients) {
    const value = normalizeIngredientName(ingredient.normalizedName);
    const searchTerms = [
      ingredient.name,
      ingredient.normalizedName,
      ...ingredient.aliases,
      ...(ingredient.substitutes ?? []),
    ]
      .map(normalizeIngredientName)
      .filter(Boolean);
    const existing = ingredientOptionsByName.get(value);

    if (existing) {
      existing.searchTerms = [...new Set([...existing.searchTerms, ...searchTerms])];
    } else {
      ingredientOptionsByName.set(value, {
        value,
        label: ingredient.name,
        searchTerms: [...new Set(searchTerms)],
      });
    }
  }
}

export const ingredientOptions = [...ingredientOptionsByName.values()].sort(
  (a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value),
);

export function filterIngredientOptions(query: string): IngredientOption[] {
  const normalizedQuery = normalizeIngredientName(query);
  if (!normalizedQuery) return ingredientOptions;

  return ingredientOptions.filter((option) =>
    option.searchTerms.some((term) => term.includes(normalizedQuery)),
  );
}

export function getRecipeById(id: string | undefined): Cocktail | undefined {
  if (!id) return undefined;
  return cocktails.find((recipe) => recipe.id === id);
}

export function formatIngredientAmount(ingredient: CocktailIngredient): string {
  if (ingredient.amount === null) return "Amount not specified";
  return `${ingredient.amount} ${ingredient.unit ?? ""}`.trim();
}
