import {
  isPouredCup,
  isSolid,
  mlPerCup,
  mlPerOunce,
  mlPerTeaspoon,
  nearest,
  rangeInNote,
  roundMl,
  roundOunces,
  showMeasures,
  unitFor,
  withFraction,
  type Measures,
} from "./measures";
import type { Cocktail, CocktailIngredient } from "./recipes";

export const maxServings = 99;

const teaspoonsPerOunce = mlPerOunce / mlPerTeaspoon;
const teaspoonsPerCup = mlPerCup / mlPerTeaspoon;
const teaspoonsPerTablespoon = 3;

const isWithin = (share: number, rounded: number, exact: number) =>
  Math.abs(rounded / exact - 1) <= share;

// Some sources don't say that their recipe fills a pitcher. "1 serving" would
// be wrong for those, so they count batches.
const largestDrinkMl = 600;
const mlPerUnit: Record<string, number> = { oz: mlPerOunce, ml: 1, cup: mlPerCup };
const mlPerWineBottle = 750;

function pouredMl({ amount, unit, normalizedName }: CocktailIngredient): number {
  if (unit === "bottle") return normalizedName.includes("wine") ? mlPerWineBottle : 0;
  return (amount ?? 0) * (mlPerUnit[unit ?? ""] ?? 0);
}

export interface RecipeSize {
  // What the source's amounts make.
  servings: number;
  counts: "serving" | "batch";
}

export function recipeSize({ servings, ingredients }: Cocktail): RecipeSize {
  if (servings) return { servings, counts: "serving" };
  const total = ingredients.reduce((sum, ingredient) => sum + pouredMl(ingredient), 0);
  return { servings: 1, counts: total > largestDrinkMl ? "batch" : "serving" };
}

export function countServings(count: number, counts: RecipeSize["counts"]): string {
  if (count === 1) return `1 ${counts}`;
  return `${count} ${counts === "batch" ? "batches" : "servings"}`;
}

interface Scaled {
  amount: number;
  // The other end, when a whole number of pieces isn't close enough.
  to?: number;
  // Too little to measure, so the amount is the smallest that can be.
  lessThan?: boolean;
  unit: string;
}

function spoons(teaspoons: number): Scaled {
  if (teaspoons >= teaspoonsPerTablespoon) {
    const exact = teaspoons / teaspoonsPerTablespoon;
    const tablespoons = nearest(exact, 1 / 2);
    return isWithin(0.05, tablespoons, exact)
      ? { amount: tablespoons, unit: "tbsp" }
      : { amount: nearest(teaspoons, 1 / 2), unit: "tsp" };
  }
  const quarter = nearest(teaspoons, 1 / 4);
  return {
    // Eighths are the smallest spoons, so they only help with small amounts.
    amount: teaspoons >= 1 / 2 || isWithin(0.1, quarter, teaspoons) ? quarter : nearest(teaspoons, 1 / 8),
    lessThan: teaspoons < 0.09,
    unit: "tsp",
  };
}

function ounces(exact: number): Scaled {
  if (exact >= 8) return { amount: nearest(exact, 1 / 2), unit: "oz" };
  const rounded = roundOunces(exact);
  // A small amount is easier to get right with a spoon than with a jigger.
  return exact <= 1 / 6 || (exact < 1 / 2 && !isWithin(0.08, rounded, exact))
    ? spoons(exact * teaspoonsPerOunce)
    : { amount: rounded, unit: "oz" };
}

function millilitres(exact: number): Scaled {
  return exact < 2.25
    ? { amount: nearest(exact, 1 / 2), lessThan: exact < 0.35, unit: "ml" }
    : { amount: roundMl(exact), unit: "ml" };
}

function grams(exact: number, unit: string): Scaled {
  const step = exact >= 100 ? 5 : exact >= 10 ? 1 : 0.1;
  return { amount: nearest(exact, step), unit };
}

function cups(exact: number): Scaled {
  if (exact >= 4) return { amount: nearest(exact, 1 / 2), unit: "cup" };
  // Cups come in quarters and thirds. Between those, tablespoons are closer.
  const [closest] = [nearest(exact, 1 / 4), nearest(exact, 1 / 3)].sort(
    (a, b) => Math.abs(a - exact) - Math.abs(b - exact),
  );
  return exact >= 1 || isWithin(0.08, closest, exact)
    ? { amount: closest, unit: "cup" }
    : spoons(exact * teaspoonsPerCup);
}

// Things that only come whole, such as leaves and eggs.
function pieces(exact: number, unit: string): Scaled {
  if (exact < 0.75) return { amount: 1, lessThan: true, unit };
  const rounded = Math.round(exact);
  return exact < 1 || isWithin(0.15, rounded, exact)
    ? { amount: rounded, unit }
    : { amount: Math.floor(exact), to: Math.ceil(exact), unit };
}

