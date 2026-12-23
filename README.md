# Coupe

Coupe is a local-first MVP for finding cocktails from a personal ingredient bar. It uses Vite, React, TypeScript, a curated JSON catalog, and Supabase for authentication and user-specific bar data.

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a Supabase project and enable **Email** authentication under Authentication → Providers.
3. For a new Supabase project, run `supabase/schema.sql` in the SQL editor. It creates `public.bar_ingredients`, `public.recipe_marks` (tried and favorite recipes), and their Row Level Security policies. It is safe to run again on an existing project. The current remote table is readable; see **Current status** below.
4. Copy `.env.example` to `.env.local`. On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   On macOS or Linux, use `cp .env.example .env.local`. Replace the placeholders with the public Supabase settings:

   ```text
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

   `.env.local` is gitignored. The URL and anon key are public browser configuration; never put a Supabase service-role key, test-user password, or hosting token in frontend code or a `VITE_` variable.
5. Start the app:

   ```sh
   npm run dev
   ```

   Vite normally serves the app at `http://localhost:5173`, unless that port is already in use.

## Validation, tests, build, and preview

```sh
npm run validate:cocktails
npm test
npm run build
npm run preview
```

- `validate:cocktails` runs `scripts/validate-cocktails.cjs`. It checks both catalogs: schema, aliases, that `ingredients.json` covers exactly the ingredients the recipes use, ingredient flags, deterministic-ranking fixtures, attribution, source URLs, and the Bar Assistant license notice.
- `test` runs Vitest with a jsdom environment and `tests/setup.ts`.
- `build` runs `tsc --noEmit` followed by `vite build`, producing static output in `dist`.
- `preview` runs `vite preview` against that output; it is not a hosted deployment.

Checked on 2026-12-23: validation passed for 2,918 recipes, 770 ingredients, 2 sources, and 3 fixture cases; all 10 test files and 65 tests passed; the build passed. Vite warns about the recipe catalog chunk, which is about 4.7 MB (525 kB gzip) and loads after login. The code for the login page is about 141 kB gzip.

## Recipe data

The app reads two generated files. Don't edit them by hand, because the next rebuild would overwrite the edits.

| File in `src/data` | Contents |
| --- | --- |
| `cocktails.json` | Every recipe, with its own amounts, flags, and substitutes |
| `ingredients.json` | Each ingredient once, with its aliases and search terms |
| `bar-assistant-source.json`, `indexotica-source.json` | The repository, branch, and commit each source was built from |

```sh
npm run build:data
npm run update:data
```

- `build:data` rebuilds both files from the pinned commits. It downloads the sources (about 32 MB, no images) into the gitignored `.cache/` folder the first time, and works offline after that. To use your own copies, run `npm run build:data -- --bar-assistant <path> --indexotica <path>` or set `BAR_ASSISTANT_DATA_DIR` and `INDEXOTICA_DATA_DIR`.
- `update:data` moves both sources to the newest commit on their branch. It lists the recipes, ingredients, and substitutes that changed, validates the new files, and then replaces the old ones. It stops without changing anything if `src/data` has uncommitted changes, validation fails, or a source's license has changed.
- `fetch:data` only downloads the sources.

After an update, read the report and `git diff`, run `npm test`, and then commit or discard the changes. Check removed ingredients in particular: anyone who saved one keeps it in their bar, but it no longer matches a recipe.

### How the two sources are combined

- Bar Assistant comes first. An Indexotica drink is left out when Coupe already has one with the same name, ignoring capitals, accents, and text in parentheses. When Indexotica has several versions of a drink, one is kept.
- Indexotica often lists bottles. The builder turns each into the kind of ingredient people keep, using Indexotica's own categories and the name list in `scripts/indexotica-names.json`. The recipe still shows the bottle as a note, and searching for the bottle finds the ingredient.
- An ingredient that matches nothing in Coupe becomes a new ingredient.
- Steps for book recipes, and for recipes without any, are generated from the method, glass, and ice. The books' own wording is not copied, so garnishes can be missing.

To change how a name is matched, edit `scripts/indexotica-names.json` and run `npm run build:data`.

These commands need Git. `npm run build` never downloads or regenerates data.

## Vite and client-side routes

