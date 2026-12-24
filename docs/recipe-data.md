# Recipe data

Coupe has 2,918 recipes and 739 ingredients: 800 recipes from [Bar Assistant](https://github.com/bar-assistant/data/tree/v5/data/cocktails) and 2,118 from [Indexotica](https://github.com/sboudrias/cocktails).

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
- Indexotica has no garnish field. `scripts/indexotica-garnish.cjs` takes only the garnish from the written instructions. It is missing when a recipe has no instructions or they don't name one.
- Both sources give attributions (who made a drink) and references (where it was published), which are stored apart. Only Bar Assistant has descriptions, and only Indexotica says how a drink is served and how many servings a recipe makes.

To change how a name is matched, edit `scripts/indexotica-names.json` and run `npm run build:data`.

## Brands

A brand that is a version of a common ingredient is listed as that ingredient, so any version counts as having it. The brand stays on the recipe as the ingredient's `variant`, which the site shows as "Recipe specifies Cointreau" and agents get as `recipe_specifies`. Steps keep the source's wording.

- `scripts/ingredient-merges.json` lists which names become which ingredient, for both sources. To merge or rename an ingredient, edit it and run `npm run build:data`.
- Brands that are products of their own, such as Campari, Bénédictine, Chartreuse, and each amaro, stay ingredients. Merging them would suggest drinks that people can't really make. Alcohol-free versions never merge with the real spirit.
- `ingredients.json` keeps the replaced names as `formerNames`. Bars saved with one keep showing it and it counts as the ingredient, so don't remove names from the list.

## Ingredients to make at home

A recipe shows how to make an ingredient under its name, for ingredients that are simple to make instead of buying. This doesn't change which cocktails count as ready to make.

- **To add or change one:** edit `scripts/homemade-ingredients.json` and run `npm run build:data`. The key is the ingredient's normalized name. The build stops if Coupe has no such ingredient, so renaming one means renaming it here too.
- **Where a recipe comes from:** `from` is `indexotica`, `bar-assistant`, or `coupe` for the ones written for Coupe. For the first two, `record` names the source's file, and amounts come from there unless the entry gives its own. Steps come from Indexotica unless the recipe is from a book or the entry gives its own. Bar Assistant's wording is never copied, because it doesn't say where it is from.
- **No storage times:** Coupe doesn't say how long an ingredient keeps. `npm run validate:cocktails` rejects a recipe that does, so when a source's steps give a time, write the steps in the entry.
- **Strength:** in a summary, `{strength}` becomes the proportions a drink asks for, such as "66 brix". `richer` does the same for syrups with a full recipe, by asking for twice the sugar.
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
