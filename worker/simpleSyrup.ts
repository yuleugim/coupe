export interface MakeFirst {
  item: string;
  from: string;
  how: string;
}

// Someone who has only sugar has to turn it into syrup before making the drink.
export const makeSimpleSyrup: MakeFirst = {
  item: "simple syrup",
  from: "sugar",
  how: "Stir sugar and water at your desired ratio, such as 1:1 or 2:1, over low heat until the sugar dissolves. Let it cool before using it. Measure the syrup, not dry sugar, for the recipe's amount.",
};
