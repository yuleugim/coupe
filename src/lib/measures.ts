import { readSetting, saveSetting } from "./deviceSettings";
import type { CocktailIngredient } from "./recipes";

// How recipes show their amounts. "original" is how each source wrote them.
export const measureChoices = ["original", "metric", "imperial"] as const;

export type Measures = (typeof measureChoices)[number];

export const measuresStorageKey = "coupe-measures";

let current: Measures = "original";
const listeners = new Set<() => void>();

function apply(choice: Measures): void {
  current = choice;
  listeners.forEach((listener) => listener());
}

export const currentMeasures = (): Measures => current;

export function onMeasuresChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// Changes the amounts even when the choice can't be saved.
export function chooseMeasures(choice: Measures): void {
  apply(choice);
  saveSetting(measuresStorageKey, choice);
}

export function startMeasures(): void {
  apply(readSetting(measuresStorageKey, measureChoices, "original"));
}

// Bartenders count an ounce as 30 ml, not 29.57, so the measures stay round.
export const mlPerOunce = 30;
export const mlPerCup = 240;
export const mlPerTeaspoon = 5;

// Not poured, so ounces of these are a weight, and cups of them stay cups.
const solids = new Set(["banana", "cranberries", "ice cream", "pear granita", "pineapple", "raisins", "strawberry", "sugar"]);
const crushedIce = "crushed ice";

export const isSolid = (name: string) => solids.has(name);
export const isPouredCup = (name: string) => !isSolid(name) && name !== crushedIce;

// A range such as "4 to 5" is in the note, in the same unit as the amount.
export const rangeInNote = /(^|; )(\d+(?:\.\d+)?) to (\d+(?:\.\d+)?)(?=;|$)/;

export const nearest = (value: number, step: number) => Math.max(1, Math.round(value / step)) * step;
const isClose = (rounded: number, exact: number) => Math.abs(rounded / exact - 1) <= 0.05;

// To what a jigger can measure: 2.5 ml steps, or whole ml when those are too far off.
export function roundMl(ml: number): number {
  if (ml >= 100) return nearest(ml, 5);
  const rounded = nearest(ml, 2.5);
  return isClose(rounded, ml) ? rounded : Math.round(ml);
}

// To quarters or thirds of an ounce, or eighths when those are too far off.
export function roundOunces(ounces: number): number {
  const quarter = nearest(ounces, 1 / 4);
  const third = nearest(ounces, 1 / 3);
  const rounded = Math.abs(quarter - ounces) <= Math.abs(third - ounces) ? quarter : third;
  return isClose(rounded, ounces) ? rounded : nearest(ounces, 1 / 8);
}

interface Conversion {
  unit: string;
  convert: (amount: number) => number;
}

// Undefined when the ingredient keeps its own unit.
function conversionFor(ingredient: CocktailIngredient, measures: Measures): Conversion | undefined {
  const { amount, unit, normalizedName } = ingredient;
  if (amount === null) return undefined;

  if (measures === "metric") {
    const solid = isSolid(normalizedName);
    if (unit === "oz") {
      return { unit: solid ? "g" : "ml", convert: (ounces) => roundMl(ounces * mlPerOunce) };
    }
    if (unit === "cup" && isPouredCup(normalizedName)) {
      return { unit: "ml", convert: (cups) => roundMl(cups * mlPerCup) };
    }
  }

  if (measures === "imperial" && unit === "ml") {
    // Below a quarter ounce, a spoon is easier than a jigger.
    return amount <= mlPerTeaspoon
      ? { unit: "tsp", convert: (ml) => nearest(ml / mlPerTeaspoon, 1 / 4) }
      : { unit: "oz", convert: (ml) => roundOunces(ml / mlPerOunce) };
  }
  return undefined;
}

const fractions: [number, string][] = [
  [1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"], [3 / 8, "⅜"], [1 / 2, "½"],
  [5 / 8, "⅝"], [2 / 3, "⅔"], [3 / 4, "¾"], [7 / 8, "⅞"],
];

// 1.75 becomes 1¾. Sources round thirds to 0.33 or 0.66, so close is enough.
export function withFraction(amount: number): string {
  const whole = Math.floor(amount);
  const fraction = fractions.find(([value]) => Math.abs(amount - whole - value) < 0.008);
  return fraction ? `${whole || ""}${fraction[1]}` : String(amount);
}

// Sources write "3 dash" and "2 drops" alike. Units that aren't here, such as oz
// and tsp, are written the same for any amount.
const countedUnits = [
  ["barspoon", "barspoons"], ["bottle", "bottles"], ["capsule", "capsules"], ["chunk", "chunks"],
  ["cube", "cubes"], ["cup", "cups"], ["dash", "dashes"], ["disc", "discs"], ["drop", "drops"],
  ["gram", "grams"], ["leaf", "leaves"], ["part", "parts"], ["peel", "peels"], ["piece", "pieces"],
  ["pinch", "pinches"], ["scoop", "scoops"], ["shot", "shots"], ["slice", "slices"],
  ["spray", "sprays"], ["sprig", "sprigs"], ["stalk", "stalks"], ["stick", "sticks"],
  ["tablespoon", "tablespoons"], ["teaspoon", "teaspoons"], ["wedge", "wedges"],
  ["wheel", "wheels"], ["yolk", "yolks"],
];
const unitForms = new Map(countedUnits.flatMap((forms) => forms.map((form) => [form, forms])));

// "1 dash" and "½ dash", but "3 dashes".
export function unitFor(amount: number, unit: string): string {
  const forms = unitForms.get(unit);
  return forms ? forms[amount > 1 ? 1 : 0] : unit;
}

// The amount and note of an ingredient as the chosen measures show them.
export function showMeasures(
  ingredient: CocktailIngredient,
  measures: Measures,
): { amount: string; note: string | null } {
  const { amount, unit, note } = ingredient;
  // A note such as "To top" says enough.
  if (amount === null) return { amount: note ? "" : "Amount not specified", note };

  const write = measures === "imperial" ? withFraction : String;
  const conversion = conversionFor(ingredient, measures);
  if (!conversion) return { amount: `${write(amount)} ${unitFor(amount, unit ?? "")}`.trim(), note };

  const convertedNote = note?.replace(
    rangeInNote,
    (range, before: string, from: string, to: string) =>
      Number(from) === amount
        ? `${before}${write(conversion.convert(Number(from)))} to ${write(conversion.convert(Number(to)))}`
        : range,
  );
  return {
    amount: `${write(conversion.convert(amount))} ${conversion.unit}`,
    note: convertedNote ?? null,
  };
}

const otherSystem = {
  metric: /\d\s*-?\s*(oz|ounces?)\b|[¼⅓½⅔¾]\s*-?\s*(oz|ounces?)\b/i,
  imperial: /\d\s*-?\s*(ml|cl)\b/i,
};

// Steps stay as written, because some of their amounts are sizes of glasses or bottles.
export function stepsUseOtherMeasures(steps: string[], measures: Measures): boolean {
  return measures !== "original" && steps.some((step) => otherSystem[measures].test(step));
}
