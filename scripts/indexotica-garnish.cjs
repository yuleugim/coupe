// Indexotica has no garnish field: a garnish is only named in the written
// instructions. This takes the garnish itself ("Lime wedge") and leaves the
// sentence around it behind, because book wording is not copied into Coupe.

const noGarnish = "None";

// Recipes whose wording the rules below can't read, by file name.
const exceptions = {
  "feet-first-in-the-deep-end": "Lemon and orange peels (expressed, then discarded)",
  "sweep-the-leg": "Lime wheel, orange crescent, and brandied cherry skewer; mint sprig",
  "zihuatanejo-julep": "Grated cinnamon stick and mint bouquet"
};

// Where the garnish ends and the rest of the sentence begins.
const afterGarnish = new RegExp(
  [
    "[.;:](?=\\s|$)",
    ",? (?:and|then|and then|before) (?:serve|serving|add|insert|enjoy|drop|drink|set|light|ignite|flame|place|express|finish|dust|grate|shave)\\b",
    ", (?:serve|add|insert|place|then|if desired|drop|dropped|flame|express|for)\\b",
    ",? (?:served|serve) (?:with|in|on|immediately)\\b",
    " (?:in|on|at|over|across|onto|around|inside|along|atop|onto|from|resting on|rested on) (?:the|top|a|an|your|each|edge|two|it)\\b",
    " (?:in place of|if (?:desired|you|using|available))\\b",
    " to form\\b"
  ].join("|"),
  "i"
);

// "a mint bouquet and dash some Angostura bitters" names two garnishes.
const joiningVerb =
  / and (?:optionally )?(?:dash|spray|rest|mist) (?:the top with |some |the )?/gi;

// Phrases that point back at something named earlier, or name nothing.
const namesNothing = /^(?:both|it|them|as|desired|another)\b|^(?:the )?(?:twist|peel|straw)s?$/i;

function trimPhrase(phrase) {
  return phrase
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,;.])/g, "$1")
    .trim()
    .replace(joiningVerb, " and ")
    .split(afterGarnish)[0]
    .replace(/^(?:an?|the|some) /i, "")
    .replace(/(,|\b(?:and|or)) (?:an?|the) /gi, "$1 ")
    .replace(/[\s,.]+$/, "");
}

function findInSentence(sentence) {
  const found = [];
  const add = (phrase, suffix = "") => {
    const name = trimPhrase(phrase);
    if (name && !namesNothing.test(name)) found.push(name + suffix);
  };

  // "Express the orange twist over the drink, then place it in the drink."
  const twist =
    /\b(?:express|flame|squeeze) ([\w -]+?) (?:over|on) (?:the )?(?:drink|glass|top)\b(.*)/i.exec(sentence);
  if (twist && /\boils?$/i.test(twist[1])) add(`expressed ${twist[1]}`);
  else if (twist) add(twist[1], /\bdiscard/i.test(twist[2]) ? " (expressed, then discarded)" : "");

  // "Garnish with the lime wedge", "Lime wheel for garnish"
  const garnish = /\bgarnish(?:ed)?(?: each serving| elaborately)? with:? (.*)/i.exec(sentence);
  if (garnish) add(garnish[1]);
  const named = /^([\w &-]+?) for garnish\b/i.exec(sentence);
  if (named) add(named[1]);

  // "Grate some nutmeg over the top of the drink."
  const grated = /\b(grate|shave) (?:some |a little |a bit of the )?([\w -]+?) (?:over|on)\b/i.exec(sentence);
  if (grated) add(`${grated[1].toLowerCase()}d ${grated[2]}`);
  const scattered = /\b(sprinkle|spray) (?:some )?(?:of the )?([\w &-]+?) over\b/i.exec(sentence);
  if (scattered && !garnish) add(scattered[1].toLowerCase() === "spray" ? `spray of ${scattered[2]}` : scattered[2]);
  const finish = /\bfinish with ([^.;]+)/i.exec(sentence);
  if (finish) add(finish[1]);
  const dusted = /\b(?:dust|sprinkle)\b[\w ]*? with ([^.;]+)/i.exec(sentence);
  if (dusted) add(dusted[1]);
  return found;
}

// Returns the garnish, "None" when the source says there is none, or null when
// the source doesn't name one.
function findGarnish(instructions, slug) {
  if (Object.hasOwn(exceptions, slug)) return exceptions[slug];
  const sentences = instructions.flatMap((step) => step.trim().split(/(?<=\.)\s+/));
  const found = [...new Set(sentences.flatMap(findInSentence))];
  if (found.length > 0) {
    const text = found.join("; ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  return sentences.some((sentence) => /\b(?:no|without) garnish\b/i.test(sentence)) ? noGarnish : null;
}

module.exports = { findGarnish };
