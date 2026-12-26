# Coupe

Coupe finds cocktails that people can make from the ingredients in their home bar. Try it at <https://coupe.migueluy.workers.dev>.

![Coupe's suggestions, with cocktails that are ready to make shown as cards with a drawing of each drink](docs/images/coupe.webp)

- It has 2,918 recipes from two open collections.
- **Pick for me** opens a random cocktail that is ready to make, more often one that isn't marked as tried.
- Recipe pages show similar drinks, with those you can make first.
- It works right away without an account, with the bar saved in the browser. Signing in with Google keeps the bar in an account.
- It can be installed on a phone or computer, where it also opens without a connection.
- [AI agents](docs/agents.md) can use it too, over MCP.

It is built with Vite, React, and TypeScript. A Cloudflare Worker serves the site, saves changes, and answers AI agents, and Supabase handles sign-in and saved data.

## Documentation

| Document | What it covers |
| --- | --- |
| [Recipe data](docs/recipe-data.md) | Where the recipes come from, how the two sources are combined, and how to rebuild or update them |
| [Accounts and saving](docs/accounts.md) | Google sign-in, using Coupe without an account, and the endpoint and key that save changes |
| [AI agents](docs/agents.md) | Connecting an agent, the MCP tools, how agents reach an account, and how to set that up or switch it off |
| [Website and hosting](docs/website.md) | Pages, search engines, themes, names, measurements, servings, the installed app, feedback, and Cloudflare |
| [Monitoring](docs/monitoring.md) | Where to look when something breaks: logs, uptime checks, errors in the browser, and visits |
| [Architecture](docs/architecture.md) | Why Coupe is built this way, and what each file does |

## Local setup

You need Node.js 22.22.2 or later in version 22, 24.15 or later in version 24, or 26 and up.

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a Supabase project and set up Google login; see [Signing in](docs/accounts.md#signing-in).
3. Run `supabase/schema.sql` in the Supabase SQL editor. It creates the tables for bars, shopping lists, tried and favorite recipes with ratings and notes, and what AI agents changed, together with their access rules. It is safe to run again on an existing project.
4. Copy `.env.example` to `.env.local`. On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   On macOS or Linux, use `cp .env.example .env.local`. Replace the placeholders with the public Supabase settings:

   ```text
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

   To save changes to an account while developing, also set `COUPE_SAVE_KEY`; see [Saving changes](docs/accounts.md#saving-changes). Without an account, saving works without it.

   `.env.local` is gitignored. The URL and anon key are public browser configuration, but don't commit their values to this repository. Never put a Supabase service-role key, test-user password, or hosting token in frontend code or a `VITE_` variable.
5. Start the app:

   ```sh
   npm run dev
   ```

   Vite normally serves the app at `http://localhost:5173`, unless that port is already in use.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app and the save endpoint. It doesn't run the endpoint for AI agents, make the page files, or open offline |
| `npm test` | Runs the tests with Vitest |
| `npm run validate:cocktails` | Checks both recipe catalogs: their structure, ingredient names, ranking examples, credits, and license notices |
| `npm run build` | Checks the types, then builds the site into `dist` and the Worker into `dist-worker` |
| `npx wrangler dev` | Runs the last build as Cloudflare would, with both endpoints, at `http://localhost:8787`. It reads `COUPE_SAVE_KEY` from `.env.local` |
| `npm run preview` | Serves only the files in `dist`, so it can't save to an account or answer agents |

The commands for recipe data are in [Recipe data](docs/recipe-data.md#commands).

The build warns about large chunks. The largest is the recipe catalog, about 5 MB (650 kB gzip), which loads after the home page's introduction.

## License

Coupe is licensed under the GNU Affero General Public License v3 (see `LICENSE`), because it includes AGPL-3.0 recipe data from Indexotica. If you put Coupe online, its complete source code must be available to the people who use it. Publish the code, then set `VITE_SOURCE_CODE_URL` to its address when building, which adds a source link to the site and to answers for AI agents.

The recipes come from [Bar Assistant](https://github.com/bar-assistant/data/tree/v5/data/cocktails) (MIT) and [Indexotica](https://github.com/sboudrias/cocktails) (AGPL-3.0). See [Credits and licenses](docs/recipe-data.md#credits-and-licenses) for what has to stay in place.
