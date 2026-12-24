# Coupe

Coupe is a local-first MVP for finding cocktails from a personal ingredient bar. It uses Vite, React, TypeScript, a curated JSON catalog, and Supabase for authentication and user-specific bar data. New visitors start without an account, with the bar saved in the browser.

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a Supabase project and set up **Google** login; see **Signing in** below.
3. For a new Supabase project, run `supabase/schema.sql` in the SQL editor. It creates `public.bar_ingredients`, `public.recipe_marks` (tried and favorite recipes), `public.agent_changes` (what AI agents changed), their Row Level Security policies, and the save keys described in **Saving changes**. It is safe to run again on an existing project. The current remote table is readable; see **Current status** below.
4. Copy `.env.example` to `.env.local`. On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   On macOS or Linux, use `cp .env.example .env.local`. Replace the placeholders with the public Supabase settings:

   ```text
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

   To save changes while developing, also set `COUPE_SAVE_KEY`; see **Saving changes** below.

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
- `build` runs `tsc --noEmit`, then builds the site into `dist` and the Worker with both endpoints into `dist-worker`.
- `preview` runs `vite preview` against `dist`; it is not a hosted deployment and can't save changes. To run the built site with its endpoint, use `npx wrangler dev`, with `COUPE_SAVE_KEY` in a gitignored `.dev.vars` file.

Checked on 2026-12-24: validation passed for 2,918 recipes, 770 ingredients, 2 sources, and 3 fixture cases; all 23 test files and 315 tests passed; the build passed. Vite warns about the recipe catalog chunk, which is about 5.0 MB (645 kB gzip) and loads after the home page's introduction. The code for the login page is about 141 kB gzip.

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
- Steps for book recipes, and for recipes without any, are generated from the method, glass, and ice. The books' own wording is not copied.
- Indexotica has no garnish field. `scripts/indexotica-garnish.cjs` takes only the garnish from the written instructions. It is missing when a recipe has no instructions or they don't name one.
- Both sources give attributions (who made a drink) and references (where it was published), which are stored apart. Only Bar Assistant has descriptions, and only Indexotica says how a drink is served.

To change how a name is matched, edit `scripts/indexotica-names.json` and run `npm run build:data`.

These commands need Git. `npm run build` never downloads or regenerates data.

## Saving changes

The app reads from Supabase directly, but saves through an endpoint in the same Cloudflare Worker that serves the site. The code is in `worker/`.

| Request | Saves |
| --- | --- |
| `POST /api/bar-ingredients` with `{ "ingredient": "lime juice" }` | An ingredient, by its normalized name |
| `DELETE /api/bar-ingredients/:id` | The removal of an ingredient |
| `POST /api/agent-changes/:id/undo` | The undoing of a change by an AI agent |
| `PUT /api/recipe-marks` with `{ "recipeId": "negroni", "mark": "tried", "value": true }` | A tried or favorite mark |

The endpoint accepts only ingredients and recipes in `src/data`. The build takes that list from the same files as the app, so there is nothing extra to update. It then forwards the change to Supabase with the person's own login and a **save key**. The database accepts a change only with both, and only to that person's rows. The save key alone gives no access to anyone's data, so the endpoint needs no service-role key.

To create a save key, run this in the Supabase SQL editor. It shows the key once and stores only a hash:

```sql
select private.new_save_key('cloudflare');
```

Add it to the Worker as a secret named `COUPE_SAVE_KEY`; see **Hosting**. For local development, create another with `new_save_key('local')` and put it in `.env.local`. Running the same line again replaces that key.

## AI agents

AI agents can ask Coupe what someone can make, over the [Model Context Protocol](https://modelcontextprotocol.io) (MCP). The address is `https://coupe.migueluy.workers.dev/mcp`. In Claude, add it as a custom connector that signs in when needed; in Claude Code, run `claude mcp add --transport http coupe https://coupe.migueluy.workers.dev/mcp`.

| Tool | What it does |
| --- | --- |
| `find_cocktails` | Takes a list of ingredients and returns cocktails: ready to make first, then those that use the most of the list |
| `get_recipe` | Takes a recipe id and returns the full recipe with its credits |
| `get_my_bar` | Lists the bar saved in the person's account |
| `find_cocktails_for_my_bar` | Like `find_cocktails`, with the saved bar |
| `add_to_my_bar` | Adds up to 10 ingredients |
| `remove_from_my_bar` | Removes up to 5 ingredients |

The page at `/agents` (`src/pages/AgentsPage.tsx`) explains this to visitors, so keep its steps for Claude and ChatGPT up to date. The home page and the footer link to it.

The first two need no account and only read the public recipes. The others need a connected account; see **Agents and saved bars**. Every answer links to `VITE_SOURCE_CODE_URL`.

