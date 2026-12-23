# Coupe architecture decision record

## Goal

Coupe is a small MVP for saving a personal ingredient bar and finding cocktails that can be made from it. The recipe catalog is static; authenticated user data is used only for the personal bar.

## Stack and data flow

- **Frontend:** Vite, React, and TypeScript. `npm run dev` starts the development server. `vite.config.ts` enables the React plugin and Vitest jsdom setup; there is no custom development-server proxy or production chunk-size configuration.
- **Recipe catalog:** `src/data/cocktails.json` and `src/data/ingredients.json` are generated from pinned commits of the Bar Assistant and Indexotica data and imported directly by the frontend. The pages that need them load on demand, so the login page does not wait for the catalog. There is no separate recipe API in the MVP.
- **Authentication and user data:** Supabase email/password authentication. The public URL and anon key come from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; no service-role key is used by the frontend.
- **Personal bar:** A user-specific `bar_ingredients` table in Supabase, protected by Row Level Security. The app stores normalized names and supports ingredient aliases. The data layer implements list, add, and remove; it does not implement update.
- **Tried and favorite recipes:** A user-specific `recipe_marks` table in Supabase, protected by Row Level Security, with one row per user and recipe. Each change saves only the mark that was clicked. The page shows the change right away and undoes it if saving fails.
- **Matching:** A deterministic TypeScript module ranks ready-to-make cocktails first, then cocktails with the fewest missing required ingredients. Optional ingredients and garnishes are reported separately and do not block a match. Cocktail name and ID provide stable tie-breakers. Aliases come from `ingredients.json` and apply everywhere. Substitutes come from the recipe being checked and apply only to that recipe.
- **Ingredient search:** Options come from `ingredients.json`. Exact matches are listed first, and matches that come only from a substitute are listed last.
- **Suggestion search, filters, and sorting:** `src/lib/suggestions.ts` searches cocktail names and ingredients, filters to favorites or recipes not tried yet, and sorts by best match or name. Every word must match. The page draws 60 cocktails at a time. It keeps its view in the URL as `q`, `sort`, `favorites`, and `untried`.
- **Recipe details:** Measurements, preparation steps, glass, and garnish information are shown with the source name, direct source URL, original recipe URL, attribution, and reuse note.

## Suggested structure

- `src/data/cocktails.json` — generated recipe catalog and source registry.
- `src/data/ingredients.json` — generated list of each ingredient with its aliases and search terms.
- `src/data/bar-assistant-source.json` and `src/data/indexotica-source.json` — the commits both files are built from.
- `scripts/data-sources.cjs` — lists the recipe sources and what to download from each.
- `scripts/fetch-sources.cjs` — downloads those commits into `.cache/`.
- `scripts/build-cocktails.cjs` — generates both catalogs (`npm run build:data`).
- `scripts/build-indexotica.cjs` — converts Indexotica's recipes, leaves out drinks Coupe has, and matches bottles to ingredients.
- `scripts/indexotica-names.json` — names that Indexotica's categories alone don't match to Coupe's.
- `scripts/update-sources.cjs` — moves to the newest commits and reports the changes (`npm run update:data`).
- `scripts/validate-cocktails.cjs` — checks both catalogs. It repeats the matching rules in `src/lib/matching.ts`, so change them together.
- `src/lib/supabase.ts` — public Supabase client and configuration detection.
- `src/lib/recipes.ts` — catalog types, JSON loading, and ingredient normalization.
- `src/lib/matching.ts` — deterministic ranking and missing-ingredient calculation.
- `src/lib/recipeMarks.ts` — loads and saves tried and favorite marks.
- `src/lib/bar.ts` — Supabase bar-ingredient list, add, and remove operations.
- `src/components/` — reusable layout, status, and recipe UI components.
- `src/pages/` — login, bar, suggestions, and recipe detail routes.
- `supabase/schema.sql` — schema and RLS policies for a new Supabase project.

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

For a new Supabase project, enable Email authentication and run `supabase/schema.sql` in the SQL editor. Copy `.env.example` to `.env.local` (use `Copy-Item .env.example .env.local` in PowerShell, or `cp .env.example .env.local` on macOS/Linux), then replace the placeholders with:

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

`.env.local` is gitignored. The URL and anon key are public browser configuration. Never put a Supabase service-role key, test-user password, or hosting token in frontend code or a `VITE_` variable. Run `npm run build` before `npm run preview`; preview is a local production-build server, not a hosted deployment.

