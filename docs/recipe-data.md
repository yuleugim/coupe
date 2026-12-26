# Recipe data

Coupe has 2,918 recipes and 719 ingredients: 800 recipes from [Bar Assistant](https://github.com/bar-assistant/data/tree/v5/data/cocktails) and 2,118 from [Indexotica](https://github.com/sboudrias/cocktails).

## Files

The app reads three generated files, `cocktails.json`, `ingredients.json`, and `ingredient-recipes.json`. Don't edit them by hand, because the next rebuild would overwrite the edits.

| File in `src/data` | Contents |
| --- | --- |
| `cocktails.json` | Every recipe, with its own amounts, flags, and substitutes |
| `ingredients.json` | Each ingredient once, with its aliases and search terms |
| `ingredient-recipes.json` | How to make 18 ingredients at home instead of buying them |
| `bar-assistant-source.json`, `indexotica-source.json` | The repository, branch, and commit each source is built from |
| `cocktail-source-audit.json` | Which recipe collections were reviewed, and whether their terms allow using them |
| `bar-assistant-LICENSE.txt` | Bar Assistant's license, which has to stay with its recipes |

## Commands

| Command | What it does |
| --- | --- |
| `npm run build:data` | Rebuilds the generated files from the pinned commits |
| `npm run update:data` | Moves both sources to the newest commit on their branch, and rebuilds |
| `npm run fetch:data` | Only downloads the sources |
| `npm run validate:cocktails` | Checks the generated files |

The first three need Git. `npm run build` never downloads or regenerates data.

- **Rebuilding:** the first time, `build:data` downloads the sources into the gitignored `.cache/` folder, about 22 MB on disk without images. After that it works offline. To use your own copies, run `npm run build:data -- --bar-assistant <path> --indexotica <path>` or set `BAR_ASSISTANT_DATA_DIR` and `INDEXOTICA_DATA_DIR`.
- **Updating:** `update:data` lists the recipes, ingredients, and substitutes that changed, validates the new files, and then replaces the old ones. It stops without changing anything if `src/data` has uncommitted changes, validation fails, or a source's license has changed.

After an update, read the report and `git diff`, run `npm test`, and then commit or discard the changes. Check removed ingredients in particular: anyone who saved one keeps it in their bar, but it no longer matches a recipe. Links to removed recipes stop working.

## How the two sources are combined

- Bar Assistant comes first. An Indexotica drink is left out when Coupe already has one with the same name. The comparison ignores capitals, accents, punctuation, text in parentheses, and the words "the", "cocktail", "classic", and "no". When Indexotica has several versions of a drink, one is kept.
- Indexotica often lists bottles. The builder turns each into the kind of ingredient people keep, using Indexotica's own categories and the name list in `scripts/indexotica-names.json`. The recipe still shows the bottle, as described under [Brands](#brands), and searching for the bottle finds the ingredient.
- An ingredient that matches nothing in Coupe becomes a new ingredient.
- Steps for Indexotica's book recipes, and for its recipes without any, are generated from the method, glass, and ice. The books' own wording is not copied.
- The glass and ice for a recipe's drawing are described under [Glass and ice](#glass-and-ice).
- Indexotica has no garnish field, so `scripts/indexotica-garnish.cjs` takes the garnish from the written instructions, when they name one.
- Both sources give attributions (who made a drink) and references (where it was published), which are stored apart. Only Bar Assistant has descriptions, and only Indexotica says how a drink is served and how many servings a recipe makes.

To change how a name is matched, edit `scripts/indexotica-names.json` and run `npm run build:data`.

## Glass and ice

Every Indexotica recipe has a glass and a serving style, which says what ice is in the finished drink. Bar Assistant has no field for ice, and gives no glass for 52 recipes. The build fills those in, and never replaces a glass that a source gives.

- **Glass** (`scripts/glass.cjs`): the one the steps name for the drink, such as "rocks glass" for Lowball. When they offer two, it is the first, unless the drink has ice and only the other is a glass for ice. When they name none, it is what similar recipes have: Collins for a swizzled drink, for example, or Lowball for one with a large ice cube. Without such a clue, the glass stays "Not specified" and nothing is drawn.
- **Ice** (`scripts/ice.cjs`): read from the steps, without ice that is only for shaking or stirring. When they don't say, it is the ice from the shaker if nothing strains it out, the ice that the description says is in the glass, or what drinks with that name usually have, such as crushed ice in a Mai Tai. Otherwise there is none, because no ice is better than the wrong ice. A hot drink has none either, even where Indexotica lists some; its serving style then becomes "Up, without ice", like that of Indexotica's other hot drinks.
- **Checked by a person** (`scripts/checked-ice.json`): the ice for recipes whose data was unclear, by recipe id, with `null` for no ice. It comes before everything above.
- **Deduced values aren't marked** in `cocktails.json`, on the site, or for agents. Tests check that at least 7 in 10 similar recipes agree with each deduction, except ice from the shaker or the description.

To change either, edit the lists in the script and run `npm run build:data`.

## IBA cocktails

Bar Assistant tags 89 recipes "IBA Cocktail", with a category such as The Unforgettables and a link to the International Bartenders Association. Coupe credits the IBA with that link, under **References**. It doesn't show the tag or the categories, but search pages depend on the tag, so keep it in the data.

`scripts/iba-pages.json` corrects links that no longer open. `movedPages` has the new address of a page that moved, and `removedPages` lists pages that are gone, whose recipes credit the IBA without a link. To change one, edit the file and run `npm run build:data`.

## Brands

A brand that is a version of a common ingredient is listed as that ingredient, so any version counts as having it. The brand stays on the recipe as the ingredient's `variant`, which the site shows as "Recipe specifies Cointreau" and agents get as `recipe_specifies`. Steps keep the source's wording.

- `scripts/ingredient-merges.json` lists which names become which ingredient, for both sources. To merge or rename an ingredient, edit it and run `npm run build:data`.
- The rule for "Recipe specifies": anything that is a type or a brand of the ingredient gets it, such as Pinot Noir for red wine. Only a name for the very same thing doesn't, such as "Passion fruit syrup" for Passionfruit syrup or "Orange blossom water" for Orange Flower Water. The recipe keeps it as `sourceName`, which neither the site nor agents show. The build recognizes differences in spelling, plurals, and word order by itself. Other names for one product, such as "Angostura bitters", are listed in `scripts/ingredient-other-names.json`.
- Brands that are products of their own, such as Campari, Bénédictine, Chartreuse, and each amaro, stay ingredients. Merging them would suggest drinks that people can't really make. Alcohol-free versions never merge with the real spirit.
- `ingredients.json` keeps the replaced names as `formerNames`. Bars saved with one keep showing it and it counts as the ingredient, so don't remove names from the list.

## Tasting notes

Every recipe has up to three tasting notes, or more when its source gives more. There are 14: Citrusy, Fruity, Tropical, Sweet, Bitter, Herbal, Spicy, Smoky, Floral, Nutty, Creamy, Coffee, Savory, and Boozy. `scripts/tasting-notes.cjs` adds them when the data is built.

- **From the source:** 513 Bar Assistant recipes have tags that are tasting notes. The build moves those from `tags` to `tastingNotes`, under one name each: "Smokey" becomes Smoky, "Sour" becomes Citrusy. Indexotica has none.
- **Estimated:** the rest come from what is in the drink and how much of it, and have `estimated` set to `true`. The source's notes always stay and come first. The site doesn't say which notes are estimated.
- **Sweet** depends on how much of the drink is sugar, less what its citrus and bitter ingredients balance, so a normal sour isn't Sweet. **Boozy** means nearly all spirits, with next to nothing to lengthen them.
- **How good they are:** where the source gives at least two notes, about three in four estimated notes are among them. This is a rough guide, because the source is uneven, and it can't check Boozy.
- **To change them:** edit the lists of ingredients or the thresholds in the script and run `npm run build:data`. A new ingredient gets its notes from the words in its name; if those mislead, add it to `exceptions`. A new note also needs a color in `src/styles.css` and its name in `src/lib/tastingNotes.ts`, which tests check.

## Ingredients to make at home

A recipe shows how to make an ingredient under its name, when that is simple. This doesn't change which cocktails count as ready to make.

- **To add or change one:** edit `scripts/homemade-ingredients.json` and run `npm run build:data`. The key is the ingredient's normalized name. The build stops if Coupe has no such ingredient, so renaming one means renaming it here too.
- **Where a recipe comes from:** `from` is `indexotica`, `bar-assistant`, or `coupe` for the ones written for Coupe. For the first two, `record` names the source's file, and amounts come from there unless the entry gives its own. Steps come from Indexotica unless the recipe is from a book or the entry gives its own. Bar Assistant's wording is never copied, because it doesn't say where it is from.
- **No storage times:** Coupe doesn't say how long an ingredient keeps. `npm run validate:cocktails` rejects a recipe that does, so when a source's steps give a time, write the steps in the entry.
- **Ratios:** plain syrups leave the ratio to the person, with 1:1 and 2:1 as examples. Agents get the same for simple syrup, from `worker/simpleSyrup.ts`.
- **Left out on purpose:** anything that infuses alcohol, such as falernum and allspice dram.

AI agents don't get these recipes. They only get instructions for simple syrup; see [AI agents](agents.md#tools).

## Credits and licenses

Bar Assistant's data is under the MIT license. Indexotica's is under the AGPL-3.0, which is why all of Coupe is too. Keep:

- `LICENSE`, which is also Indexotica's license;
- the [Bar Assistant MIT license](https://github.com/bar-assistant/data/blob/v5/LICENSE) in `src/data/bar-assistant-LICENSE.txt`, including the copyright and permission notice;
- the source list, and each recipe's source link, attributions, references, and reuse note, in `src/data/cocktails.json`;
- the source review in `src/data/cocktail-source-audit.json`;
- `VITE_SOURCE_CODE_URL` in the live site's build, so Coupe links to its own code.

Images are left out. Bar Assistant's descriptions are included, and many come from the page each recipe references. Mixel's proprietary recipes, descriptions, and images were not copied.
