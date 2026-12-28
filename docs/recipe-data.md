# Recipe data

Coupe has 3,182 recipes and 733 ingredients. They started as a copy of two open collections in December 2026: 800 recipes from [Bar Assistant](https://github.com/bar-assistant/data/tree/v5/data/cocktails) and 2,382 from [Indexotica](https://github.com/sboudrias/cocktails). Coupe now keeps its own version. Changes in the collections never arrive by themselves; see [Changes in the sources](#changes-in-the-sources).

## Files

Edit the files in `data/`. `npm run build:data` builds what the app reads from them into `src/data/`, which Git ignores.

| File in `data` | Contents |
| --- | --- |
| `recipes/<id>.json` | One recipe |
| `ingredients.json` | Every ingredient a recipe may use, with the names that count as it |
| `ingredient-recipes.json` | How to make 20 ingredients at home instead of buying them |
| `no-original-steps.json` | The Indexotica recipes whose original doesn't say how to make the drink. The build refuses steps for them that nobody checked |
| `sources.json` | The two collections: their licenses, credits, and the commits Coupe copied and last reviewed |
| `source-review.json` | Which recipe collections were reviewed, and whether their terms allow using them |
| `bar-assistant-LICENSE.txt` | Bar Assistant's license, which has to stay with its recipes |

## Commands

| Command | What it does |
| --- | --- |
| `npm run build:data` | Checks the files, builds the app's data, and lists which recipes and ingredients changed since the last build. After a mistake it names the file and changes nothing |
| `npm run validate:cocktails` | Builds, then checks the result: credits, licenses, and ranking examples |
| `npm run check:upstream` | Lists what changed in the two collections. Needs Git |

`npm run dev`, `npm test`, and `npm run build` build the data first, in about a second. While `npm run dev` runs, saving a file in `data/` updates the page.

## Edit a recipe

The file is the only place to change a recipe. Its name is the recipe's id, which links, favorites, ratings, and notes use, so **don't rename a file**. The recipe's name inside it can change. If a file must be renamed after all, add a rule for its old address to `public/_redirects`, and change the id in `recipe_marks` and `agent_changes` in the live database.

```json
{
  "name": "Example Sour",
  "ingredients": [
    { "name": "Gin", "amount": 60, "unit": "ml" },
    { "name": "Triple Sec", "variant": "Cointreau", "amount": 15, "unit": "ml", "optional": true }
  ],
  "method": "Shake",
  "steps": ["Shake with ice.", "Strain into a rocks glass over ice."],
  "glass": "Lowball",
  "ice": "cubes",
  "garnish": "Lemon wedge",
  "source": { "id": "bar-assistant-data", "file": "data/cocktails/example-sour/data.json" },
  "changedByCoupe": "2026-12-26"
}
```

Leave out a field that has nothing to say. Only `name`, `ingredients`, `steps`, and `source` are required, and `steps` can be left out when `references` has a video. The page then says "Watch video for steps". Do that rather than making up steps from the method and glass: the build refuses steps that weren't checked with the recipe's book, video, or website.

| Field | Meaning |
| --- | --- |
| `version`, `versionOf`, `sameAs` | For a drink with several recipes. See [Versions of a drink](#versions-of-a-drink) |
| `description` | Text above the recipe. `\n\n` starts a paragraph |
| `method` | Shake, Stir, Build, Blend, Flash blend, Swizzle, Muddle, Layer, Throw, Freeze, or Carbonate. Use Flash blend when the source says so, or when it blends for about 10 seconds or less, Blend for a slush machine, and Throw for a drink that is rolled. A new one also needs an icon in `src/components/RecipeIcon.tsx` |
| `glass` | A glass from `glassIcons` in `src/components/RecipeIcon.tsx`. Without one, nothing is drawn |
| `ice` | Ice in the finished drink, for the drawing: `cubes`, `large`, `crushed`, or `blended`. Ice that is only for shaking or stirring doesn't count |
| `servedOn` | Used instead of `ice` by Indexotica recipes, and shown as text: "Up, without ice" (shown as "Up"), "Warm" for a hot drink, "Over ice cubes", "Over one large ice cube", "Over crushed ice", or "Blended with ice" (shown as "Blended") |
| `servings` | How many drinks the amounts make, when it is more than one |
| `garnish` | "None" when the recipe says so. Left out when it doesn't say |
| `tastingNotes` | Only notes that someone gave. The build [estimates the rest](#tasting-notes) |
| `tags` | Other labels from the source. The site doesn't show them, but "IBA Cocktail" and "Classic" decide which recipes search engines may list |
| `attributions` | Who made the drink: `role` and `name`, with optional `location` and `url` |
| `references` | Where it was published: `type` and `title`, with optional `detail` and `url` |
| `source` | The collection and the file it was copied from. A book's wording isn't copied, so Coupe writes the steps: `generatedSteps` marks steps made from the method and glass, which need `checkedWith` ("Book" or "Video") to say which of the `references` someone checked them with, `rewrittenSteps` marks steps written from the original instructions, and `sourcedSteps` marks steps written from the recipe's video, web page, or book. The recipe page says which |
| `changedByCoupe` | The day Coupe last changed what it copied, as `2026-12-26`. The recipe page shows it with a link to the file's history on GitHub, and agents get the date |

**Set `changedByCoupe` to today's date** whenever you change what a recipe says, and describe the change in the commit message, which the history shows. Don't set it when you only copy a newer value from the source, because the recipe then says what its source says. Indexotica's license asks for a notice that a recipe was modified, with a date.

### Ingredients in a recipe

| Field | Meaning |
| --- | --- |
| `name` | Written as in `data/ingredients.json` |
| `variant` | The [type or brand](#ingredients) this recipe asks for. Shown as "Recipe specifies Cointreau" |
| `sourceName` | What the source calls it, when that is only another name for the same product. Not shown |
| `amount`, `unit` | Both, or neither when the recipe gives no amount. Soda that fills up the glass has none, and the `note` "To top" |
| `optional` | `true` when the drink works without it |
| `note` | Shown with the ingredient, such as "Muddled" |
| `substitutes` | What else works in this recipe |
| `aliases` | More names that a search finds this recipe by. Rarely needed: `variant` and `sourceName` already count |

### Versions of a drink

When several sources have a recipe for the same drink, each keeps its own file and follows its own source. The site shows them as one drink, with the others under **Other versions**.

- `version` tells them apart, such as "Smuggler's Cove". Every version needs one, the first too, and no two versions of a drink can have the same. Add what else sets it apart in parentheses: "Make and Drink (Beginner)".
- `versionOf` is the id of the drink's first recipe. The first recipe itself has none.
- `sameAs` is for a recipe that is a copy of another. Its address and what people saved about it still work, but nothing lists it.
- Different drinks that share a name have a `version` without `versionOf`, so their cards can be told apart.

A recipe is only worth adding as a version when it really differs: it adds, leaves out, or swaps an ingredient, or at least 15% of the drink is something else. Rinses, seasoning, garnishes, and another style of the same spirit don't count. In December 2026, 264 of the 562 Indexotica recipes that were first left out for their name came back by this rule.

### Add or remove a recipe

To add one, create a file whose name is a new id, in lowercase letters, digits, and hyphens. When another recipe already has the name, put the source at the end, such as `wray-and-ting-smugglers-cove`. Its `source` must be in `data/sources.json`, so a recipe from somewhere else needs an entry there first, and a check that its license allows it. Removing a file breaks links to the recipe and hides what people saved about it.

## Ingredients

`data/ingredients.json` lists every ingredient once. The build rejects a name that isn't in it, which catches misspellings, and an entry that no recipe uses.

- `formerNames` are types and brands that count as the ingredient, such as Cointreau for Triple Sec. A recipe can't use one as a `name`, only as a `variant`. Bars saved with one keep showing it, so don't remove names.
- `otherNames` are names for the very same product that the build can't recognize by itself, such as "Orange blossom water" for Orange Flower Water. A recipe can only use one as a `sourceName`. Differences in spelling, plurals, and word order are recognized without a list.
- Brands that are products of their own, such as Campari, Bénédictine, Chartreuse, and each amaro, stay ingredients. Merging them would suggest drinks that people can't really make. Alcohol-free versions never merge with the real spirit.

To rename or merge an ingredient, change it here and in every recipe that uses it. Add the old name to `formerNames`, so saved bars keep working.

## Tasting notes

Every recipe has up to three tasting notes, or more when its file gives more. There are 14: Citrusy, Fruity, Tropical, Sweet, Bitter, Herbal, Spicy, Smoky, Floral, Nutty, Creamy, Coffee, Savory, and Boozy.

- **In the file:** 513 recipes have notes from Bar Assistant. Notes in the file always stay and come first.
- **Estimated:** `scripts/tasting-notes.cjs` works out the rest from what is in the drink and how much of it, and marks them `estimated`. The site doesn't say which notes are estimated.
- **Sweet** depends on how much of the drink is sugar, less what its citrus and bitter ingredients balance, so a normal sour isn't Sweet. **Boozy** means nearly all spirits, with next to nothing to lengthen them.
- **How good they are:** where the file gives at least two notes, about three in four estimated notes are among them. This is a rough guide, because the given notes are uneven, and it can't check Boozy.
- **To change the estimates:** edit the lists of ingredients or the thresholds in the script. A new ingredient gets its notes from the words in its name; if those mislead, add it to `exceptions`. A new note also needs a color in `src/styles.css` and its name in `src/lib/tastingNotes.ts`, which tests check.

## IBA cocktails

89 recipes have the tag "IBA Cocktail", a category such as The Unforgettables, and a link to the International Bartenders Association. Coupe credits the IBA with that link, under **References**. Where the IBA removed a page, the reference has no `url`.

## Ingredients to make at home

A recipe shows how to make an ingredient under its name, when that is simple. This doesn't change which cocktails count as ready to make. To add or change one, edit `data/ingredient-recipes.json`.

- `ingredient` is the ingredient's name in lowercase. `summary` is the recipe in one sentence. `parts` and `steps` are both empty when the summary says everything.
- **No storage times:** Coupe doesn't say how long an ingredient keeps. `npm run validate:cocktails` rejects a recipe that does.
- **Wording:** Bar Assistant's and books' wording is not copied, only the amounts.
- **Ratios:** plain syrups leave the ratio to the person, with 1:1 and 2:1 as examples. Agents get the same for simple syrup, from `worker/simpleSyrup.ts`.
- **Left out on purpose:** anything that infuses alcohol, such as falernum and allspice dram.

AI agents don't get these recipes. They only get instructions for simple syrup; see [AI agents](agents.md#tools).

## Changes in the sources

`npm run check:upstream` compares each collection's newest commit with `reviewedUpTo` in `data/sources.json`. It lists changed recipes that Coupe has, with the old and new values, and new, moved, and removed ones. It also says when a license changed. It never edits `data/`.

1. Copy what is worth having into the recipe files by hand, and translate it to Coupe's names. Don't copy a book's wording. If a new recipe's original doesn't say how to make the drink, add its id to `data/no-original-steps.json`. Keep what Coupe changed or filled in on purpose, such as a glass or ice.
2. Set `reviewedUpTo` to the commit that the command printed, so the same changes aren't listed again. If a new recipe is still waiting for a decision, open a GitHub issue that links to it first, because it won't be listed again either. Leave `forkedFrom` as it is.

## Credits and licenses

Bar Assistant's data is under the MIT license. Indexotica's is under the AGPL-3.0, which is why all of Coupe is too. Keep:

- `LICENSE`, which is also Indexotica's license;
- the [Bar Assistant MIT license](https://github.com/bar-assistant/data/blob/v5/LICENSE) in `data/bar-assistant-LICENSE.txt`, including the copyright and permission notice;
- the licenses and credits in `data/sources.json`, and each recipe's `source`, `attributions`, `references`, and `changedByCoupe`;
- the source review in `data/source-review.json`;
- `VITE_SOURCE_CODE_URL` in the live site's build, so Coupe links to its own code.

The copy itself changed some things that `changedByCoupe` doesn't mark: ingredients were matched to Coupe's names, steps were written for recipes from books, and missing glasses and ice were filled in.

Images are left out. Bar Assistant's descriptions are included, and many come from the page each recipe references. Mixel's proprietary recipes, descriptions, and images were not copied.
