const mergeTable = require("./ingredient-merges.json");
const otherNames = require("./ingredient-other-names.json");

function normalize(value) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function invertTable(table) {
  const targets = new Map();
  for (const [target, formerNames] of Object.entries(table)) {
    for (const name of formerNames) {
      const key = normalize(name);
      if (targets.has(key)) throw new Error(`Ingredient is merged twice: ${name}`);
      targets.set(key, target);
    }
  }
  for (const target of Object.keys(table)) {
    if (targets.has(normalize(target))) throw new Error(`Merged into a merged ingredient: ${target}`);
  }
  return targets;
}

// Replaces brands with the kind of ingredient they are. The recipe keeps the
// brand as the ingredient's variant, unless its source named a more exact one.
function mergeIngredients(recipes, table = mergeTable) {
  const targets = invertTable(table);
  return recipes.map((recipe) => ({
    ...recipe,
    ingredients: recipe.ingredients.map((ingredient) => {
      const target = targets.get(ingredient.normalizedName);
      if (!target) return ingredient;

      const { variant = ingredient.name, substitutes, ...rest } = ingredient;
      const normalizedName = normalize(target);
      // Such as bourbon for a cask-proof whiskey that is now listed as bourbon.
      const otherSubstitutes = substitutes?.filter(
        (name) => normalize(name) !== normalizedName
      );
      return {
        ...rest,
        name: target,
        normalizedName,
        ...(normalize(variant) !== normalizedName && { variant }),
        ...(otherSubstitutes?.length > 0 && { substitutes: otherSubstitutes }),
        aliases: [...new Set([ingredient.normalizedName, ...ingredient.aliases])].filter(
          (alias) => alias !== normalizedName
        )
      };
    })
  }));
}

// Lists the names an ingredient replaced, even those no recipe uses anymore, so
// a bar that was saved with one keeps working.
function addFormerNames(ingredients, table = mergeTable) {
  const formerNames = new Map(
    Object.entries(table).map(([target, names]) => [normalize(target), names])
  );
  return ingredients.map((ingredient) => {
    const names = formerNames.get(ingredient.normalizedName);
    if (!names) return ingredient;
    return {
      ...ingredient,
      aliases: [...new Set([...ingredient.aliases, ...names.map(normalize)])].sort(),
      formerNames: names
    };
  });
}

// The words of a name without accents, punctuation, or plurals.
function plainWords(name) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word.replace(/^whiskey$/, "whisky").replace(/ies$/, "y").replace(/([^s])s$/, "$1"));
}

// Whether two names differ only in how they are written: "Passion fruit syrup"
// and "Passionfruit syrup", or "Whiskey (rye)" and "Rye whiskey".
function isSameSpelling(a, b) {
  const [wordsA, wordsB] = [plainWords(a), plainWords(b)];
  return (
    wordsA.join("") === wordsB.join("") || wordsA.sort().join(" ") === wordsB.sort().join(" ")
  );
}

// A variant is shown when it is a type or brand of the ingredient, such as Pinot
// Noir for red wine. Another name for the very same thing is kept as the source's
// name, which nothing shows.
function setAsideOtherNames(recipes, table = otherNames) {
  const isOtherName = (name, variant) =>
    isSameSpelling(name, variant) ||
    (table[name] ?? []).some((other) => normalize(other) === normalize(variant).normalize("NFC"));
  return recipes.map((recipe) => ({
    ...recipe,
    ingredients: recipe.ingredients.map((ingredient) => {
      const { variant, ...rest } = ingredient;
      if (!variant || !isOtherName(ingredient.name, variant)) return ingredient;
      return { ...rest, sourceName: variant };
    })
  }));
}

module.exports = { addFormerNames, mergeIngredients, setAsideOtherNames };
