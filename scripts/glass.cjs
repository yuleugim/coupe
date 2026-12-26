// The glass of a recipe whose source doesn't give one, for its drawing. Read from the
// steps first, then deduced from how similar recipes are served. A recipe without a real
// clue stays without a glass.
const unspecified = "Not specified";

// How steps name a serving glass, as Coupe's glass names.
const names = [
  ["Lowball", /(?:rocks|old[- ]fashioned|lowball|whiske?y|short) glass|lowball|tumbler/],
  ["Highball", /tall (?:glass|tumbler)|highball|fizz glass/],
  ["Collins", /(?:short )?collins/],
  ["Cocktail", /(?:cocktail|martini) glass/],
  ["Nick and Nora", /nick (?:&amp;|&|and) nora/],
  ["Coupe", /coupe/],
  ["Champagne", /flute/],
  ["Wine", /wine glass/],
  ["Hurricane", /hurricane glass/],
  ["Snifter", /snifter/],
  ["Goblet", /goblet/],
  ["Pilsner", /pilsner/],
  ["Tiki", /tiki (?:mug|glass|bowl)/],
  ["Julep", /julep (?:cup|tin)/],
  ["Copper mug", /copper mug|mule (?:cup|mug)/],
  ["Punch", /punch (?:bowl|cups?)/],
  ["Glass mug", /irish coffee glass|\bmug/]
];

// These are for drinks without ice, so ice points to the other glass a recipe offers.
const stemmed = ["Coupe", "Cocktail", "Nick and Nora", "Champagne"];

// What similar recipes agree on. tests/glass-data.test.js checks that they still do.
const deductions = [
  {
    glass: "Collins",
    applies: ({ method, steps }) => method === "Swizzle" || /swizzl/i.test(steps.join(" "))
  },
  { glass: "Lowball", applies: ({ ice }) => ice === "large" },
  {
    glass: "Coupe",
    applies: ({ name, ice }) => /daiquiri/i.test(name) && (!ice || ice === "blended")
  },
  {
    glass: "Lowball",
    applies: ({ name, tags = [] }) => /negroni/i.test(name) || tags.includes("Negroni")
  },
  { glass: "Lowball", applies: ({ name }) => /\b(white|black) russian\b/i.test(name) },
  { glass: "Punch", applies: ({ steps }) => /\bladle out\b/i.test(steps.join(" ")) }
];

// The steps for the drink itself, without how to make an ingredient or a side. Some
// sources run the title of such a part into its text, as in "Ginger SyrupHeat".
function drinkSteps(steps) {
  const [drink] = steps
    .join(" . ")
    .split(/#{2,} |(?:^|\. )[^.]*?(?:Syrup|Cream|Vodka|Onions|Cone|TIP|NOTE)(?=[A-Z&“])/);
  return drink.toLowerCase();
}

function findGlass({ steps, ice }) {
  const text = drinkSteps(steps);
  const found = names
    .map(([glass, name]) => ({ glass, at: text.search(name) }))
    .filter(({ at }) => at !== -1)
    .sort((a, b) => a.at - b.at)
    .map(({ glass }) => glass);
  return (ice && found.find((glass) => !stemmed.includes(glass))) || found[0] || null;
}

const deduceGlass = (recipe) =>
  deductions.find(({ applies }) => applies(recipe))?.glass ?? null;

function addGlass(recipe) {
  if (recipe.glass !== unspecified) return recipe;
  return { ...recipe, glass: findGlass(recipe) ?? deduceGlass(recipe) ?? unspecified };
}

module.exports = { addGlass, deductions, drinkSteps, findGlass, stemmed };
