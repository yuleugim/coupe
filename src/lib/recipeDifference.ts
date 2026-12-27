import { toNameInSentence } from "./ingredientNames.ts";
import type { CocktailIngredient } from "./recipes";

// Names that count as one ingredient when two versions of a drink are compared, because
// they are styles, forms, or near doubles of it. The first name stands for all of them.
const sameThing = [
  ["simple syrup", "sugar", "demerara syrup", "sugar mix", "brown sugar syrup"],
  ["honey syrup", "honey"],
  ["rum", "light rum", "brown rum", "dark rum", "jamaican rum", "demerara rum", "barbados rum"],
  ["gin", "old tom gin", "navy strength gin"],
  ["tequila", "tequila blanco", "tequila reposado"],
  ["scotch whiskey", "blended scotch whisky"],
  ["brandy", "cognac"],
  ["bourbon whiskey", "whiskey", "bacon fat-infused bourbon"],
  ["triple sec", "orange curaçao", "grand marnier"],
  ["lillet blanc", "cocchi aperitivo americano", "quinquina"],
  ["sherry", "amontillado sherry", "oloroso"],
  ["fino", "manzanilla sherry"],
  ["champagne", "sparkling wine", "prosecco"],
  ["ginger beer", "ginger ale"],
  ["lime juice", "lime"],
  ["lemon juice", "lemon"],
  ["orange juice", "orange"],
  ["grapefruit juice", "grapefruit"],
  ["pineapple juice", "pineapple"],
  ["passionfruit syrup", "passionfruit puree"],
  ["cream of coconut", "coconut syrup", "coconut mix"],
  ["absinthe", "pastis"],
  ["egg white", "aquafaba"],
  ["coffee", "espresso", "cold brew coffee"],
  ["raspberry syrup", "raspberry"],
  ["apple juice", "apple cider"],
  ["apricot liqueur", "apricot brandy"],
  ["mango puree", "mango juice"],
  ["guava syrup", "guava purée"],
];
const groupOf = new Map(sameThing.flatMap((names) => names.map((name) => [name, names[0]])));
const toGroup = (name: string) => groupOf.get(name) ?? name;

// Styles of these are worth naming when they are all that sets two versions apart.
const styled = ["rum", "gin", "tequila"];

const seasoning =
  /^(water|crushed ice|salt|celery salt|smoked salt|saline solution|xanthan gum|nutmeg|pepper|cinnamon|clove|allspice|cocktail cherry|(vanilla|almond) extract|vanilla paste)$/;
const bubbly = /^(club soda|champagne|ginger beer|tonic|cola|dr pepper)$|\bsoda\b/;

// Rough, because a wedge or a leaf only has to count as little or as something.
const mlPerUnit: Record<string, number> = {
  ml: 1, cl: 10, oz: 30, cup: 240, tsp: 5, teaspoon: 5, teaspoons: 5, barspoon: 5, barspoons: 5,
  tablespoon: 15, tablespoons: 15, tbsp: 15, dash: 1, dashes: 1, drop: 0.05, drops: 0.05, pinch: 0.2, spray: 0.5,
  sprays: 0.5, rinse: 1, leaf: 0.5, leaves: 0.5, disc: 3, discs: 3, cube: 4, cubes: 4, gram: 1, grams: 1, g: 1,
  part: 30, parts: 30, sprig: 6, sprigs: 6, wedge: 7, wedges: 7, slice: 6, slices: 6,
  wheel: 6, wheels: 6, whole: 30, strong: 30, shot: 30, scoop: 15, bottle: 750,
};
// Counted in pieces, so their amounts are too rough to compare.
const uncounted = /^(mint|egg|egg white)$/;
// A teaspoon or less doesn't make another version.
const least = 5;

type Compared = Pick<CocktailIngredient, "name" | "normalizedName" | "amount" | "unit" | "optional">;
export interface ComparedRecipe {
  ingredients: Compared[];
  servings?: number;
}

interface Part {
  ml: number;
  // By normalized name, as written in a sentence.
  names: Map<string, string>;
  optional: boolean;
}

function toParts({ ingredients, servings = 1 }: ComparedRecipe): Map<string, Part> {
  const parts = new Map<string, Part>();
  for (const { name, normalizedName, amount, unit, optional } of ingredients) {
    if (seasoning.test(normalizedName) || unit === "peel") continue;
    const group = toGroup(normalizedName);
    const ml =
      amount === null ? (bubbly.test(group) ? 60 : 1) : (amount * (mlPerUnit[unit ?? ""] ?? 1)) / servings;
    const part = parts.get(group) ?? { ml: 0, names: new Map(), optional: true };
    part.ml += ml;
    part.optional &&= optional;
    part.names.set(normalizedName, toNameInSentence(name));
    parts.set(group, part);
  }
  return parts;
}

const nameOf = (group: string, { names }: Part) =>
  names.size > 1 && styled.includes(group) ? group : [...names.values()][0];

function findOnlyIn(parts: Map<string, Part>, other: Map<string, Part>): string[] {
  return [...parts].flatMap(([group, part]) =>
    !other.has(group) && !part.optional && part.ml > least ? [nameOf(group, part)] : [],
  );
}

const list = new Intl.ListFormat("en");
const listSome = (names: string[]) =>
  list.format(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names);
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

// What sets a version apart from the one someone looks at, such as "Adds overproof rum;
// leaves out rhum agricole."
export function describeDifference(from: ComparedRecipe, to: ComparedRecipe): string {
  const before = toParts(from);
  const after = toParts(to);
  const added = findOnlyIn(after, before);
  const gone = findOnlyIn(before, after);

  const styles = styled.flatMap((group) => {
    const old = before.get(group)?.names;
    if (!old) return [];
    const names = [...(after.get(group)?.names ?? [])].flatMap(([key, name]) => (old.has(key) ? [] : [name]));
    return names.length > 2 ? [`other ${group}s`] : names;
  });

  if (styles.length === 0 && added.length === 1 && gone.length === 1) {
    return `${capitalize(added[0])} instead of ${gone[0]}.`;
  }
  const said = [
    styles.length > 0 && `uses ${listSome(styles)}`,
    added.length > 0 && `adds ${listSome(added)}`,
    gone.length > 0 && `leaves out ${listSome(gone)}`,
  ].filter((text) => text !== false);
  if (added.length + gone.length > 0) return `${capitalize(said.join("; "))}.`;

  // The same ingredients, so the amounts make the difference.
  const total = (parts: Map<string, Part>) => [...parts.values()].reduce((sum, { ml }) => sum + ml, 0) || 1;
  const [allBefore, allAfter] = [total(before), total(after)];
  const changes = [...after]
    .flatMap(([group, part]) => {
      const old = before.get(group);
      return old && !uncounted.test(group) ? [{ name: nameOf(group, part), change: part.ml / allAfter - old.ml / allBefore }] : [];
    })
    .sort((a, b) => b.change - a.change);
  const [most, fewest] = [changes[0], changes.at(-1)];
  if (most?.change > 0.02 && fewest && fewest.change < -0.02) {
    // "Uses Demerara rum; more Demerara rum" would say it twice.
    if (styles.length === 1 && styles[0] === most.name) said.length = 0;
    said.push(`more ${most.name}, less ${fewest.name}`);
  } else if (said.length === 0) {
    // Only one amount stands out.
    if (most?.change > 0.02) said.push(`more ${most.name}`);
    if (fewest && fewest.change < -0.02) said.push(`less ${fewest.name}`);
  }
  return said.length > 0 ? `${capitalize(said.join("; "))}.` : "Nearly the same, in other amounts.";
}
