// The ice in the finished drink, for the drawing of its glass. Ice that is only for
// shaking or stirring doesn't count, and a recipe that doesn't say clearly gets none:
// a glass drawn without ice is better than one with the wrong ice.
const { addGlass, drinkSteps, stemmed } = require("./glass.cjs");
// What a person found at the source of a recipe whose data doesn't say. null is no ice.
const checkedIce = require("./checked-ice.json");

const kinds = ["cubes", "large", "crushed", "blended"];

// Indexotica says how a drink is served (see build-indexotica.cjs).
const served = {
  "Up, without ice": null,
  "Over ice cubes": "cubes",
  "Over one large ice cube": "large",
  "Over crushed ice": "crushed",
  "Blended with ice": "blended"
};

const someIce = /\b(ice|rocks(?! glass)|(?:large|big) rock|cubes?|cubed)\b/;
const mixer = /shaker|(mixing|stirring) (glass|tin|vessel)|\btins?\b|blender|pitcher/;
const blending = /blender|flash[- ]blend|\bblend (all|with|until|at|for)\b|blitz/;
const vessel = /glass|coupe|flute|goblet|snifter|\bmug|highball|collins|tumbler|\bcup\b|coconut|punch bowl/;
const pour = /^(?:(?:double|fine|dirty)[- ])*(?:strain|dump)|^pour.*\b(?:into|over|through)\b|^(?:to )?serve/;
const mix = /^(?:(?:double|fine|dirty|dry|hard)[- ])*(?:shake|stir|swizzle)/;
const takenOut = /discard|remov/;
// Ice that isn't what the drink is served over.
const otherIce = /out of the shaker|back into|ice chips|ice cone|or .?on the rocks/;
const verbs =
  "strain|dump|pour|serve|to serve|top|fill|place|garnish|combine|add|shake|stir|build|muddle";

// Drinks that nearly always come with the same ice, for recipes that leave it out.
// tests/ice-data.test.js checks that the others still agree.
const usualIce = [
  { name: /\bmai[- ]tai\b/i, ice: "crushed" },
  { name: /\bhurricane\b/i, ice: "crushed" },
  { name: /\bold[- ]fashioned\b/i, ice: "large" },
  { name: /\b(mule|mojito|sling|spritz)\b/i, ice: "cubes" }
];

function iceKind(text) {
  if (/\b(crushed|pebbled?|shaved|cracked)\b[^.]*\bice\b/.test(text)) return "crushed";
  const large =
    /\b(large|big|single|one)\b[^.,]*\b(cube|rock|sphere|block|piece)\b(?!s)|large[- ]format|ice (sphere|spear|column)|block ice|\blarge ice\b(?! cubes)|large cubes?\b/;
  return large.test(text) ? "large" : "cubes";
}

