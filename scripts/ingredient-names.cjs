function normalize(value) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function withoutAccents(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase();
}

// The words of a name without accents, punctuation, or plurals.
function plainWords(name) {
  return withoutAccents(name)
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

// "Crème de menthe" is creme-de-menthe.
function toSlug(name) {
  return withoutAccents(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// The other names a recipe's ingredient is found by, worked out from what the recipe says.
function usualAliases({ name, variant, sourceName }, sourceId) {
  const normalizedName = normalize(name);
  const original = variant ?? sourceName;
  const aliases = original ? [normalize(original)] : [];
  // Bar Assistant's ids for its ingredients.
  if (sourceId === "bar-assistant-data") aliases.push(toSlug(original ?? name));
  return [...new Set(aliases)].filter((alias) => alias !== normalizedName);
}

module.exports = { isSameSpelling, normalize, usualAliases };