- **Loose wording:** agents pass on what people say, so `worker/ingredientWords.ts` lets broad words such as "rum" cover the common types. Each answer says how every ingredient was read. To change what a word covers, edit that file. The site doesn't use it, because people pick exact ingredients there.
- **Sugar and simple syrup:** sugar counts as simple syrup, but every affected drink says that the person has to make the syrup first, and how.
- **Recipe files:** the build writes each recipe to `dist/recipe-data/`, because reading the whole catalog would take longer than a request may on Cloudflare's free plan.
- **Limits:** 100 ingredients and 25 cocktails per request. There is no rate limit: a refused request would count toward the Worker's daily limit just the same. If agents use up that limit, saving stops until midnight UTC while the pages keep working. To switch agents off, remove `/mcp` from `run_worker_first` in `wrangler.jsonc` and push.

### Agents and saved bars

A person can let an agent see and change the bar in their account. When an agent first uses one of those tools, the endpoint answers 401 and points to Supabase's OAuth server, which sends the person to `/connect` (`src/pages/ConnectPage.tsx`) to allow or refuse it. **Connected agents** in settings lists who has access and what they changed, with buttons to disconnect and undo.

- **Which agents:** `src/lib/agents.ts` lists the addresses that may receive a login: Claude, ChatGPT, and apps on the person's own computer, such as Claude Code. Coupe goes by the address, because an app can register under any name.
- **What they can reach:** Supabase gives a connected agent the person's own access, so the database rules limit it. An agent can use `bar_ingredients` only through this endpoint and only while it is connected, and can't use other tables. A new table with personal data needs such a rule too; a test fails without one.
- **Changes:** only ingredients in the catalog can be added, and there is no tool to clear a bar. When a word such as "rum" could mean several ingredients, nothing changes and the agent is told to ask. It gets the common types and any others in the bar, and which of them the person has.
- **Undo:** a database trigger notes each change by an agent in `agent_changes`. A nightly `pg_cron` job deletes notes after 30 days.

To set this up in Supabase, run `supabase/schema.sql` first. Then, under Authentication → OAuth Server, switch it on, set the authorization path to `/connect`, and allow dynamic client registration. The project needs an asymmetric JWT signing key. Switching the OAuth server off stops agents from using saved bars, and leaves the open tools working.

`npm run dev` doesn't run this endpoint. To try it, run `npm run build` and `npx wrangler dev`, then connect to `http://localhost:8787/mcp`.

## Signing in

Google is the only way to log in, and the first login creates the account. It is optional; see **Using Coupe without an account**.

To set up Google for a Supabase project:

1. In Google Auth Platform, create an OAuth client of type **Web application**. Add the app's address as an authorized JavaScript origin, and `https://your-project.supabase.co/auth/v1/callback` as an authorized redirect URI. Request only `openid`, `userinfo.email`, and `userinfo.profile`, and publish the app so anyone can use it.
2. In Supabase, under Authentication → Providers → Google, switch it on and add the client ID and secret. The secret belongs only there, never in this repository. Switch the **Email** provider off, because the app doesn't use it.
3. In Supabase, under Authentication → URL Configuration, set the Site URL to the app's address and add that address followed by `/**` to the redirect URLs. For local development, also add `http://localhost:5173/**`. Without it, people come back to the Site URL instead of the page they asked for.

## Using Coupe without an account

Everyone who isn't signed in is a guest, and gets every page without passing the login page. For guests, the suggestions are the home page at `/`, with a short introduction and the ingredient picker on top. Signed-in people go from `/` to `/suggestions`.

The introduction is also in `index.html`, so visitors, search engines, and AI tools see it before any JavaScript runs. A test fails when it differs from `src/components/HomeIntro.tsx`, so change both.

Their bar and marks stay in the browser's local storage, under the key `coupe-guest`, and never reach the endpoint or the database.

An account comes before data in the browser. When a guest signs in:

- If the account has a bar or marks, Coupe uses those. The guest's data stays in the browser, unused, until someone uses Coupe signed out there again.
- If the account is empty, Coupe copies the guest's data into it through the save endpoint and then removes it from the browser. If the copy is interrupted, it continues on the next visit.

## Themes

The settings button in the header opens a panel with four themes: **Match my device** (the default), **Light**, **Dark**, and **Cyberpunk**. Matching the device shows Light or Dark, and changes along with the device.

The choice is kept in the browser's local storage, under the key `coupe-theme`, for guests and accounts alike. Each device can therefore have its own, and it applies before the page first draws. It never reaches the database.

Each theme is one block of tokens at the top of `src/styles.css`. To add another, add a block there and its name in `src/lib/theme.ts`, `src/components/Settings.tsx`, and the script in `index.html`. `tests/theme.test.tsx` checks that the text in each theme is readable.

