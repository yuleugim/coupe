import { toWord } from "../../worker/ingredientWords.ts";

// What an ingredient does in a drink, to find similar ones. Ingredients of one
// kind can nearly stand in for each other, such as bourbon and rye. Kinds with
// the same role change the drink more, such as gin and bourbon.
type Role =
  | "bitter"
  | "bitters"
  | "bubbles"
  | "coffee"
  | "creamy"
  | "fruit"
  | "herb"
  | "liqueur"
  | "savory"
  | "sour"
  | "spice"
  | "spirit"
  | "sweet"
  | "wine";

export interface IngredientKind {
  role: Role;
  kind: string;
}

// The first match counts, so narrow patterns come before broad ones, such as
// orange bitters before orange. Names are in the form that `toWord` returns.
const kinds: [Role, string, RegExp][] = [
  ["bitters", "bitters", /\b(bitters|bittahs|tincture|extract|essence|orange flower water|rose water|saline solution|salt)\b/],
  ["spice", "heat", /\b(hot sauce|sriracha|tabasco|horseradish|chilli|chili flakes|jalapeno|serrano|habanero|wasabi)\b|^pepper$/],
  ["sweet", "almond", /\b(orgeat|amaretto|amaro lazzaroni|almond)\b/],
  ["liqueur", "orange liqueur", /\b(triple sec|curacao|grand marnier)\b/],
  ["bitter", "red bitter", /\b(campari|aperol|cappelletti|gran classico|bianco bitter|bitter aperitif)\b/],
  ["bitter", "amaro", /\b(amaro|cynar|fernet|jagermeister|malort|china china|gentian|underberg|pelinkovac)\b/],
  ["wine", "sweet vermouth", /\b(sweet vermouth|punt e mes)\b/],
  ["wine", "aperitif wine", /\b(vermouth|lillet|cocchi|quinquina|americano)\b/],
  ["wine", "fortified wine", /\b(sherry|fino|oloroso|pedro ximenez|madeira|port|pineau)\b/],
  ["bubbles", "sparkling wine", /\b(champagne|prosecco|lambrusco|sparkling (wine|rose))\b/],
  ["bubbles", "ginger beer", /\bginger (beer|ale)\b/],
  ["bubbles", "beer", /^beer$|\b(stout|radler)\b/],
  ["bubbles", "soda", /\b(soda|tonic|cola|root beer|dr pepper|mountain dew)\b/],
  ["wine", "wine", /\b(wine|sake|sauternes)\b/],
  ["sour", "sour", /^(lemon|lime|yuzu|calamansi)( juice| puree)?$|\b(acid|verjus)\b/],
  ["creamy", "egg", /^egg\b|\baquafaba\b/],
  ["creamy", "coconut", /\bcoconut (cream|mix|milk)\b|\bcream of coconut\b/],
  ["coffee", "coffee", /\b(coffee|espresso)\b/],
  ["liqueur", "chocolate", /\bcacao\b/],
  ["liqueur", "herbal liqueur", /\b(chartreuse|benedictine|genepy|strega|galliano|drambuie|licor 43|becherovka|kummel|menthe)\b/],
  ["liqueur", "anise", /\b(absinthe|pastis|sambuca|herbstura)\b/],
  ["liqueur", "cherry", /\b(maraschino|kirsch|cherry (liqueur|brandy))\b/],
  ["creamy", "cream liqueur", /\bcream liqueur\b|\birish cream\b/],
  ["sweet", "spiced sweetener", /\b(falernum|allspice dram|(cinnamon|ginger|chai|masala) syrup)\b/],
  ["liqueur", "fruit liqueur", /\b(liqueur|creme de|schnapps|sloe gin|swedish punsch|limoncello|pimms|umeshu)\b/],
  // Smoke sets these two apart from the rest of their family.
  ["spirit", "mezcal", /\b(mezcal|raicilla|sotol)\b/],
  ["spirit", "smoky whiskey", /\bislay\b/],
  ["spirit", "tequila", /\btequila\b/],
  ["spirit", "gin", /\b(gin|genever|aquavit)\b/],
  ["spirit", "rum", /\b(rum|rhum|cachaca|arrack)\b/],
  ["spirit", "whiskey", /\b(whiskey|bourbon)\b/],
  ["spirit", "brandy", /\b(brandy|cognac|pisco|grappa)\b/],
  ["spirit", "vodka", /\b(vodka|shochu|soju|baijiu)\b/],
  ["creamy", "dairy", /^(cream|milk|butter|ice cream)$|\b(milk|yogurt|batter)\b/],
  ["sweet", "sweetener", /^(sugar|honey|molasses)$|\b(simple|demerara|agave|honey|maple|cane|vanilla|molasses) syrup\b/],
  ["sweet", "fruit syrup", /\b(syrup|grenadine|cordial|shrub|fassionola|mix|marmalade|jam)\b/],
  ["savory", "savory", /\b(tomato|clamato|brine|olive|soy sauce|fish sauce|worcestershire sauce|bell pepper|celery|carrot juice)\b/],
  ["fruit", "citrus", /\b(orange|grapefruit|tangerine)\b/],
  ["fruit", "tropical fruit", /\b(pineapple|passionfruit|mango|guava|papaya|banana|soursop|coconut water|tepache)\b/],
  ["fruit", "berries", /\w*(berry|berries)$|\bcranberry juice\b/],
  ["fruit", "fruit", /\b(apple|pear|peach|grapes?|kiwi|cider|juice|puree)\b/],
  ["herb", "tea", /\b(tea|matcha)\b/],
  ["herb", "herb", /\b(mint|basil|rosemary|sage|cilantro|thyme|shiso|cucumber|leaf|leaves)\b/],
  ["spice", "spice", /^(cinnamon|nutmeg|clove|star anise|cardamom pods|ginger)$|\bspices\b/],
];

// Undefined for an ingredient that is like no other, such as xanthan gum.
export function findKind(normalizedName: string): IngredientKind | undefined {
  const word = toWord(normalizedName);
  // Without its alcohol, it is no spirit or bitter liqueur.
  if (/\bnon alcoholic\b/.test(word)) return undefined;
  const found = kinds.find(([, , pattern]) => pattern.test(word));
  return found && { role: found[0], kind: found[1] };
}

// How much an ingredient shapes a drink. Those not listed count as 1.
const roleWeights: Partial<Record<Role, number>> = {
  spirit: 1.3,
  bitters: 0.35,
  herb: 0.6,
};

export const getRoleWeight = (role: Role | undefined) => (role && roleWeights[role]) ?? 1;