`validate:cocktails` runs `scripts/validate-cocktails.cjs`. `build` runs `tsc --noEmit && vite build` and writes static output to `dist`. The Vite development server normally uses `http://localhost:5173`.

## Vite output and SPA hosting

The app uses `BrowserRouter` with `/login`, `/bar`, `/suggestions`, and `/recipes/:recipeId`. A static host must serve `index.html` for client-side routes instead of returning a 404.

- **Netlify:** set the base directory to the folder containing `package.json`, use build command `npm run build`, and publish `dist`. Configure the two public Vite variables in the build environment. Add `public/_redirects` (copied into `dist`) containing `/* /index.html 200`, or the equivalent `netlify.toml` rewrite.
- **Cloudflare Pages:** the React (Vite) preset uses `npm run build` and output `dist`; set the root directory for a monorepo and configure variables under Settings → Variables and Secrets. Pages falls back to root `index.html` when no asset or custom top-level `404.html` matches. Do not add a top-level `404.html`, because that disables this SPA fallback.
- **GitHub Pages:** use a GitHub Actions workflow to run `npm ci` and `npm run build`, supply the public Vite variables to that step, and deploy `dist`; publishing a prebuilt branch/folder is also supported. GitHub Pages has no native rewrite setting. A custom top-level `404.html` can handle missing paths but is not equivalent to a clean SPA rewrite and may return a 404 status; direct `BrowserRouter` deep links need an explicit routing strategy or a provider with fallback.

Netlify and Cloudflare Pages are the simplest fits for the current router. No provider has been selected or deployed.

Provider notes reflect cached official documentation reviewed on 2026-12-22. Netlify new accounts use credit-based plans, with older plans treated as legacy; Cloudflare static asset requests are free and unlimited, while Functions have separate quotas; GitHub Pages publishing requires repository/Pages access and its availability depends on repository and GitHub plan.

## Current status and blockers

Local checks were run on 2026-12-23, and the remote checks on 2026-12-22:

- **Local checks:** catalog validation passed for 2,918 recipes, 770 ingredients, 2 sources, and 3 fixture cases; all 10 test files and 65 tests passed; the build passed. Vite warns about the recipe catalog chunk, which is about 4.7 MB (525 kB gzip) and loads after login. The code for the login page is about 141 kB gzip.
- **Remote table and auth:** Supabase auth settings returned HTTP 200; the supplied test user's password login returned HTTP 200; an authenticated read of `public.bar_ingredients` returned HTTP 200. This verifies that the remote table exists and is readable by that user. No remote schema changes were made during this handoff; project/SQL administration access remains unestablished, so the full schema/RLS deployment state is not verified.
- **Not verified:** UI signup/login/logout, UI bar list/add/remove operations, live suggestions and recipe-link flows, and cross-user RLS isolation. The API login and read do not prove those UI flows or every policy work. No second authorized user was used.
- **Deployment:** no hosted URL is verified or deployed. `NETLIFY_AUTH_TOKEN`, `CLOUDFLARE_API_TOKEN`, `GITHUB_TOKEN`, and `GH_TOKEN` are not set in this environment. Deployment requires appropriate hosting credentials and project access.

The schema file defines RLS policies, but a successful table read is not proof of cross-user isolation. No additional users or deployment were made during the documentation update.

## Content constraints and attribution

800 recipes are generated from the [MIT-licensed Bar Assistant v5 JSON data](https://github.com/bar-assistant/data/tree/v5/data/cocktails) and 2,118 from the [AGPL-3.0-licensed Indexotica data](https://github.com/sboudrias/cocktails). Coupe as a whole is under the AGPL-3.0 for that reason, and a public site must set `VITE_SOURCE_CODE_URL` so its pages link to the code. Retain:

- `LICENSE`, which is also Indexotica's license;
- the [Bar Assistant MIT license](https://github.com/bar-assistant/data/blob/v5/LICENSE) and local notice in `src/data/bar-assistant-LICENSE.txt`, including the Bar Assistant copyright and permission notice;
- the source registry and per-recipe direct/original source links, attribution, and reuse notes in `src/data/cocktails.json`;
- the source review in `src/data/cocktail-source-audit.json`.

Descriptions and images are omitted. Mixel proprietary recipes, descriptions, and images were not copied.
