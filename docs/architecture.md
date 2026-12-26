# Architecture

Why Coupe is built the way it is, and what each file does. For how to set up, change, or run something, see the other documents listed in the [README](../README.md#documentation).

Coupe saves a person's home bar and finds cocktails they can make from it. The recipes are static files. The only personal data is a bar, a shopping list, marks on recipes with ratings and notes, and a record of what AI agents changed.

## Decisions

### Data and saving

- **Static recipe catalog:** The recipes are generated from pinned commits of two open collections and imported by the frontend, so the site needs no recipe endpoint. The pages that use them load on demand, so the login page doesn't wait for them. See [Recipe data](recipe-data.md).
- **Accounts are optional:** Google, through Supabase, is the only login, and guests can use every page. Their data stays in local storage; IndexedDB would add complexity without a benefit for short lists. Pages use one `SavedData` interface for both places. See [Using Coupe without an account](accounts.md#using-coupe-without-an-account).
- **No merging of bars:** An account with saved data always wins over the browser's, and only an empty account gets a copy of it.
- **Changes go through the Worker:** The browser reads its own rows from Supabase but can't write to them. An endpoint checks each change and forwards it with the person's own login and a save key, and the database requires both. With a service-role key instead, a bug or leak in the endpoint could expose everyone's data. Copying the lists of valid ingredients and recipes into the database instead would need an update with every recipe change. See [Saving changes](accounts.md#saving-changes).
- **The shopping list is its own table:** Everything that reads `bar_ingredients`, agents included, takes each row as something the person has.
- **Ratings and notes are columns of `recipe_marks`:** The same access rules cover them, and they load with the tried and favorite marks.
- **Settings stay in the browser:** The theme and measurements are in local storage, not in the account. They work for guests, can differ between devices, and are there before the page first draws.

### Matching

- **Order:** Ready-to-make cocktails come first, then those that use something from the bar, then the rest. Within each group, the fewest missing required ingredients come first, then the most used from the bar, then the name and id. Optional ingredients and garnishes are reported but never block a match.
- **Aliases and substitutes:** Aliases come from `ingredients.json` and apply everywhere. Substitutes come from a recipe and apply only to it.
- **Water and ice:** Everyone is assumed to have them, so they are never missing and can't be added to a bar. Recipes still list them. Soda water, coconut water, and the like are ordinary ingredients.
- **Homemade ingredients don't affect matching:** Few people make an ingredient for a single drink. Once made, it goes in the bar like a bought one. See [Ingredients to make at home](recipe-data.md#ingredients-to-make-at-home).
- **What to get next:** My bar names the three ingredients that would each make the most new cocktails ready. It uses the matching rules, substitutes included, so the numbers are what people really get. An empty bar gets no suggestions, because almost no cocktail has a single ingredient.
- **Estimated tasting notes:** No openly licensed collection of tasting notes was found, and writing them by hand would leave out new recipes. See [Tasting notes](recipe-data.md#tasting-notes).

### AI agents

- **One Worker, shared matching:** The Worker that saves changes also answers agents at `/mcp`, with the site's matching module. It searches a smaller list of recipes made by the build, because parsing the full catalog takes longer than the free plan's 10 ms per request. It uses the official MCP server package, which needs no session storage.
- **Broad words only for agents:** Words such as "rum" are resolved only for searches by agents. Loosening the site's matching would change what saved bars mean. When an agent changes a bar or a list, an unclear word is never guessed.
- **Access rules in the database:** Agents log in through Supabase's OAuth server, so Coupe stores no logins. Supabase can't limit what such a login reaches, so restrictive database policies do. They apply even if the Worker has a bug, and end access as soon as someone disconnects an agent.
- **Changes are noted by database triggers:** The Worker could miss one. See [Agents and accounts](agents.md#agents-and-accounts).

### Pages

- **The suggestions are the guests' home page:** New visitors can try the real app right away, without a separate landing page.
- **A file for every page:** The build writes each page's title, description, and text to its own file, because many AI crawlers and link previews don't run JavaScript. The Worker could make them instead, but files are free to serve and don't use up the daily requests that saves need. See [Pages](website.md#pages).
- **Recipes open in a panel over the list:** People keep their place. Cards still link to the recipe pages, for search engines and new tabs. Panels and the mixing view are steps in the browser's history, so Back closes them.
- **The list's view is in its address:** `q`, `sort`, `ready`, `favorites`, `untried`, `note`, `with`, and `without` (once for each), and `shown`. Reloading and sharing therefore keep the search and filters. Every filter that is on has to match.
- **Ingredient filters take exact names and a few groups:** recipes call for a dozen kinds of rum, so people can pick "any rum" too. A group covers what the same word covers in an [agent's search](agents.md), because both use `worker/searchFilters.ts`. A cocktail stays when what is left out is optional or has a substitute, and its card says what to do. Filtering comes before ranking, so what is left out counts neither as missing nor as something from the bar.
- **Marks show right away, and go back if saving fails:** A note is the exception. It stays in its box with a button to try again, so what someone wrote isn't lost.
- **Scroll positions are Coupe's own:** The browser scrolls before a page has loaded its content. They are kept in session storage, for one tab.
- **Amounts are converted when drawn:** The data keeps the source's amounts, and rounding never adds up. The default is each recipe's own amounts, so Coupe doesn't guess from a language or location. See [Measurements](website.md#measurements).
- **Mixing view on one page:** Nothing has to be tapped along the way, as a screen for each step would need. See [Mixing view](website.md#mixing-view).

### Running it

- **Installed app without a library:** The service worker has only two jobs. It is registered only once Coupe is installed, so visitors don't store several MB for nothing or get stuck on an old version. Offline, an account can be read but not changed, because keeping changes for later would need rules for conflicts with other devices and agents. See [Installed app](website.md#installed-app).
- **Feedback on GitHub:** A link to an issue form needs no endpoint, access token, or spam protection, and people can be answered there. The cost is that they need a GitHub account and that feedback is public. See [Feedback](website.md#feedback).
- **Errors in the Worker's own logs:** No error service gets them. Log lines hold only texts and numbers of Coupe's own, because error messages can quote what someone saved. The cost is that an unknown message has to be worked out from its place in the code. See [Monitoring](monitoring.md).

## Where things are

### Recipe data

`src/data/` has the generated catalogs and the records of their sources; see [Recipe data](recipe-data.md#files). These files in `scripts/` make them:

| File | What it does |
| --- | --- |
| `data-sources.cjs` | Lists the recipe sources and what to download from each |
| `fetch-sources.cjs` | Downloads the pinned commits into `.cache/` |
| `build-cocktails.cjs` | Generates the catalogs, with the help of the files below |
| `build-indexotica.cjs` | Converts Indexotica's recipes, leaves out drinks Coupe has, and matches bottles to ingredients. `indexotica-names.json` has the names its categories don't match |
| `indexotica-garnish.cjs` | Finds the garnish in Indexotica's written instructions |
| `merge-ingredients.cjs` | Turns brands and other names into one ingredient, from `ingredient-merges.json` and `ingredient-other-names.json` |
| `glass.cjs` | Finds the glass of a recipe whose source gives none |
| `ice.cjs` | Works out the ice in the finished drink. `checked-ice.json` has what a person checked |
| `tasting-notes.cjs` | Gives each recipe its tasting notes |
| `iba-pages.json` | Corrects links to the International Bartenders Association |
| `build-ingredient-recipes.cjs` | Generates the recipes for homemade ingredients, from `homemade-ingredients.json` and both sources |
| `update-sources.cjs` | Moves to the newest commits. `compare-catalogs.cjs` writes its report of what changed |
| `validate-cocktails.cjs` | Checks the catalogs. It repeats the matching rules in `src/lib/matching.ts`, so change them together |

`scripts/find-error.mjs` isn't about recipes: it [finds the source code](monitoring.md#errors-in-the-browser) behind an error in the logs.

### App

- `src/main.tsx` — starts the app. `src/App.tsx` has the routes.
- `src/pages/` — one file for each page. `SuggestionsPage.tsx` is also the guests' home page, and `ConnectPage.tsx` is where someone approves an agent.
- `src/serviceWorker.js` — opens the installed app offline. The build turns it into `/sw.js`.
- `src/styles.css` — all styles, with the [themes](website.md#themes) at the top. `src/fonts/` has the heading font.
- `public/` — the website icon, and the installed app's manifest and icons. The website icon repeats the Coupe glass from `RecipeIcon.tsx`; a test fails when they differ.

The parts that pages share are in `src/components/`:

| File | What it does |
| --- | --- |
| `AuthProvider.tsx` | Knows who is signed in, signs in and out, and moves a guest's data to an account |
| `SessionGate.tsx` | Waits for the session, and sends a failed sign-in to the login page |
| `Layout.tsx`, `HeaderMenu.tsx`, `Settings.tsx` | The header and footer, the menu that replaces the header's tabs on phones, and the settings in either |
| `HomeIntro.tsx` | The home page's introduction, repeated in `index.html` |
| `useSavedData.ts` | Picks the account's data or the browser's |
| `useBar.ts` | Loads and saves the bar and the shopping list, for `BarEditor.tsx` and `ShoppingList.tsx` |
| `IngredientCombobox.tsx` | The search box for ingredients |
| `NextIngredients.tsx` | What to get next, and the panel with what an ingredient unlocks |
| `useRecipeMarks.ts` | Loads and saves marks, ratings, and notes, for `RecipeMarkButtons.tsx` and `OwnNotes.tsx` |
| `SuggestionFilters.tsx` | The menu of filters, and the ones that are on |
| `PickDrink.tsx` | The buttons that pick a random cocktail |
| `RecipeCard.tsx` | A cocktail's card, on the suggestions page, in the panel of `NextIngredients.tsx`, and in `SimilarDrinks.tsx` |
| `RecipeIcon.tsx`, `GlassIce.tsx` | An icon for each preparation and glass, the glass on cards and recipe pages, and the ice in it. A test fails when the catalog has one without an icon |
| `SimilarDrinks.tsx` | The similar drinks on a recipe's page |
| `SidePanel.tsx`, `RecipePanel.tsx` | The panel itself, and the recipe in it |
| `RecipeArticle.tsx`, `RecipeBasics.tsx` | A recipe's text on its own page and in the page's file, and the part it shares with the panel |
| `ServingsControl.tsx`, `useMeasures.ts` | The number of servings, and the chosen measurements |
| `MixingView.tsx`, `useScreenAwake.ts` | The recipe in large text while making the drink, and keeping the screen on |
| `MakeYourOwn.tsx`, `TastingNotes.tsx`, `IngredientName.tsx` | How to make an ingredient, a recipe's notes, and an ingredient's name |
| `InstallButton.tsx`, `AppNotices.tsx`, `useReadOnly.ts` | Installing Coupe, saying that it is offline or has a new version, and keeping an account from being changed offline |
| `FeedbackButton.tsx`, `LicenseNotice.tsx` | The links to the feedback form and the source code |
| `ScrollPosition.tsx` | Opens pages at their top, and returns to where they were left |
| `useDropdown.ts`, `usePageTitle.ts`, `CopyText.tsx`, `ErrorMessage.tsx` | Small shared parts: menus, the page title, text to copy, and errors |

### Shared modules in `src/lib`

The Worker uses some of these too. Those must not load the recipe catalog, which is several MB.

| File | What it does |
| --- | --- |
| `recipes.ts` | Recipe types, loading the catalog, and the options of the ingredient search |
| `ingredients.ts`, `ingredientNames.ts` | The ingredient catalog with name normalization, and how names are [shown](website.md#ingredient-names) |
| `alwaysAvailable.ts` | Water and ice, from `always-available.json`, which the validation script also reads |
| `matching.ts`, `nextIngredients.ts` | Ranking and missing ingredients, and what to get next |
| `similarDrinks.ts`, `ingredientKinds.ts` | Finding [similar drinks](website.md#similar-drinks), and which ingredients are alike |
| `ingredientFilters.ts` | The ingredients and groups to filter by, and the ranking with them |
| `suggestions.ts`, `tastingNotes.ts` | Search, filters, and sorting, and the names of the tasting notes |
| `pickDrink.ts` | Which cocktail [Pick for me](website.md#pick-for-me) opens |
| `ingredientRecipes.ts` | How to make an ingredient at home |
| `measures.ts`, `servings.ts` | Metric and imperial amounts, and scaling to a number of servings |
| `recipePanel.ts`, `scrollPositions.ts` | What the browser's history keeps about a panel or the mixing view, and scroll positions |
| `savedData.ts` | One interface for a bar, a shopping list, and marks, in an account or in the browser |
| `bar.ts`, `shoppingList.ts`, `recipeMarks.ts` | An account's data |
| `guestStorage.ts`, `guestTransfer.ts` | A guest's data, and what happens to it at sign-in |
| `saveApi.ts`, `supabase.ts` | Sending changes to the save endpoint, and the Supabase client |
| `offlineCopy.ts`, `connection.ts` | The installed app's copy of an account, and whether the account can be reached |
| `install.ts`, `installed.ts`, `updates.ts` | Offering to install Coupe, whether it is, and finding a new version |
| `agents.ts`, `agentChanges.ts` | Which agents may connect, and listing and undoing what they changed |
| `pages.ts` | The site's address, and each page's title, description, and whether search engines may list it |
| `theme.ts`, `deviceSettings.ts` | The theme, and reading and saving settings in the browser |
| `reportErrors.ts`, `errorReport.ts`, `errorDetails.ts` | Sending unexpected errors, what a report may hold, and what is kept of an error |
| `visits.ts`, `visitsToken.ts` | Counting visits, when that is set up |
| `feedback.ts`, `sourceCode.ts`, `leaveSite.ts` | The addresses of the feedback form and the source code, and going to another site |

### Worker and database

| File in `worker/` | What it does |
| --- | --- |
| `index.ts` | Sends each request to the right endpoint |
| `handleRequest.ts` | The save endpoint |
| `mcp.ts` | The endpoint for AI agents and its tools |
| `findCocktails.ts`, `searchFilters.ts` | An agent's searches, similar drinks included, and the filters by tasting note and ingredient |
| `nextIngredients.ts` | What to get next, for agents |
| `readIngredients.ts`, `ingredientWords.ts`, `simpleSyrup.ts` | Reading loose wording, what each word covers, and how to make syrup |
| `savedBar.ts`, `savedShoppingList.ts`, `savedMarks.ts` | A connected agent's access to what the person saved |
| `agentRecipe.ts`, `recipeIndex.ts` | Recipes in the form agents get, and the smaller list for searches |
| `database.ts` | Sends the Worker's requests to Supabase |
| `log.ts`, `errorReports.ts`, `health.ts` | What the Worker logs, errors from the browser, and the uptime check; see [Monitoring](monitoring.md) |
| `pageFiles.tsx` | Makes a file for every page, the sitemap, `robots.txt`, and `404.html` during the build |
| `serviceWorkerFile.ts`, `siteHeaders.ts` | The service worker's files and version, and the headers of every page |
| `vitePlugins.ts` | Connects all of this to the build and to `npm run dev`, through `vite.config.ts` |

- `supabase/schema.sql` — tables, access rules, save keys, and the nightly cleanup.
- `wrangler.jsonc` — which addresses the Worker answers; see [Hosting](website.md#hosting).
