// How people name what they have, and which of Coupe's ingredients that covers.
// Broad words cover the common types that recipes name, not flavored or unusual
// ones. Only agents use this list: on the site, people pick exact ingredients.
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
    "cointreau",
    "dry curaçao",
    "orange curaçao",
    "grand marnier",
  ],
  curacao: ["orange curaçao", "dry curaçao"],
  "sparkling wine": ["sparkling wine", "champagne", "prosecco"],
  lemon: ["lemon", "lemon juice"],
  lime: ["lime", "lime juice"],
  sugar: ["sugar", "simple syrup"],
  bitters: ["bitters", "angostura aromatic bitters"],
  egg: ["egg", "egg white", "egg yolk"],
};

// Other names for one ingredient, where the catalog has no alias.
export const otherNames: Record<string, string> = {
  angostura: "angostura aromatic bitters",
  "anejo tequila": "tequila",
  applejack: "apple brandy",
  "blanco tequila": "tequila blanco",
  bourbon: "bourbon whiskey",
  coke: "cola",
  "heavy cream": "cream",
  kahlua: "coffee liqueur",
  "red vermouth": "sweet vermouth",
  "reposado tequila": "tequila reposado",
  rye: "rye whiskey",
  "silver rum": "light rum",
  "silver tequila": "tequila blanco",
  "soda water": "club soda",
  "sparkling water": "club soda",
  "sugar syrup": "simple syrup",
  "white rum": "light rum",
  "white tequila": "tequila blanco",
};

// Words whose types make different drinks, so the agent has to ask.
export const unclearWords: Record<string, string[]> = {
  vermouth: ["sweet vermouth", "dry vermouth", "vermouth bianco"],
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
