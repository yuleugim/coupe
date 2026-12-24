# Coupe architecture decision record

## Goal

Coupe is a small MVP for saving a personal ingredient bar and finding cocktails that can be made from it. The recipe catalog is static; user data is only the personal bar, recipe marks, and notes of what AI agents changed.

## Stack and data flow

- **Frontend:** Vite, React, and TypeScript. `npm run dev` starts the development server. `vite.config.ts` enables the React plugin and Vitest jsdom setup; it also runs the save endpoint in development. There is no custom production chunk-size configuration.
- **Recipe catalog:** `src/data/cocktails.json` and `src/data/ingredients.json` are generated from pinned commits of the Bar Assistant and Indexotica data and imported directly by the frontend. The pages that need them load on demand, so the login page does not wait for the catalog. Only AI agents get recipes from an endpoint.
- **Authentication and user data:** Google sign-in through Supabase, which is the only login. An account is optional, and nobody has to pass the login page. See **Signing in** in the README. The public URL and anon key come from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; no service-role key is used by the frontend.
- **Saving:** The browser reads its own rows from Supabase but can't write to it. Changes go to an endpoint in the Cloudflare Worker (`worker/`), which accepts only ingredients and recipes in the catalogs. It forwards them with the person's own login and a save key, and the database policies require both. This was chosen over a service-role key, because a bug or leak in the endpoint can't expose or change other people's data, and over copying the lists into the database, because the copy would need updating with every recipe change. See **Saving changes** in the README.
- **AI agents:** The same Worker answers MCP requests at `/mcp`, without a login for finding cocktails. It uses the official MCP server package, which needs no session storage. It shares the matching module with the site, over a smaller list of recipes that the build makes, because parsing the full catalog takes longer than the free plan's 10 ms per request. Broad words such as "rum" are resolved only here; loosening the site's matching would change what people's saved bars mean. See **AI agents** in the README.
- **Agents and saved bars:** Agents log in through Supabase's OAuth server, so Coupe stores no logins of its own. Supabase can't limit such a login to the bar, so restrictive database policies do, and they apply even if the Worker has a bug. The policies also check that the agent is still connected, because its login would otherwise work for up to an hour after disconnecting. Loose words are never guessed when changing a bar, only when searching. Changes are noted by a database trigger rather than by the Worker, so none can be missed. See **Agents and saved bars** in the README.
- **Without an account:** Guests' bars and marks are kept in local storage. IndexedDB would add complexity without a benefit for a short list. Pages use the `SavedData` interface, so they don't need to know which place is in use. An account with saved data always wins over the browser's; only an empty account gets a copy. This avoids merging two bars. See **Using Coupe without an account** in the README.
- **Home page:** Guests' suggestions double as the home page, instead of a separate landing page, so new visitors can try the real app right away. Its introduction is repeated in `index.html` for search engines and AI tools that don't run JavaScript. See **Using Coupe without an account** in the README.
- **Page files:** The build writes each page's title, description, and text to its own file, because many AI crawlers and link previews don't run JavaScript. This was chosen over building pages in the Worker, because files are free to serve and don't use up the daily requests that saves need. Only well-known recipes may be listed by search engines. See **Titles, search engines, and link previews** in the README.
- **Theme:** Kept in local storage for everyone, not in the account. It works for guests, can differ between devices, and is available before the page first draws; a database setting would arrive after the wrong theme had already shown. A small script in `index.html` sets it first, and `src/lib/theme.ts` takes over. See **Themes** in the README.
- **Personal bar:** A user-specific `bar_ingredients` table in Supabase, protected by Row Level Security. The app stores normalized names and supports ingredient aliases. The data layer implements list, add, and remove; it does not implement update.
- **Tried and favorite recipes:** A user-specific `recipe_marks` table in Supabase, protected by Row Level Security, with one row per user and recipe. Each change saves only the mark that was clicked. The page shows the change right away and undoes it if saving fails.
- **Matching:** A deterministic TypeScript module ranks ready-to-make cocktails first, then cocktails that use the most ingredients from the bar, then cocktails with the fewest missing required ingredients. Optional ingredients and garnishes are reported separately and do not block a match. Cocktail name and ID provide stable tie-breakers. Aliases come from `ingredients.json` and apply everywhere. Substitutes come from the recipe being checked and apply only to that recipe.
- **Ingredient search:** Options come from `ingredients.json`. Exact matches are listed first, and matches that come only from a substitute are listed last.
- **Suggestion search, filters, and sorting:** `src/lib/suggestions.ts` searches cocktail names and ingredients, filters to favorites or recipes not tried yet, and sorts by best match or name. Every word must match. The page draws 60 cocktails at a time. It keeps its view in the URL as `q`, `sort`, `favorites`, and `untried`.
- **Recipe details:** Each page shows the description, preparation, glass, serving style, garnish, servings, measurements, and steps that the source provides. Attributions (who made the drink) and references (where it was published) are separate lists, followed by the data source with its link and reuse note.