function scale(ingredient: CocktailIngredient, exact: number, measures: Measures): Scaled {
  const { amount, normalizedName } = ingredient;
  const unit = ingredient.unit ?? "";
  // From eight tablespoons on, a cup is easier.
  const spoonsOrMore = (teaspoons: number) => {
    if (teaspoons < teaspoonsPerCup / 2) return spoons(teaspoons);
    return measures === "metric" && isPouredCup(normalizedName)
      ? millilitres(teaspoons * mlPerTeaspoon)
      : cups(teaspoons / teaspoonsPerCup);
  };

  switch (unit) {
    case "oz":
      if (measures !== "metric") return ounces(exact);
      return isSolid(normalizedName) ? grams(exact * mlPerOunce, "g") : millilitres(exact * mlPerOunce);
    case "ml":
      return measures === "imperial" ? ounces(exact / mlPerOunce) : millilitres(exact);
    case "cup":
      return measures === "metric" && isPouredCup(normalizedName)
        ? millilitres(exact * mlPerCup)
        : cups(exact);
    case "g":
    case "gram":
      return grams(exact, unit);
    case "tsp":
    case "teaspoon":
      return spoonsOrMore(exact);
    case "tbsp":
    case "tablespoon":
    case "tablespoons":
      return spoonsOrMore(exact * teaspoonsPerTablespoon);
    case "barspoon":
      return {
        amount: nearest(exact, exact < 1 ? 1 / 4 : exact < 4 ? 1 / 2 : 1),
        lessThan: exact < 0.18,
        unit,
      };
    case "dash":
    case "dashes":
      return { amount: nearest(exact, exact < 3 ? 1 / 2 : 1), lessThan: exact < 0.35, unit };
    case "part":
      return { amount: roundOunces(exact), unit };
  }
  // The source itself divides it, such as a quarter of a banana.
  if (!Number.isInteger(amount)) {
    const quarter = nearest(exact, 1 / 4);
    return exact < 0.2
      ? { amount: quarter, lessThan: true, unit }
      : { amount: roundOunces(exact), unit };
  }
  return pieces(exact, unit);
}

// Goes in or on each glass, however many there are.
const perGlass = new Set(["topup", "top", "float", "splash", "rinse", "spray"]);

// Notes such as "or 2 teaspoons sugar" give an amount that isn't scaled.
const amountInNote = /\d\s*(oz|ml|teaspoons?|tablespoons?)\b|\bhandful\b/i;

// The amount and note of an ingredient for a number of servings (or batches).
export function showServings(
  ingredient: CocktailIngredient,
  measures: Measures,
  size: RecipeSize,
  servings: number,
): { amount: string; note: string | null } {
  const asWritten = showMeasures(ingredient, measures);
  const { amount, unit, note } = ingredient;
  // The recipe's own size stays exactly as the source wrote it.
  if (servings === size.servings || amount === null) return asWritten;
  if (perGlass.has(unit ?? "") && size.servings === 1 && size.counts === "serving") {
    return { ...asWritten, amount: `${asWritten.amount} each` };
  }

  // From the source's amount, so it is rounded only once.
  const scaled = (value: number) => scale(ingredient, (value * servings) / size.servings, measures);
  const write = (value: number) => {
    const exact = Number(value.toFixed(3));
    if (measures === "imperial") return withFraction(exact);
    return String(Number.isInteger(exact * 8) ? exact : Number(value.toFixed(2)));
  };
  // A stray "1" stands in for the unit of an egg white in the data.
  const withUnit = (text: string, last: number, shown: string) =>
    `${text} ${shown === "1" ? "" : unitFor(last, shown)}`.trim();

  const { amount: from, to, lessThan, unit: shownUnit } = scaled(amount);
  const exact = (amount * servings) / size.servings;
  const isHalf = lessThan && unit === "whole" && isWithin(0.2, 0.5, exact);
  const scaledNote = note?.replace(rangeInNote, (range, before: string, low: string, high: string) => {
    if (Number(low) !== amount) return range;
    const start = scaled(Number(low));
    const end = scaled(Number(high));
    const lastAmount = end.to ?? end.amount;
    const last = write(lastAmount);
    return start.unit === end.unit
      ? `${before}${write(start.amount)} to ${last}`
      : `${before}${withUnit(write(start.amount), start.amount, start.unit)} to ${withUnit(last, lastAmount, end.unit)}`;
  }) ?? null;

  return {
    amount: isHalf
      ? "about half"
      : withUnit(
          `${lessThan ? "less than " : ""}${write(from)}${to ? ` to ${write(to)}` : ""}`,
          to ?? from,
          shownUnit,
        ),
    note: scaledNote && amountInNote.test(scaledNote)
      ? `${scaledNote} (for ${countServings(size.servings, size.counts)})`
      : scaledNote,
  };
}

const amountInStep = new RegExp(
  // A number, then a measure, but not the size of a glass.
  "(?:\\d|[⅛¼⅓⅜½⅝⅔¾⅞]|\\b(?:one|two|three|four|five|six|seven|eight|nine|ten|half an?))[\\s-]*" +
    "(?:oz|ounces?|ml|cl|g|grams?|dash(?:es)?|drops?|tsp|teaspoons?|tbsp|tablespoons?|bar ?spoons?|cups?|sprays?|cubes?|leaves)\\b" +
    "(?![\\w\\s.-]{0,30}\\b(?:glass|mug|bottle))",
  "i",
);

export const stepsGiveAmounts = (steps: string[]) => steps.some((step) => amountInStep.test(step));

// The choice belongs to the occasion, so it is never saved. It only lasts from
// the panel to the full page, and is gone once another recipe opens.
let last: { recipeId: string; servings: number } | undefined;

export const rememberServings = (recipeId: string, servings: number) => {
  last = { recipeId, servings };
};

export const chosenServings = (recipeId: string) =>
  last?.recipeId === recipeId ? last.servings : undefined;
