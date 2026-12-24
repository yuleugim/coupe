// Gives each recipe its tasting notes. A source's own notes are kept. The rest
// are estimated from what is in the drink and how much of it.

const maxNotes = 3;

// The patterns below are written without accents, because \b doesn't treat an
// accented letter as part of a word.
function plain(name) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").replace(/’/g, "'");
}

// The notes Coupe uses, and the source tags that mean the same.
const sourceTags = {
  Citrusy: ["Citrusy", "Sour"],
  Fruity: ["Fruity"],
  Tropical: ["Tropical"],
  Sweet: ["Sweet"],
  Bitter: ["Bitter"],
  Herbal: ["Herbal", "Herbacious", "Minty"],
  Spicy: ["Spicy"],
  Smoky: ["Smokey"],
  Floral: ["Floral"],
  Nutty: ["Nutty"],
  Creamy: ["Creamy"],
  Coffee: ["Coffee"],
  Savory: ["Savory", "Briny"],
  Boozy: ["spirit-forward"]
};
const noteNames = Object.keys(sourceTags);
const noteByTag = new Map(
  noteNames.flatMap((note) => sourceTags[note].map((tag) => [tag.toLowerCase(), note]))
);

// How strongly an ingredient tastes of each note, from 0 to 10 for a juice,
// syrup, or liqueur. What is used in dashes or drops goes higher. Every line
// that matches counts, and the highest value for a note wins.
const flavors = [
  [/^(lemon|lime|key lime|calamansi|yuzu)( juice| puree)?$|citric|malic|acid phosphate|lactart|hopped lime acid|champagne acid|\bsour cordial/, { Citrusy: 10 }],
  [/\bverjus$/, { Citrusy: 7 }],
  [/\b(calamansi syrup|red verjus syrup|lactic acid)/, { Citrusy: 5 }],
  [/\b(lime cordial|lime punch|lemon curd|lemon punch|limoncello|yuzu|citron|citrus|lemonade|lemon soda|lemon-lime|lime soda|kumquat|lemongrass|lemon oleo\w*)/, { Citrusy: 6 }],
  [/\b(grapefruit|pamplemousse)/, { Citrusy: 6, Bitter: 1 }],
  [/\b(orange juice|tangerine|blood orange|orange sherbet|orange soda)|^orange$/, { Citrusy: 5, Fruity: 3 }],
  [/\b(triple sec|curacao|grand marnier|orange syrup|bergamot|marmalade)/, { Citrusy: 4 }],
  [/\b(orange|lemon|grapefruit|yuzu) bitters|orange cream citrate/, { Citrusy: 15 }],

  [/\b(pineapple|passion ?fruit|passionola|coconut|mango|manguo|guava|papaya|banan\w*|soursop|lychee|fassionola|dragon fruit|starfruit|tamarind|gardenia|tropical|pog|lilikoi|jasper's|tiki|tepache)\b/, { Tropical: 8 }],
  [/\b(apples?|pears?|peach|peche|apricot|cherry|cherries|kirsch|\w*berry|\w*berries|cassis|mure|melon|\w*melon|cantaloupe|honeydew|grenadine|pomegranate|plum|umeshu|sloe|fig|grapes?|raisins|kiwi|cider|maraschino|groseille|rhubarb|nectarine|pimm's|pacharan|scarlet glow|li hing mui)\b/, { Fruity: 7 }],
  [/\b(red wine|port|sparkling rose|rose wine|lambrusco|gamay|pinot noir|pineau|lillet rose)\b/, { Fruity: 4 }],
  [/\b(champagne|prosecco|sparkling wine|white wine|riesling|sauternes|sake)\b/, { Fruity: 1.5 }],

  [/\b(campari|gentian|fernet|underberg|cynar|malort|gran classico|bitter aperitif|bianco bitter|bitter soda|china china|wormwood)\b/, { Bitter: 10, Herbal: 3 }],
  [/\b(aperol|cappelletti|aperitif syrup|amaro|punt e mes|pelinkovac|jagermeister|pasubio|bittersweet|tabacal|quinquina|americano|amargo)\b/, { Bitter: 7, Herbal: 4 }],
  [/\b(tonic|(?<!ginger )beer|radler)\b/, { Bitter: 3 }],
  [/\bstout\b/, { Bitter: 3, Coffee: 3 }],

  [/\b(chartreuse|genepy|benedictine|strega|galliano|becherovka|sambuca|kummel|aquavit|mastiha|fennel|drambuie|escubac|stone pine|trakal|pine)\b/, { Herbal: 10 }],
  [/\b(sarsaparilla|bay leaf|juniper|poppy seed|hemp)\b/, { Herbal: 5 }],
  // These take over a drink by the teaspoon.
  [/\b(absinthe|pastis|herbstura|peppermint essence|elixir|elixir)\b/, { Herbal: 35 }],
  [/\b(mint|menthe|basil|rosemary|thyme|sage|cilantro|shiso|tarragon|marjoram|celery|cucumber|eucalyptus|matcha|tea|makrut|lime leaf|pandan|arugula|genmaicha|spruce|birch)\b/, { Herbal: 9 }],
  [/\b(vermouth|lillet blanc|bergamot liqueur)\b/, { Herbal: 4 }],
  [/\b(gin|genever)\b/, { Herbal: 2 }],

  [/\b(falernum|allspice|donn's|don's|swedish punsch|spiced?|spices|pumpkin)\b/, { Spicy: 7 }],
  [/\b(cinnamon|gingerbread|ginger|chil[ei]|chilli|jalapeno|serrano|horseradish|wasabi|hot honey|clove|cardamom|curry|curried|masala|jerk|star anise|cumin|humbug|peppercorn|scotch bonnet|pepper jelly|habenero)\b/, { Spicy: 9 }],
  [/\b(aromatic|peychauds|mole|bouquet|burlesque|black strap|cardamom|moroccan|decanter|jerk|curry|boker's|boston) (bitters|bittahs)|^bitters$/, { Spicy: 12, Bitter: 15 }],
  [/^(chilli pepper|jalapeno|serrano pepper|hot sauce|sriracha sauce|tabasco chipotle sauce|red chili flakes|nutmeg|star anise|cardamom pods|clove)$|\b(habanero|hellfire|firewater|redeye|spicy tincture|pasilla)|^pepper$/, { Spicy: 40 }],

  [/\b(mezcal|islay|smoked|raicilla|bacon)\b/, { Smoky: 9 }],
  [/\bscotch whisk/, { Smoky: 3 }],

  [/\b(elderflower|violette|parfait amour|rose|rose hip|lavender|hibiscus|jasmine|chamomile|peony|bergamot|aloe)\b/, { Floral: 9 }],
  [/\b(rose water|orange flower|orange blossom)/, { Floral: 40 }],

  [/\borgeat\b/, { Nutty: 8 }],
  [/\b(amaretto|amaro lazzaroni|walnut|hazelnut|macadamia|pistachio|pecan|almond|sesame)\b/, { Nutty: 9 }],
  [/\b(amontillado|oloroso|madeira|cream sherry|sherry)\b/, { Nutty: 4 }],

  [/^cream$|\b(irish cream|cream liqueur|milk|ice cream|coconut cream|cream of coconut|coconut mix|custard|butter|yogurt|horchata|egg yolk|batter|coffee cream|salted cream|blue cream)\b|^egg$/, { Creamy: 9 }],
  [/\b(egg white|aquafaba|fee foamer)\b/, { Creamy: 3 }],
  [/\b(coffee|espresso)\b/, { Coffee: 10 }],

  [/^salt$|\b(saline|msg|olive|brine|celery|umami|sesame oil|bell pepper|duck|bacon|squid ink|beet|carrot juice|mustard|balsamic|cider vinegar)\b/, { Savory: 9 }],
  [/\b(worcestershire|soy sauce|fish sauce|tomato|clamato)/, { Savory: 20 }]
];

// Where the words in a name mislead.
const exceptions = {
  "allspice berry": { Spicy: 9 },
  "apple butter": { Fruity: 7 },
  "calpico concentrate": { Creamy: 5, Citrusy: 3 },
  "cherry tomato": { Savory: 20 },
  "coconut water": { Tropical: 3 },
  "coffee bitters": { Coffee: 40 },
  "ginger ale": { Spicy: 4 },
  "melon liqueur": { Fruity: 7 },
  "root beer": { Spicy: 2 },
  "root beer extract": { Spicy: 20 },
  "tropical bitters": { Spicy: 12, Bitter: 15 },
  "birch brandy": { Herbal: 4 }
};

// How strongly a drink must taste of a note to be given it.
const thresholds = {
  Citrusy: 0.9,
  Fruity: 0.8,
  Tropical: 1,
  Bitter: 0.9,
  Herbal: 0.9,
  Spicy: 0.8,
  Smoky: 1.2,
  Floral: 0.7,
  Nutty: 0.7,
  Creamy: 0.9,
  Coffee: 0.7,
  Savory: 0.5
};
// Drinks that reach no threshold get what comes closest, unless it is fainter
// than this share of its threshold.
const faintest = 0.3;

// Notes that set a drink apart come before those that most drinks have.
const weights = { Smoky: 3, Coffee: 2, Tropical: 1.5, Floral: 1.5, Spicy: 1.3, Nutty: 1.2 };

// The share of an ingredient that is sugar. The first match counts.
const sugar = [
  [/\b(bitters|tincture|extract|acid)\b/, 0],
  [/\b(syrup|honey|sugar|molasses|gastrique|grenadine|fassionola|oleosaccharum|cream of coconut|coconut mix|condensed milk|gardenia mix|jasper's mix|jam)\b/, 0.6],
  [/\b(cordial|curd|marmalade|pedro ximenez|shrub)\b/, 0.4],
  [/creme de|\b(coffee liqueur|amaretto|elderflower liqueur)\b/, 0.38],
  [/\b(liqueur|curacao|triple sec|grand marnier|maraschino|chartreuse|benedictine|galliano|strega|licor|drambuie|falernum|allspice dram|irish cream|schnapps|sloe gin|limoncello|swedish punsch|southern comfort)\b/, 0.28],
  [/\b(ice cream|sherbet|sorbet)\b/, 0.2],
  [/\b(amaro|aperol|campari|cynar|punt e mes|sweet vermouth|vermouth bianco|port|cream sherry|sauternes|lillet|americano|quinquina)\b/, 0.15],
  [/\b(juice|nectar|cider|puree)\b/, 0.1],
  [/^(cola|dr pepper|gatorade|mountain dew.*|guarana antarctica)$|\b(ginger beer|ginger ale|root beer|tonic|lemonade|(?<!club )soda)\b/, 0.09]
];
const acid = [
  [/^(lemon|lime|key lime|calamansi|yuzu)( juice| puree)?$|\bacid\b/, 0.055],
  [/\b(grapefruit|cranberry) juice|^passionfruit puree$/, 0.015],
  [/\b(orange|pineapple|tangerine) juice/, 0.008]
];
const bitterness = [
  [/\b(campari|cynar|fernet|gentian|malort|gran classico)\b/, 1],
  [/\b(amaro|aperol|punt e mes)\b/, 0.5]
];
// Sugar left over after acid and bitterness, as a share of the drink.
const sweetFrom = 0.12;

const spirit = /\b(gin|genever|vodka|rum|rhum|whiske?y|cognac|brandy|tequila|mezcal|pisco|cachaca|aquavit|arrack|absinthe|sotol|raicilla|grappa|shochu|soju|baijiu|okolehao|kirsch)\b/;
const notSpirit = /\b(liqueur|bitters|non-alcoholic|sloe)\b/;
const lengthener = /\b(juice|soda|beer|ale|champagne|sparkling|prosecco|tonic|cola|tea|water|milk|cider|coffee|espresso|puree|wine|stout|dr pepper|lemonade)\b|^(cream|ice cream|egg|egg white)$/;

const water = /^(water|club soda|crushed ice)$/;

const millilitersByUnit = {
  ml: 1, oz: 30, part: 30, parts: 30, shot: 30, cup: 240, bottle: 750,
  tbsp: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, barspoon: 5,
  dash: 0.8, dashes: 0.8, drop: 0.05, drops: 0.05, pinch: 0.3, spray: 0.3, rinse: 1.5,
  topup: 90, top: 90, splash: 10, float: 15, scoop: 50, scoops: 50,
  g: 1, gram: 1, cube: 4,
  leaves: 1.5, leaf: 1.5, sprig: 6, sprigs: 6, slice: 6, slices: 6, wedge: 7, wedges: 7,
  whole: 10, peel: 1, beans: 0.3
};
// Counted whole, but much larger or smaller than most.
const millilitersEach = [
  [/^egg$/, 50],
  [/^egg (white|yolk)$/, 25],
  [/^(mint|clove|star anise|cardamom pods|allspice berry|cocktail cherry|raspberry|blueberries)$/, 3]
];

function firstMatch(table, name) {
  return table.find(([pattern]) => pattern.test(name))?.[1] ?? 0;
}

function milliliters({ normalizedName, amount, unit }) {
  const name = plain(normalizedName);
  if (amount === null) return water.test(name) || lengthener.test(name) ? 90 : 5;
  if (unit === "whole") return amount * (firstMatch(millilitersEach, name) || 10);
  return amount * (millilitersByUnit[unit] ?? 5);
}

function flavorOf(ingredientName) {
  const name = plain(ingredientName);
  if (exceptions[name]) return exceptions[name];
  const result = {};
  for (const [pattern, notes] of flavors) {
    if (!pattern.test(name)) continue;
    for (const [note, strength] of Object.entries(notes)) {
      result[note] = Math.max(result[note] ?? 0, strength);
    }
  }
  return result;
}

// How strong each note is in the drink. From 1, the drink is given the note.
function measureNotes(ingredients) {
  const parts = ingredients
    .filter(({ optional }) => !optional)
    .map((ingredient) => ({ name: plain(ingredient.normalizedName), volume: milliliters(ingredient) }));
  // Water softens a drink less than its volume suggests.
  const total = Math.max(
    30,
    parts.reduce((sum, { name, volume }) => sum + (water.test(name) ? volume * 0.4 : volume), 0)
  );
  const share = (valueOf) =>
    parts.reduce((sum, { name, volume }) => sum + valueOf(name) * volume, 0) / total;

  const strengths = {};
  for (const [note, threshold] of Object.entries(thresholds)) {
    strengths[note] = share((name) => flavorOf(name)[note] ?? 0) / threshold;
  }
  // A sour has plenty of syrup, but its citrus balances it.
  const sweetness =
    share((name) => firstMatch(sugar, name)) -
    3 * share((name) => firstMatch(acid, name)) -
    0.05 * share((name) => firstMatch(bitterness, name));
  strengths.Sweet = Math.max(0, sweetness / sweetFrom);

  const spirits = share((name) => (spirit.test(name) && !notSpirit.test(name) ? 1 : 0));
  const lengtheners = share((name) => (lengthener.test(name) ? 1 : 0));
  strengths.Boozy = spirits >= 0.55 && lengtheners <= 0.1 ? 1 : 0;
  return strengths;
}

function estimateNotes(ingredients) {
  const strengths = measureNotes(ingredients);
  const order = (note) => strengths[note] * (weights[note] ?? 1);
  const ranked = noteNames
    .filter((note) => note !== "Boozy" && strengths[note] > 0)
    .sort((a, b) => order(b) - order(a));
  const notes = ranked.filter((note) => strengths[note] >= 1);
  // Boozy says little about the flavor, so two other notes may come first.
  if (strengths.Boozy) notes.splice(2, 0, "Boozy");
  if (notes.length === 0) {
    const closest = ranked.sort((a, b) => strengths[b] - strengths[a])[0];
    if (closest && strengths[closest] >= faintest) notes.push(closest);
  }
  return notes.slice(0, maxNotes);
}

// Moves the source's notes out of its tags, and fills up to three with estimates.
function addTastingNotes(recipe) {
  const estimated = estimateNotes(recipe.ingredients);
  const position = (note) => (estimated.includes(note) ? estimated.indexOf(note) : maxNotes);
  const fromSource = [
    ...new Set(recipe.tags.map((tag) => noteByTag.get(tag.toLowerCase())).filter(Boolean))
  ].sort((a, b) => position(a) - position(b));
  const added = estimated
    .filter((note) => !fromSource.includes(note))
    .slice(0, Math.max(0, maxNotes - fromSource.length));
  return {
    ...recipe,
    tags: recipe.tags.filter((tag) => !noteByTag.has(tag.toLowerCase())),
    tastingNotes: [
      ...fromSource.map((name) => ({ name, estimated: false })),
      ...added.map((name) => ({ name, estimated: true }))
    ]
  };
}

module.exports = { addTastingNotes, estimateNotes, flavorOf, noteNames };
