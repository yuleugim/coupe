// How ingredient names are written on the site: "Light rum", as in a sentence.
// The sources mix "Light Rum" with "Lime juice". Only what is shown changes: the
// catalog, saved bars, shopping lists, and what agents get keep their names.

// Everyday words, which need no capital after the first word. Others keep
// theirs, because they can be the name of a place, a person, or a brand.
const everydayWords = new Set(
  `acid agave air aloe aperitivo apple apricot balsamic basil base batter bay berry bianco bitter
  bitters black blanco blood blue brandy brine brown butter cacao candied champagne cherry chili
  chilli cider cinnamon citric citrus clarified coconut coffee concentrate cordial cream cucumber
  chocolate curaçao curry dark dry egg extract fat flower foam gastrique gin ginger gold grapefruit green
  grounds gum habanero hibiscus honey iced infused juice lactic leaf lemongrass light lime liqueur
  lychee malic mango margarita mix molasses navy orange overproof papaya peach pear pepper pineapple
  plum pomegranate port powder pulp pure purée puree raspberry red reposado rhubarb rose rum sauce
  sec seed sherry shiso shrub simple soda solution sorbet spiced spices sour spent strawberry
  strength sugar sweet syrup tamarind tea toasted tonic vanilla vermouth vinegar violette vodka
  walnut water whiskey whisky white wine yellow yogurt granita grog habenero ink lemonade lilikoi vera wasabi magnesium aloe amour boba`
    .split(/\s+/),
);

// Products and house mixes, whose names stay whole.
const productNames = [
  "Amaro ", "Aperitivo ", "Bergerac", "BG Reynolds", "Bigallet", "Bitter Truth", "Bittercube",
  "Bittermens", "Cocchi", "Coola Culla", "Death & Co", "Don's", "Donn's", "Dr Pepper", "Dupont",
  "Elixir", "Empress", "Fee ", "Firewater", "Giffard", "Gorilla", "Gran Classico", "Grand Marnier",
  "Green Chartreuse", "Guarana", "Jack Daniel's", "Jasper's", "Lillet", "Macvin", "Miracle Mile",
  "Mixing Up Tiki", "Mountain Dew", "Pajarote", "Pathfinder", "Pendennis", "Pineau", "Punt e Mes",
  "Scarlet Glow", "Seedlip", "Southern Comfort", "Tiger's", "Tiki-Ti", "Tresmontaine",
  "Truffles On The Rocks", "Wilderton", "Xila", "Yellow Chartreuse", "Zero to Hero",
];

export function toShownName(name: string): string {
  if (productNames.some((product) => name.startsWith(product))) return name;
  return name.replace(/([\s(-])(\p{Lu}\p{L}*)/gu, (match, before: string, word: string) => {
    const lowercase = word.toLowerCase();
    return everydayWords.has(lowercase) ? before + lowercase : match;
  });
}