## Suggested structure

- `src/data/cocktails.json` — generated recipe catalog and source registry.
- `src/data/ingredients.json` — generated list of each ingredient with its aliases and search terms.
- `src/data/bar-assistant-source.json` and `src/data/indexotica-source.json` — the commits both files are built from.
- `scripts/data-sources.cjs` — lists the recipe sources and what to download from each.
- `scripts/fetch-sources.cjs` — downloads those commits into `.cache/`.
- `scripts/build-cocktails.cjs` — generates both catalogs (`npm run build:data`).
- `scripts/build-indexotica.cjs` — converts Indexotica's recipes, leaves out drinks Coupe has, and matches bottles to ingredients.
- `scripts/indexotica-garnish.cjs` — finds the garnish in Indexotica's written instructions.
- `scripts/indexotica-names.json` — names that Indexotica's categories alone don't match to Coupe's.
- `scripts/update-sources.cjs` — moves to the newest commits and reports the changes (`npm run update:data`).
- `scripts/validate-cocktails.cjs` — checks both catalogs. It repeats the matching rules in `src/lib/matching.ts`, so change them together.
- `src/lib/supabase.ts` — public Supabase client and configuration detection.
- `src/lib/recipes.ts` — recipe types, JSON loading, and ingredient search options.
- `src/lib/ingredients.ts` — ingredient catalog and name normalization, kept apart so the Worker can use them without the recipes.
- `src/lib/matching.ts` — deterministic ranking and missing-ingredient calculation.
- `src/lib/recipeMarks.ts` — loads and saves tried and favorite marks.
- `src/lib/bar.ts` — bar-ingredient list, add, and remove operations.
- `src/lib/savedData.ts` — one interface for a bar and marks, kept in an account or in the browser.
- `src/lib/guestStorage.ts` — reads and changes a guest's data in local storage.
- `src/lib/guestTransfer.ts` — decides what happens to a guest's data at sign-in.
- `src/components/SessionGate.tsx` — waits for the session, and sends a failed sign-in to the login page.
- `src/lib/pages.ts` — the site's address, and each page's title, description, and whether search engines may list it.
- `worker/pageFiles.tsx` — makes a file for every page, the sitemap, `robots.txt`, and `404.html` during the build.
- `src/components/RecipeArticle.tsx` — a recipe's text, used by the app and by the recipe files.
- `src/components/HomeIntro.tsx` — the home page's introduction, repeated in `index.html`.
- `src/components/useBar.ts` and `src/components/BarEditor.tsx` — the ingredient picker and list on the home page and My bar.
- `src/lib/theme.ts` — saves and applies the theme, and follows the device's light or dark setting.
- `src/lib/saveApi.ts` — sends changes to the save endpoint.
- `src/lib/agents.ts` — which agents may connect to an account, by the address that receives the login.
- `src/lib/agentChanges.ts` — lists and undoes what agents changed.
- `worker/savedBar.ts` — reads and changes a saved bar for a connected agent.
- `worker/database.ts` — sends the Worker's requests to Supabase.
- `worker/` — the save endpoint, the endpoint for AI agents (`mcp.ts`, with its word list in `ingredientWords.ts`), and the Vite plugins that give it the catalog names and run it in development.
- `src/components/` — reusable layout, status, and recipe UI components. `RecipeIcon.tsx` holds an icon for each preparation and glass; a test fails when the catalog has one without an icon. The icons take their color from `--icon` in `src/styles.css`.
- `public/` — the website icon: `favicon.svg`, plus `favicon.ico` and `apple-touch-icon.png` drawn from it. It repeats the Coupe glass from `RecipeIcon.tsx` on its own red background, so it shows on light and dark browser tabs in every theme. A test fails when the two glasses differ.
- `src/pages/` — login, privacy policy, bar, suggestions, and recipe detail routes. Google sign-in requires the public privacy policy, so update it when the app stores something new or uses a new service.
- `supabase/schema.sql` — schema, RLS policies, and save keys for a Supabase project.

