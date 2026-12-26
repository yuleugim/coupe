const { isDeepStrictEqual } = require("node:util");

function difference(from, to) {
  return [...from].filter((value) => !to.has(value)).sort();
}

function substituteLabels(recipe) {
  return new Set(
    recipe.ingredients.flatMap((ingredient) =>
      (ingredient.substitutes ?? []).map(
        (substitute) => `${substitute} for ${ingredient.normalizedName}`
      )
    )
  );
}

function ingredientNames(catalogs) {
  return new Set(catalogs.ingredients.ingredients.map(({ normalizedName }) => normalizedName));
}

function compareCatalogs(before, after) {
  const oldRecipes = new Map(before.cocktails.recipes.map((recipe) => [recipe.id, recipe]));
  const newRecipes = new Map(after.cocktails.recipes.map((recipe) => [recipe.id, recipe]));

  const changedRecipes = [];
  const substitutes = [];
  for (const id of [...new Set([...oldRecipes.keys(), ...newRecipes.keys()])].sort()) {
    const oldRecipe = oldRecipes.get(id);
    const newRecipe = newRecipes.get(id);
    if (oldRecipe && newRecipe) {
      const keys = new Set([...Object.keys(oldRecipe), ...Object.keys(newRecipe)]);
      const fields = [...keys].filter((key) => !isDeepStrictEqual(oldRecipe[key], newRecipe[key]));
      if (fields.length > 0) changedRecipes.push({ id, fields });
    }

    const oldLabels = oldRecipe ? substituteLabels(oldRecipe) : new Set();
    const newLabels = newRecipe ? substituteLabels(newRecipe) : new Set();
    const added = difference(newLabels, oldLabels);
    const removed = difference(oldLabels, newLabels);
    if (added.length > 0 || removed.length > 0) substitutes.push({ id, added, removed });
  }

  const oldIngredients = ingredientNames(before);
  const newIngredients = ingredientNames(after);
  return {
    addedRecipes: difference(new Set(newRecipes.keys()), new Set(oldRecipes.keys())),
    removedRecipes: difference(new Set(oldRecipes.keys()), new Set(newRecipes.keys())),
    changedRecipes,
    addedIngredients: difference(newIngredients, oldIngredients),
    removedIngredients: difference(oldIngredients, newIngredients),
    substitutes
  };
}

const longestList = 50;

function formatReport(changes) {
  const sections = [
    ["Recipes added", changes.addedRecipes],
    ["Recipes removed (links to them will stop working)", changes.removedRecipes],
    [
      "Recipes changed",
      changes.changedRecipes.map(({ id, fields }) => `${id}: ${fields.join(", ")}`)
    ],
    ["Ingredients added", changes.addedIngredients],
    [
      "Ingredients removed (anyone who saved one keeps it, but it will match nothing)",
      changes.removedIngredients
    ],
    [
      "Substitutes changed",
      changes.substitutes.flatMap(({ id, added, removed }) => [
        ...added.map((label) => `${id}: added ${label}`),
        ...removed.map((label) => `${id}: removed ${label}`)
      ])
    ]
  ];
  const shown = sections.filter(([, lines]) => lines.length > 0);
  if (shown.length === 0) return "No recipe or ingredient changed.";
  return shown
    .flatMap(([title, lines]) => [
      `${title}: ${lines.length}`,
      ...lines.slice(0, longestList).map((line) => `  - ${line}`),
      ...(lines.length > longestList ? [`  and ${lines.length - longestList} more`] : [])
    ])
    .join("\n");
}

module.exports = { compareCatalogs, formatReport };
