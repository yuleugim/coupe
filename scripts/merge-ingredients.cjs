const mergeTable = require("./ingredient-merges.json");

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

      const { variant = ingredient.name, ...rest } = ingredient;
      const normalizedName = normalize(target);
      return {
        ...rest,
        name: target,
        normalizedName,
        ...(normalize(variant) !== normalizedName && { variant }),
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

module.exports = { addFormerNames, mergeIngredients };
