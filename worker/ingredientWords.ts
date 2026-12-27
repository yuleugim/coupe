// How people name what they have, and which of Coupe's ingredients that covers.
// Broad words cover the common types that recipes name, not flavored or unusual
// ones. In a bar, only agents use this list: on the site, people pick exact
// ingredients. The site's filters use it for groups such as "any rum".
// Keys are in the form that `toWord` returns.
const whiskeys = [
  "whiskey",
  "bourbon whiskey",
  "rye whiskey",
  "irish whiskey",
  "scotch whiskey",
  "blended scotch whisky",
  "japanese whiskey",
];
// Islay Scotch is left out because it is smoky.
const scotches = ["scotch whiskey", "blended scotch whisky"];

export const broadWords: Record<string, string[]> = {
  rum: [
    "rum",
    "light rum",
    "jamaican rum",
    "brown rum",
    "dark rum",
    "demerara rum",
    "barbados rum",
  ],
  whiskey: whiskeys,
  scotch: scotches,
  "scotch whiskey": scotches,
  tequila: ["tequila", "tequila blanco", "tequila reposado"],
  brandy: ["brandy", "cognac"],
  "orange liqueur": [
    "triple sec",
    "orange curaçao",
    "grand marnier",
  ],
  "sparkling wine": ["sparkling wine", "champagne", "prosecco"],
  lemon: ["lemon", "lemon juice"],
  lime: ["lime", "lime juice"],
  sugar: ["sugar", "simple syrup"],
  bitters: ["bitters", "angostura aromatic bitters"],
  egg: ["egg", "egg white", "egg yolk"],
};

// Other names for one ingredient, where the catalog has no alias.
export const otherNames: Record<string, string> = {
  agave: "agave syrup",
  "agave nectar": "agave syrup",
  angostura: "angostura aromatic bitters",
  "anejo tequila": "tequila",
  applejack: "apple brandy",
  "blended scotch": "blended scotch whisky",
  "blanco tequila": "tequila blanco",
  bourbon: "bourbon whiskey",
  cassis: "crème de cassis",
  coke: "cola",
  "cold brew": "cold brew coffee",
  curacao: "orange curaçao",
  "dark creme de cacao": "crème de cacao (dark)",
  "gold rum": "brown rum",
  "heavy cream": "cream",
  islay: "islay scotch whiskey",
  "islay scotch": "islay scotch whiskey",
  "islay single malt": "islay scotch whiskey",
  "islay whiskey": "islay scotch whiskey",
  kahlua: "coffee liqueur",
  "peach schnapps": "peach liqueur",
  "peated scotch": "islay scotch whiskey",
  "peated whiskey": "islay scotch whiskey",
  peychauds: "peychauds bitters",
  "red vermouth": "sweet vermouth",
  "reposado tequila": "tequila reposado",
  "rich simple syrup": "simple syrup",
  rye: "rye whiskey",
  "silver rum": "light rum",
  "silver tequila": "tequila blanco",
  "single malt scotch": "scotch whiskey",
  "smoky scotch": "islay scotch whiskey",
  "soda water": "club soda",
  "sparkling water": "club soda",
  "sugar syrup": "simple syrup",
  "white creme de cacao": "crème de cacao (white)",
  "white rum": "light rum",
  "white tequila": "tequila blanco",
};

// Words whose types make different drinks, so the agent has to ask.
export const unclearWords: Record<string, string[]> = {
  vermouth: ["sweet vermouth", "dry vermouth", "vermouth bianco"],
};

// The rest is for the filters of a search: what a drink must include or leave
// out. There, a word covers every ingredient with that word in its name, so
// "rum" also covers overproof and coconut rum, and "pineapple" the juice.

const almonds = ["almond extract", "amaretto", "amaro lazzaroni", "mad waffle orgeat", "orgeat syrup"];
const nuts = [
  ...almonds,
  "almond bitters",
  "black walnut bitters",
  "hazelnut brandy",
  "hazelnut liqueur",
  "macadamia nut liqueur",
  "pecan bitters",
  "pistachio cream liqueur",
  "truffles on the rocks sweet potato & pecan syrup",
  "walnut liqueur",
];

// Types whose names don't say so, and groups that no ingredient is named after.
export const filterWords: Record<string, string[]> = {
  almond: almonds,
  beer: ["grapefruit radler", "stout"],
  chocolate: ["crème de cacao (dark)", "crème de cacao (white)"],
  citrus: [
    "lemon",
    "lemon juice",
    "lime",
    "lime juice",
    "grapefruit",
    "grapefruit juice",
    "orange",
    "orange juice",
    "blood orange juice",
    "tangerine juice",
    "yuzu juice",
  ],
  coffee: ["espresso", "espresso foam"],
  dairy: [
    "banana milk",
    "batter",
    "blue cream",
    "butter",
    "chartreuse whipped cream",
    "chocolate ice cream",
    "coffee cream",
    "cream",
    "cream liqueur",
    "cream syrup",
    "evaporated milk",
    "fee brothers browned butter fat wash",
    "greek yogurt",
    "greek yogurt syrup",
    "hot chocolate",
    "ice cream",
    "irish cream",
    "kefir whey",
    "milk",
    "milk syrup",
    "pistachio cream liqueur",
    "salted cream",
    "sweetened condensed milk",
    "tiger's milk batter",
    "toasted oat cream",
    "tom & jerry batter",
  ],
  nut: nuts,
  rum: ["rhum agricole"],
  sherry: ["fino", "oloroso", "pedro ximénez"],
  "tree nut": nuts,
  wine: ["champagne", "lambrusco", "prosecco", "sauternes"],
};

// Names that have the word, but are something else.
export const otherThings: Record<string, string[]> = {
  beer: ["ginger beer", "root beer", "root beer extract", "spruce beer soda extract"],
  cherry: ["cherry tomato"],
  cream: ["cream of coconut", "cream sherry", "cream soda", "cream soda grog concentrate"],
  milk: ["coconut milk", "oat milk"],
  orange: ["orange bell pepper juice"],
  pepper: ["dr pepper", "green bell pepper juice", "orange bell pepper juice", "red bell pepper juice", "red bell pepper purée", "yellow bell pepper juice"],
  scotch: ["scotch bonnet simple syrup"],
};

// What also has to go when an ingredient is left out, because it is made with it.
export const madeWith: Record<string, string[]> = {
  "egg white": ["egg", "tom & jerry batter"],
  "egg yolk": ["egg", "tom & jerry batter"],
};

// Ignores case, accents, punctuation, "fresh", and the spelling of whiskey.
export function toWord(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’.]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}#&]+/gu, " ")
    .trim()
    .replace(/^fresh(ly squeezed)? /, "")
    .replace(/\bwhisky\b/g, "whiskey");
}