## Titles, search engines, and link previews

The build makes a file for every page, such as `dist/recipes/negroni.html`, with its own title, description, and text. Search engines, AI tools, and link previews can read these without running JavaScript. In a browser, Coupe draws the page itself, and a small script in `index.html` hides the file's text until then, except on the home page.

- `src/lib/pages.ts` holds the site's address and every page's title and description. Add new pages there, or they open as "not found". If the site moves, change `siteAddress`.
- `worker/pageFiles.tsx` makes the files, plus `sitemap.xml`, `robots.txt`, and `404.html`.
- Search engines are asked to list only the home page, the page about AI agents, the privacy policy, and recipes tagged **IBA Cocktail** or **Classic**. The other recipes work as usual but carry `noindex`, because thousands of republished recipes can count as spam. To change the choice, edit `listedTags`.

`npm run dev` doesn't make these files. To see them, run `npm run build` and `npx wrangler dev`.

## Vite and client-side routes

`vite.config.ts` enables the React plugin and Vitest jsdom setup. It also gives the endpoint its list of ingredients and recipes, and runs the endpoint inside `npm run dev`. There are no custom production chunk-size settings. The production command is `npm run build`, and its output directory is `dist`.

The app uses `BrowserRouter` with `/`, `/login`, `/agents`, `/connect`, `/connected-agents`, `/privacy`, `/bar`, `/suggestions`, and `/recipes/:recipeId`. The build makes a file for each of them, and any other address gets `404.html` with a 404 status. A static host must serve `/bar` from `bar.html`, and so on. Cloudflare does this through `wrangler.jsonc`; see **Hosting** below.

## Hosting

Coupe runs on Cloudflare Workers at <https://coupe.migueluy.workers.dev>. The Worker serves the files in `dist` and runs the save endpoint for addresses under `/api/` and the one for AI agents at `/mcp`. `wrangler.jsonc` sets all of this. `public/_headers` keeps other sites from showing Coupe inside their pages. Pages are plain files, so opening them doesn't count toward the Worker's daily request limit; only saves and AI agents do.

Cloudflare's build settings for the `coupe` Worker:

- Repository `yuleugim/coupe`, branch `main`
- Build command `npm run build`
- Deploy command `npx wrangler deploy`
- `VITE_SOURCE_CODE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` under **Settings → Build → Build variables and secrets**

Vite writes those values into the JavaScript during the build. Setting them under the Worker's regular **Variables and Secrets** has no effect, and a changed value needs a new build. Don't commit the values to this repository.

`COUPE_SAVE_KEY` is the opposite: add it under **Settings → Variables and Secrets** with the type **Secret**, not as a build variable.

## Current status and blockers

Checked on 2026-12-23:

- **Verified:** Google login works on the live site. Row Level Security keeps accounts apart when reading: in the live database, one account sees none of another account's ingredients or recipe marks.
- **Verified locally:** with the built Worker, Postgres 16, and PostgREST 14, saving works, unknown items are refused, one account can't remove another's ingredient, and changes sent straight to the database are refused. `npm test` checks the endpoint, but only checks the text of the database rules.
- **Verified locally for agents (2026-12-24):** with the built Worker, Postgres 16, PostgREST 14, and Supabase's own login server, an MCP client connected through `/connect`, read and changed a bar, and lost access as soon as it was disconnected. It could not reach the database directly, recipe marks, another account's bar, or the account itself. The nightly deletion was not run locally.

## License

Coupe is licensed under the GNU Affero General Public License v3 (see `LICENSE`), because it includes AGPL-3.0 recipe data from Indexotica. If you put Coupe online, its complete source code must be available to the people who use it. Publish the code, then set `VITE_SOURCE_CODE_URL` to its address when building, which adds a source link to every page.

## Catalog attribution

800 recipes are generated from the [MIT-licensed Bar Assistant v5 JSON data](https://github.com/bar-assistant/data/tree/v5/data/cocktails) and 2,118 from the [AGPL-3.0-licensed Indexotica data](https://github.com/sboudrias/cocktails). Retain:

- `LICENSE`, which is also Indexotica's license;
- the [Bar Assistant MIT license](https://github.com/bar-assistant/data/blob/v5/LICENSE) and `src/data/bar-assistant-LICENSE.txt`, including the Bar Assistant copyright and MIT permission notice;
- the source registry, per-recipe source links, and references in `src/data/cocktails.json`;
- attribution and reuse notes in each recipe;
- the source review in `src/data/cocktail-source-audit.json`.

Images are omitted. Bar Assistant's descriptions are included, and many come from the page each recipe references. Mixel proprietary recipes, descriptions, and images were not copied.