## Setup and reproduction commands

From the project root (`E:\agents\src\coupe` locally):

```sh
npm install
npm run dev
npm run validate:cocktails
npm test
npm run build
npm run preview
```

For a new Supabase project, set up Google login and run `supabase/schema.sql` in the SQL editor. Copy `.env.example` to `.env.local` (use `Copy-Item .env.example .env.local` in PowerShell, or `cp .env.example .env.local` on macOS/Linux), then replace the placeholders with:

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

`.env.local` is gitignored. The URL and anon key are public browser configuration. Never put a Supabase service-role key, test-user password, or hosting token in frontend code or a `VITE_` variable. Run `npm run build` before `npm run preview`; preview is a local production-build server, not a hosted deployment.

`validate:cocktails` runs `scripts/validate-cocktails.cjs`. `build` runs `tsc --noEmit`, then writes the site to `dist` and the save endpoint to `dist-worker`. The Vite development server normally uses `http://localhost:5173`.

## Vite output and SPA hosting

The app uses `BrowserRouter` with `/`, `/login`, `/agents`, `/connect`, `/connected-agents`, `/privacy`, `/bar`, `/suggestions`, and `/recipes/:recipeId`. The build makes a file for each address, and a static host must serve `/bar` from `bar.html`, and so on.

Coupe is hosted on Cloudflare Workers at <https://coupe.migueluy.workers.dev>. `wrangler.jsonc` serves `dist` and returns `404.html` with a 404 status for addresses that don't match a file. It runs the save endpoint only for `/api/` addresses. The public settings are build variables in Cloudflare and are not committed. See **Hosting** in the README for the build settings.

## Current status and blockers

Checked on 2026-12-23:

- **Local checks:** catalog validation passed for 2,918 recipes, 770 ingredients, 2 sources, and 3 fixture cases; all 23 test files and 315 tests passed; the build passed. Vite warns about the recipe catalog chunk, which is about 5.0 MB (645 kB gzip) and loads after the home page's introduction. The code for the login page is about 141 kB gzip.
- **Live site and database:** Google login works, and one account can't read another account's rows. Changing another account's rows was refused in a local copy of the database.

## Content constraints and attribution

800 recipes are generated from the [MIT-licensed Bar Assistant v5 JSON data](https://github.com/bar-assistant/data/tree/v5/data/cocktails) and 2,118 from the [AGPL-3.0-licensed Indexotica data](https://github.com/sboudrias/cocktails). Coupe as a whole is under the AGPL-3.0 for that reason, and a public site must set `VITE_SOURCE_CODE_URL` so its pages link to the code. Retain:

- `LICENSE`, which is also Indexotica's license;
- the [Bar Assistant MIT license](https://github.com/bar-assistant/data/blob/v5/LICENSE) and local notice in `src/data/bar-assistant-LICENSE.txt`, including the Bar Assistant copyright and permission notice;
- the source registry and per-recipe source links, attributions, references, and reuse notes in `src/data/cocktails.json`;
- the source review in `src/data/cocktail-source-audit.json`.

Images are omitted. Bar Assistant's descriptions are included. Mixel proprietary recipes, descriptions, and images were not copied.