// One part for each thing to do, so "shake with ice, strain into a coupe" is two.
function splitSteps(steps) {
  const start = new RegExp(
    `(?:,? and |,? then |;|,)?\\s*\\b((?:(?:double|fine|dirty)[- ])*(?:${verbs})\\b)`,
    "g"
  );
  return drinkSteps(steps)
    // Ice for another way to serve the drink.
    .replace(/\(for [^)]*\)|if serv(?:ing in|ed) [^.;]*/g, " ")
    .replace(/before straining/g, ". strain")
    .replace(/julep tin/g, "julep cup")
    .replace(/\([^)]*without ice[^)]*\)|without( any)? ice|with no ice|no ice/g, " ")
    .replace(/(sugar|demerara) cubes?|ice cream/g, " ")
    .replace(start, " | $1")
    .split(/[|.]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

const servedUp = (steps) =>
  /(serve|glass)[^.]{0,20}(without|no) ice|serve up\b/.test(steps.join(" . ").toLowerCase());

function findIce({ steps, method, ingredients = [] }) {
  const text = steps.join(" . ").toLowerCase();
  if (servedUp(steps)) return null;

  const parts = splitSteps(steps);
  const usesMixer = parts.some((part) => mixer.test(part) || /strain|shake/.test(part));
  let inGlass = !usesMixer && parts.some((part) => vessel.test(part));
  let ice = null;
  let glassBefore = false;
  for (const part of parts) {
    // "Chill a rocks glass and fill it with ice", before the drink is mixed.
    const fillsGlass = glassBefore && /^(fill|add)\b/.test(part) && !mixer.test(part);
    glassBefore = vessel.test(part) && !mixer.test(part);
    const poured = pour.test(part) && !(mixer.test(part) && !part.includes("strain"));
    if (poured) inGlass = true;
    else if (mixer.test(part) || blending.test(part)) inGlass = false;
    // What was in the glass only measured the ice for the blender.
    if (blending.test(part)) ice = null;
    if (!someIce.test(part) || otherIce.test(part)) continue;
    if (takenOut.test(part)) {
      ice = null;
      continue;
    }
    const namesGlass = vessel.test(part.replace(/mixing glass(es)?/g, ""));
    if (poured || fillsGlass || (!mixer.test(part) && !blending.test(part) && (inGlass || (namesGlass && !mix.test(part))))) {
      ice = iceKind(part);
      // What comes next is mixed somewhere else.
      inGlass = !fillsGlass;
    }
  }
  if (ice) return ice;
  const hasIce =
    /\bice\b(?! cream)/.test(text) || ingredients.some(({ name }) => /\bice$/i.test(name));
  return method === "Blend" && /blend|blitz/.test(text) && hasIce ? "blended" : null;
}

// Ice from the shaker that goes into the glass, because nothing strains it out.
function findPouredIce({ steps, method }) {
  const text = drinkSteps(steps).replace(/unstrained/g, "with everything");
  if (method === "Blend" || /strain|no longer/.test(text) || !/\b(pour|dump)/.test(text)) return null;
  const mixed = splitSteps(steps).find((part) => /\bice\b/.test(part) && !takenOut.test(part));
  if (!mixed) return null;
  return { ice: iceKind(mixed), stated: /with everything|contents|\bdump/.test(text) };
}

// For a recipe whose steps don't say what it is served over.
function deduceIce(recipe) {
  if (recipe.glass === "Not specified" || stemmed.includes(recipe.glass) || servedUp(recipe.steps)) return null;
  const poured = findPouredIce(recipe);
  if (poured?.stated) return poured.ice;
  const [described] = /ice-filled glass|glass filled with [^.]*\bice\b/i.exec(recipe.description) ?? [];
  if (described) return iceKind(described.toLowerCase());
  return usualIce.find(({ name }) => name.test(recipe.name))?.ice ?? poured?.ice ?? null;
}

// Such as "build with hot 7 Up". Hot water for a syrup or tea that cools doesn't count.
const servedHot = ({ steps }) => /\b(?:build|top|serve) (?:with )?hot\b/i.test(steps.join(" . "));

// Each depends on the other: ice decides between two glasses that a recipe offers, and
// what is poured from a shaker into a coupe has no ice.
function addGlassAndIce(recipe) {
  if (Object.hasOwn(checkedIce, recipe.id ?? "")) {
    const ice = checkedIce[recipe.id];
    return addGlass(ice ? { ...recipe, ice } : recipe);
  }
  if (recipe.servedOn) {
    // A hot drink has no ice, even where the source lists some.
    if (servedHot(recipe)) return addGlass({ ...recipe, servedOn: "Up, without ice" });
    const ice = served[recipe.servedOn];
    if (ice === undefined) throw new Error(`Unknown serving style: ${recipe.servedOn}`);
    return addGlass(ice ? { ...recipe, ice } : recipe);
  }
  const found = findIce(recipe);
  const withGlass = addGlass(found ? { ...recipe, ice: found } : recipe);
  const ice = found ?? deduceIce(withGlass);
  return ice ? { ...withGlass, ice } : withGlass;
}

module.exports = { addGlassAndIce, findIce, findPouredIce, iceKinds: kinds, usualIce };
