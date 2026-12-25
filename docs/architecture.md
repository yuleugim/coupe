# Architecture

## Goal

This document says why Coupe is built the way it is, and what each file does. For how to set up, change, or run something, see the other documents listed in the [README](../README.md#documentation).

Coupe is a small app for saving a personal ingredient bar and finding cocktails that can be made from it. The recipe catalog is static; user data is only the personal bar, a shopping list, recipe marks with ratings and notes, and a record of what AI agents changed.

## Decisions

- **Frontend:** Vite, React, and TypeScript. `vite.config.ts` sets up React and the tests, gives the Worker its lists of ingredients and recipes, makes the page and recipe files, and runs the save endpoint in development.
- **Recipe catalog:** `src/data/cocktails.json` and `src/data/ingredients.json` are generated from pinned commits of the Bar Assistant and Indexotica data and imported directly by the frontend. The pages that need them load on demand, so the login page does not wait for the catalog. Only AI agents get recipes from an endpoint. See [Recipe data](recipe-data.md).
- **Authentication and user data:** Google sign-in through Supabase, which is the only login. An account is optional, and nobody has to pass the login page. See [Signing in](accounts.md#signing-in). The public URL and anon key come from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; no service-role key is used by the frontend.
- **Saving:** The browser reads its own rows from Supabase but can't write to it. Changes go to an endpoint in the Cloudflare Worker (`worker/`), which accepts only ingredients and recipes in the catalogs. It forwards them with the person's own login and a save key, and the database policies require both. This was chosen over a service-role key, because a bug or leak in the endpoint can't expose or change other people's data, and over copying the lists into the database, because the copy would need updating with every recipe change. See [Saving changes](accounts.md#saving-changes).
- **AI agents:** The same Worker answers MCP requests at `/mcp`, without a login for finding cocktails. It uses the official MCP server package, which needs no session storage. It shares the matching module with the site, over a smaller list of recipes that the build makes, because parsing the full catalog takes longer than the free plan's 10 ms per request. Broad words such as "rum" are resolved only here; loosening the site's matching would change what people's saved bars mean. See [AI agents](agents.md).
- **Agents and accounts:** Agents log in through Supabase's OAuth server, so Coupe stores no logins of its own. Supabase can't limit what such a login reaches, so restrictive database policies do, and they apply even if the Worker has a bug. The policies also check that the agent is still connected, because its login would otherwise work for up to an hour after disconnecting. Agents can read ratings and notes, since they help with suggestions, but not change them. Loose words are never guessed when changing a bar or a list, only when searching. Changes are noted by database triggers rather than by the Worker, so none can be missed. See [Agents and accounts](agents.md#agents-and-accounts).
- **Without an account:** Guests' bars, shopping lists, and marks are kept in local storage. IndexedDB would add complexity without a benefit for a short list. Pages use the `SavedData` interface, so they don't need to know which place is in use. An account with saved data always wins over the browser's; only an empty account gets a copy. This avoids merging two bars. See [Using Coupe without an account](accounts.md#using-coupe-without-an-account).
- **Home page:** Guests' suggestions double as the home page, instead of a separate landing page, so new visitors can try the real app right away. Its introduction is repeated in `index.html` for search engines and AI tools that don't run JavaScript. See [Pages](website.md#pages).
- **Page files:** The build writes each page's title, description, and text to its own file, because many AI crawlers and link previews don't run JavaScript. This was chosen over building pages in the Worker, because files are free to serve and don't use up the daily requests that saves need. Only well-known recipes may be listed by search engines. See [Pages](website.md#pages) and [Search engines](website.md#search-engines).
- **Installed app:** A manifest and a small service worker of Coupe's own, without a library, because it has only two jobs. It is registered only once Coupe is installed, so visitors don't store several MB for nothing and can't get stuck on an old version. Pages come from the network first, which is slower than opening the kept one, but Coupe is updated often. Offline, an account can be read but not changed: keeping changes for later would need rules for what happens when another device or an agent changed the same thing. See [Installed app](website.md#installed-app).
- **Theme:** Kept in local storage for everyone, not in the account. It works for guests, can differ between devices, and is available before the page first draws; a database setting would arrive after the wrong theme had already shown. A small script in `index.html` sets it first, and `src/lib/theme.ts` takes over. See [Themes](website.md#themes).
- **Measurements:** Amounts are converted when a recipe is drawn, not in the recipe data, so the source's amounts are kept and rounding never adds up. The choice is kept in local storage, like the theme. The default is each recipe's own amounts, so Coupe doesn't have to guess from a language or location. See [Measurements](website.md#measurements).
- **Personal bar:** A user-specific `bar_ingredients` table in Supabase, protected by Row Level Security. The app stores normalized names and supports ingredient aliases. The data layer implements list, add, and remove; it does not implement update.
- **Shopping list:** A `shopping_items` table of its own instead of a mark on `bar_ingredients`, because everything that reads a bar, agents included, takes each row there as something the person has. It is a section of My bar that shows only when there is something on it. A recipe adds the required ingredients that are missing, in one request; what is optional isn't added. A substitute on the list that the recipe accepts counts too. What is in the bar never shows on the list. The bar still works when the list can't be loaded. AI agents can change it too, and what they add to a bar leaves it.
- **Tried and favorite recipes:** A user-specific `recipe_marks` table in Supabase, protected by Row Level Security, with one row per user and recipe. Each change saves only the mark that was clicked. The page shows the change right away and undoes it if saving fails. Cards show the marks as icon buttons whose tooltips say what a click does; the recipe panel and page label them, which also explains the icons on touch screens, where tooltips never open.
- **Ratings and notes:** Columns of `recipe_marks` instead of a table of their own, so the same access rules cover them and they load with the marks. They come up on a recipe once it is marked as tried, and stay if that is undone while there is something in them. A note saves by itself, a second after typing stops and when the box or the recipe is left, so closing the panel never loses it. If saving fails, the note stays in the box with a button to try again, while other marks go back to what was saved. A page waits for saves that are still going on before it loads the marks. Connected AI agents can read them, but not change them. Cards don't show ratings.
- **Matching:** A deterministic TypeScript module ranks ready-to-make cocktails first, then cocktails that use something from the bar, then the rest. Within each group, the fewest missing required ingredients come first, and ties go to the cocktail that uses more of the bar. Optional ingredients and garnishes are reported separately and do not block a match. Cocktail name and ID provide stable tie-breakers. Aliases come from `ingredients.json` and apply everywhere. Substitutes come from the recipe being checked and apply only to that recipe.
- **Water and ice:** Everyone is assumed to have plain water and any kind of ice. Matching skips them, so they are never missing and don't change the order, and nobody can add them to a bar. Recipes still list them. Bars that already hold water keep it in the database, unseen, so nothing had to be migrated. Soda water, coconut water, and the like are ordinary ingredients. The names are in `src/lib/always-available.json`, which the validation script also reads.
- **Ingredient search:** Options come from `ingredients.json`, without water and ice. Exact matches are listed first, and matches that come only from a substitute are listed last.
- **Suggestion search, filters, and sorting:** `src/lib/suggestions.ts` searches cocktail names and ingredients, filters the list, and sorts by best match or name. Every word must match. The page draws 60 cocktails at a time. It shows how many were found only while a search or filter narrows the list; screen readers also hear when the whole list is back. It keeps its view in the URL as `q`, `sort`, `ready`, `favorites`, `untried`, `note` (once for each), and `shown` (how many cocktails are drawn).
- **Filters:** Ready to make, Favorites, Not tried, and the 14 tasting notes. A cocktail has to pass every filter that is on and have every note that is picked, so each choice narrows the list, and the menu says so above the notes. Notes count whether the source gives them or they are estimated. They are in one menu next to Sort by, which stays open to pick several and closes with Escape, its button, or a click outside. The closed menu counts the filters that are on, and each shows under it with a button to remove it. Cards show up to three notes, picked ones first. Ready to make follows the matching module, and with an empty bar the page asks for ingredients instead.
- **What to get next:** My bar names the three ingredients that would each make the most new cocktails ready. It uses the matching module's rules, substitutes included, so the number is what people get after adding one. Choosing one adds nothing to the bar: it opens a panel with those cocktails, on the same cards as the suggestions, and a card opens its recipe in the same panel. Each is a step in the browser's history, so Back goes from the recipe to the list and then closes the panel, while the close button closes it at once. Equal ingredients are ordered by how many other cocktails also need them. Homemade ingredients are included, with how to make them. An empty bar gets no suggestions, because almost no cocktail has a single ingredient.
- **Recipe panel:** Clicking a suggestion opens the recipe over the list, so people keep their place. The panel leaves out attributions, references, and recipe data, and links to the full page for them. Cards still link to the recipe pages, for search engines and for opening in a new tab. The open panel is a step in the browser's history, so Back closes it, and the address stays that of the list.
- **Recipe controls:** Everything to press is together above the recipe, in the panel and on the full page: Start mixing, Tried, and Favorite in one row, then the servings, what is missing with its button for the shopping list, and the rating and note. Only the link to the full recipe stays at the bottom of the panel. The tasting notes are beside the name.
- **Mixing view:** One page with everything needed to make the drink, instead of a screen for each step, so nothing has to be tapped along the way. It opens over the panel or the full page, and is a step in the browser's history like the panels. See [Mixing view](website.md#mixing-view).
- **Feedback:** A link to an issue form on GitHub, instead of a form in Coupe. It needs no endpoint, access token, or spam protection, and people can be answered there. The cost is that they need a GitHub account and that feedback is public. See [Feedback](website.md#feedback).
- **Monitoring:** Errors go to the Worker's own logs instead of an error service, so nobody else gets them and there is nothing more to sign up for. Log lines hold only texts and numbers of Coupe's own, because error messages can quote what someone saved. The cost is that an unknown message has to be worked out from its place in the code. See [Monitoring](monitoring.md).
- **Scroll position:** Pages open at their top, and going back or reloading returns to where the page was left. Coupe does this itself, because the browser scrolls before a page has loaded its content. Positions are kept in session storage, for one tab.
- **Homemade ingredients:** Coupe suggests making 18 ingredients instead of buying them, as a subtitle under the ingredient. It doesn't affect matching, because few people make an ingredient for a single drink: once made, it goes in the bar like a bought one. See [Ingredients to make at home](recipe-data.md#ingredients-to-make-at-home).
- **Tasting notes:** Estimated from each drink's ingredients when the data is built, wherever the source gives none. No openly licensed collection of tasting notes was found, and writing them by hand would leave out new recipes. Estimates are marked in the data, but not on the site. See [Tasting notes](recipe-data.md#tasting-notes).
- **Recipe details:** Each page shows the description, preparation, glass, serving style, garnish, servings, measurements, and steps that the source provides. Attributions (who made the drink) and references (where it was published) are separate lists, followed by the data source with its link and reuse note.

## Where things are

### Recipe data

- `src/data/` — the generated catalogs and the records of their sources; see [Recipe data](recipe-data.md#files).
- `scripts/data-sources.cjs` — lists the recipe sources and what to download from each.
- `scripts/fetch-sources.cjs` — downloads the pinned commits into `.cache/` (`npm run fetch:data`).
- `scripts/build-cocktails.cjs` — generates both catalogs (`npm run build:data`).
- `scripts/build-indexotica.cjs` — converts Indexotica's recipes, leaves out drinks Coupe has, and matches bottles to ingredients.
- `scripts/indexotica-garnish.cjs` — finds the garnish in Indexotica's written instructions.
- `scripts/indexotica-names.json` — names that Indexotica's categories alone don't match to Coupe's.
- `scripts/tasting-notes.cjs` — gives each recipe its tasting notes.
- `scripts/build-ingredient-recipes.cjs` — generates the recipes for homemade ingredients from `scripts/homemade-ingredients.json` and both sources.
- `scripts/update-sources.cjs` — moves to the newest commits (`npm run update:data`). `scripts/compare-catalogs.cjs` writes its report of what changed.
- `scripts/validate-cocktails.cjs` — checks both catalogs. It repeats the matching rules in `src/lib/matching.ts`, so change them together.

### App

- `src/App.tsx` — the routes.
- `src/pages/` — one file for each page: suggestions (also the home page for guests), bar, recipe, login, AI agents, approving an agent (`ConnectPage.tsx`), connected agents, privacy policy, and not found.
- `src/components/` — the parts that pages share. The ones with rules of their own:
  - `AuthProvider.tsx` — who is signed in, signing in and out, and moving a guest's data to an account.
  - `SessionGate.tsx` — waits for the session, and sends a failed sign-in to the login page.
  - `Layout.tsx` and `Settings.tsx` — the header, footer, and settings panel.
  - `HeaderMenu.tsx` — the menu button that replaces the tabs, settings, and account button on phones. The settings open in it as a submenu, with an X that goes back. Install stays next to it, so people can find it. `styles.css` picks which of the two shows, at 720px.
  - `HomeIntro.tsx` — the home page's introduction, repeated in `index.html`.
  - `useBar.ts` and `BarEditor.tsx` — the ingredient picker and list on the home page and My bar.
  - `RecipeArticle.tsx` — a recipe's text, used by the app and by the recipe pages' files.
  - `ShoppingList.tsx` — the list on My bar, and the buttons that add to it. `useBar.ts` loads and saves it with the bar.
  - `OwnNotes.tsx` — a person's rating and note on a recipe. `useRecipeMarks.ts` loads and saves them with the other marks.
  - `RecipePanel.tsx` — the panel that shows a recipe over the suggestions. `RecipeBasics.tsx` is the part it shares with the full page.
  - `MixingView.tsx` — the recipe in large text while making the drink. `useScreenAwake.ts` keeps the screen on.
  - `TastingNotes.tsx` — the notes on cards and recipes.
  - `SuggestionFilters.tsx` — the menu of filters, and the ones that are on.
  - `useDropdown.ts` — opens and closes the filter menu, the settings, and the menu on phones.
  - `MakeYourOwn.tsx` — how to make an ingredient, shown under its name.
  - `NextIngredients.tsx` — what to get next on My bar, and the panel with what an ingredient unlocks.
  - `RecipeCard.tsx` — a cocktail's card, on the suggestions page and in that panel.
  - `SidePanel.tsx` — the panel itself: opening, closing, and keeping its scroll position.
  - `InstallButton.tsx` — installs Coupe from the header, or explains how on iPhones and iPads.
  - `AppNotices.tsx` — says that the installed app is offline or has a new version. `useReadOnly.ts` keeps an account from being changed offline.
  - `FeedbackButton.tsx` — the link to the feedback form, on every page and in the panels.
  - `ScrollPosition.tsx` — opens pages at their top and returns to where they were left.
  - `RecipeIcon.tsx` — an icon for each preparation and glass. A test fails when the catalog has one without an icon. The icons take their color from `--icon` in `src/styles.css`.
- `src/serviceWorker.js` — opens the installed app offline. The build turns it into `/sw.js`.
- `src/styles.css` — all styles, with the themes at the top.
- `public/` — `manifest.webmanifest` with its `icon-*.png` files for the installed app, and the website icon: `favicon.svg`, plus `favicon.ico` and `apple-touch-icon.png` drawn from it. The icon repeats the Coupe glass from `RecipeIcon.tsx` in dark brown on its own amber background, so it shows on light and dark browser tabs in every theme. A test fails when the two glasses differ.

### Shared modules in `src/lib`

- `tastingNotes.ts` — the names of the tasting notes, apart from the recipes so the Worker can use them.
- `recipes.ts` — recipe types, JSON loading, and ingredient search options.
- `ingredients.ts` — ingredient catalog and name normalization, kept apart so the Worker can use them without the recipes.
- `alwaysAvailable.ts` — water and ice, which everyone has. The names are in `always-available.json`.
- `matching.ts` — ranking and missing-ingredient calculation, shared with the Worker.
- `nextIngredients.ts` — which ingredients would make the most new cocktails ready.
- `ingredientRecipes.ts` — how to make an ingredient at home.
- `suggestions.ts` — search, filters, and sorting on the suggestions page.
- `recipePanel.ts` — what the browser's history keeps about an open panel or mixing view, and which clicks open it.
- `scrollPositions.ts` — keeps scroll positions for the tab.
- `savedData.ts` — one interface for a bar, a shopping list, and marks, kept in an account or in the browser.
- `bar.ts`, `shoppingList.ts`, and `recipeMarks.ts` — an account's ingredients, its shopping list, and its tried and favorite marks, ratings, and notes.
- `guestStorage.ts` and `guestTransfer.ts` — a guest's data in local storage, and what happens to it at sign-in.
- `offlineCopy.ts` — the installed app's copy of an account, and when it is used.
- `connection.ts` — whether the account can be reached, and when to load it again.
- `install.ts` and `installed.ts` — offering to install Coupe, and whether it is.
- `updates.ts` — finds a new version while the app is open.
- `saveApi.ts` — sends changes to the save endpoint.
- `supabase.ts` — public Supabase client and configuration detection.
- `agents.ts` — which agents may connect to an account, by the address that receives the login.
- `agentChanges.ts` — lists and undoes what agents changed.
- `pages.ts` — the site's address, and each page's title, description, and whether search engines may list it.
- `theme.ts` — saves and applies the theme, and follows the device's light or dark setting.
- `measures.ts` — converts amounts to metric or imperial, and saves which one is chosen.
- `servings.ts` — scales amounts to a number of servings.
- `deviceSettings.ts` — reads and saves settings that stay in this browser.
- `feedback.ts` — the address of the feedback form on GitHub.
- `reportErrors.ts` — sends unexpected errors to the Worker. `errorReport.ts` says what a report may hold, and `errorDetails.ts` what is kept of an error; the Worker uses both too.
- `visits.ts` and `visitsToken.ts` — count visits, when that is set up.
- `sourceCode.ts` — the link to Coupe's source code.

### Worker and database

- `worker/index.ts` — sends each request to the right endpoint.
- `worker/handleRequest.ts` — the save endpoint.
- `worker/mcp.ts` — the endpoint for AI agents and its tools.
- `worker/findCocktails.ts` — an agent's search. `searchFilters.ts` filters it by tasting note and ingredient. `worker/nextIngredients.ts` suggests what to get next. `readIngredients.ts` and `ingredientWords.ts` read loose wording, and `simpleSyrup.ts` explains how to make syrup.
- `worker/savedBar.ts` — reads and changes a saved bar for a connected agent. `savedShoppingList.ts` and `savedMarks.ts` do the same for the shopping list and the recipe marks.
- `worker/database.ts` — sends the Worker's requests to Supabase.
- `worker/log.ts` — what the Worker logs, and the names to filter by; see [Monitoring](monitoring.md#logs).
- `worker/errorReports.ts` and `worker/health.ts` — take errors from the browser, and answer the uptime check.
- `worker/agentRecipe.ts` and `recipeIndex.ts` — recipes in the form agents get, and the smaller list for searches.
- `worker/pageFiles.tsx` — makes a file for every page, the sitemap, `robots.txt`, and `404.html` during the build.
- `worker/serviceWorkerFile.ts` — fills in the service worker's files and version.
- `worker/siteHeaders.ts` — the headers that Cloudflare adds to every page, with what a page may load.
- `worker/vitePlugins.ts` — the Vite plugins that connect all of this to the build and to `npm run dev`.
- `supabase/schema.sql` — tables, access rules, save keys, and the nightly cleanup for a Supabase project.
- `wrangler.jsonc` — which addresses the Worker answers; see [Hosting](website.md#hosting).