`vite.config.ts` enables the React plugin and Vitest jsdom setup. There are no custom development-server proxy or production chunk-size settings. The production command is `npm run build`, and its output directory is `dist`.

The app uses `BrowserRouter` with `/login`, `/bar`, `/suggestions`, and `/recipes/:recipeId`. A static host must serve `index.html` for client-side routes instead of returning a 404. No hosting provider has been selected or deployed.

## Static-host comparison

These notes reflect cached official provider documentation reviewed on 2026-12-22.

| Provider | Coupe build settings | SPA routing | Plan/access notes |
| --- | --- | --- | --- |
| Netlify | Set the base directory to the folder containing `package.json`, build with `npm run build`, and publish `dist`. Configure the two public Vite variables in the build environment. | Add `public/_redirects` (copied into `dist`) containing `/* /index.html 200`, or the equivalent `netlify.toml` rewrite. | New Netlify accounts use credit-based plans; older Free/Starter/Pro plans are legacy. Check current plan limits before deploying. |
| Cloudflare Pages | The React (Vite) preset uses `npm run build` and output `dist`. Set the root directory for a monorepo and configure variables under Settings → Variables and Secrets. | Pages falls back to root `index.html` when no asset or custom top-level `404.html` matches. Do not add a top-level `404.html`, because that disables this SPA fallback. | Static asset requests are free and unlimited on free and paid plans. Pages Functions have separate quotas, but Coupe needs no Functions for this fallback. |
| GitHub Pages | Use a GitHub Actions workflow to run `npm ci` and `npm run build`, then deploy `dist`; publishing a prebuilt branch/folder is also supported. Supply the public Vite variables to the build step. | GitHub Pages has no native rewrite setting. A custom `404.html` can handle missing paths but is not equivalent to a clean SPA rewrite and may return a 404 status. | Publishing requires repository/Pages access. Public repositories are available with GitHub Free; private-repository availability depends on the GitHub plan. |

Netlify and Cloudflare Pages are the simplest fits for the current `BrowserRouter` setup. GitHub Pages needs an additional SPA-routing decision.

## Current status and blockers

Checked on 2026-12-22 using Supabase API requests:

- **Verified:** Supabase auth settings returned HTTP 200; the supplied test user's password login returned HTTP 200; an authenticated read of `public.bar_ingredients` returned HTTP 200. The remote table therefore exists and is readable by that user.
- **Not verified:** UI signup/login/logout, UI bar list/add/remove operations, live suggestions and recipe-link flows, and cross-user RLS isolation. No second authorized user was used. The data layer supports list, add, and remove, but there is no update operation.
- **Deployment blocker:** no hosted URL is verified or deployed. `NETLIFY_AUTH_TOKEN`, `CLOUDFLARE_API_TOKEN`, `GITHUB_TOKEN`, and `GH_TOKEN` are not set in this environment. Deployment requires appropriate hosting credentials and project access.

The schema file defines RLS policies, but a successful table read is not proof that every policy or cross-user isolation check works. No remote schema changes were made during this handoff; project/SQL administration access remains unestablished, so the full schema/RLS deployment state is not verified. No additional users or deployment were made during the documentation update.

## License

Coupe is licensed under the GNU Affero General Public License v3 (see `LICENSE`), because it includes AGPL-3.0 recipe data from Indexotica. If you put Coupe online, its complete source code must be available to the people who use it. Publish the code, then set `VITE_SOURCE_CODE_URL` to its address when building, which adds a source link to every page.

## Catalog attribution

800 recipes are generated from the [MIT-licensed Bar Assistant v5 JSON data](https://github.com/bar-assistant/data/tree/v5/data/cocktails) and 2,118 from the [AGPL-3.0-licensed Indexotica data](https://github.com/sboudrias/cocktails). Retain:

- `LICENSE`, which is also Indexotica's license;
- the [Bar Assistant MIT license](https://github.com/bar-assistant/data/blob/v5/LICENSE) and `src/data/bar-assistant-LICENSE.txt`, including the Bar Assistant copyright and MIT permission notice;
- the source registry and per-recipe direct/original source links in `src/data/cocktails.json`;
- attribution and reuse notes in each recipe;
- the source review in `src/data/cocktail-source-audit.json`.

Descriptions and images are omitted. Mixel proprietary recipes, descriptions, and images were not copied.
