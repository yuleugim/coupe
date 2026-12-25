# AI agents

AI agents can ask Coupe what someone can make, over the [Model Context Protocol](https://modelcontextprotocol.io) (MCP). The address is `https://coupe.migueluy.workers.dev/mcp`.

In Claude, add it as a custom connector that signs in when needed. In Claude Code, run:

```sh
claude mcp add --transport http coupe https://coupe.migueluy.workers.dev/mcp
```

The page at `/agents` (`src/pages/AgentsPage.tsx`) explains this to visitors, so keep its steps for Claude and ChatGPT up to date. The header, the footer, and the home page link to it.

## Tools

| Tool | What it does | Needs an account |
| --- | --- | --- |
| `find_cocktails` | Takes a list of ingredients and returns cocktails: ready to make first, then those that use something from the list, fewest missing first | No |
| `get_recipe` | Takes a recipe id and returns the full recipe with its credits | No |
| `suggest_next_ingredients` | Takes a list of ingredients and returns those that would each make the most new cocktails ready | No |
| `get_my_bar` | Lists the bar saved in the person's account | Yes |
| `find_cocktails_for_my_bar` | Like `find_cocktails`, with the saved bar | Yes |
| `suggest_next_ingredients_for_my_bar` | Like `suggest_next_ingredients`, with the saved bar | Yes |
| `add_to_my_bar` | Adds up to 10 ingredients | Yes |
| `remove_from_my_bar` | Removes up to 5 ingredients | Yes |

The tools without an account only read the public recipes. Every answer links to `VITE_SOURCE_CODE_URL`, as the AGPL asks. The tools are in `worker/mcp.ts`.

- **Loose wording:** agents pass on what people say, so `worker/ingredientWords.ts` lets broad words such as "rum" cover the common types. `find_cocktails` says how it read every ingredient. To change what a word covers, edit that file. The site doesn't use it, because people pick exact ingredients there.
- **Sugar and simple syrup:** sugar counts as simple syrup, but every affected drink says that the person has to make the syrup first, and how.
- **What a cocktail uses:** a search lists under `uses` which of the person's ingredients go into each cocktail, in the person's own words or as they are named in their bar.
- **What to get next:** the suggestions come from `src/lib/nextIngredients.ts`, which My bar also uses, so a saved bar gets the same numbers in both places. Because of that, sugar doesn't count as simple syrup here. When syrup is suggested to someone with sugar, the answer says how to make it. These are tools of their own, so searches don't spend time on them, and there are two because only one needs a login.
- **Water and ice:** Coupe assumes everyone has them, so they are never missing. An agent that names them gets them back under `everyone_has`, and they aren't added to a bar.
- **Recipe files:** the build writes each recipe to `dist/recipe-data/`, because reading the whole catalog would take longer than a request may on Cloudflare's free plan.
- **Limits:** a search takes up to 100 ingredients and returns up to 25 cocktails, 10 unless the agent asks for more. It includes cocktails that are up to 3 ingredients short, 1 unless the agent asks for more.
- **No rate limit:** a refused request would count toward the Worker's daily limit just the same. If agents use up that limit, saving to accounts stops until midnight UTC while the pages keep working.

## Agents and saved bars

A person can let an agent see and change the bar in their account. When an agent first uses one of those tools, the endpoint answers 401 and points to Supabase's OAuth server, which sends the person to `/connect` (`src/pages/ConnectPage.tsx`) to allow or refuse it. **Connected agents** in settings lists who has access and what they changed, with buttons to disconnect and undo.

- **Which agents:** `src/lib/agents.ts` lists the addresses that may receive a login: Claude, ChatGPT, and apps on the person's own computer, such as Claude Code. Coupe goes by the address, because an app can register under any name.
- **What they can reach:** Supabase gives a connected agent the person's own access, so the database rules limit it. An agent can use `bar_ingredients` only through this endpoint and only while it is connected, and can't use other tables. A new table with personal data needs such a rule too; a test fails without one. An agent can also see the person's name, email address, and profile picture.
- **Changes:** only ingredients in the catalog can be added, and there is no tool to clear a bar. When a word such as "rum" could mean several ingredients, nothing changes for that word and the agent is told to ask. When adding, it gets the common types and any others in the bar, and which of them the person has. When removing, it gets the matching ingredients in the bar.
- **Undo:** a database trigger notes each change by an agent in `agent_changes`. A nightly `pg_cron` job deletes notes after 30 days.

## Setting up saved bars in Supabase

1. Run `supabase/schema.sql`.
2. Check that the project has an asymmetric JWT signing key.
3. Under Authentication → OAuth Server, switch it on, set the authorization path to `/connect`, and allow dynamic client registration.

## Switching agents off

- **Only saved bars:** switch the OAuth server off in Supabase. The tools without an account keep working. This stops new logins, but an agent that is already connected may keep access until its current login expires, which can take up to an hour. Disconnecting it in Coupe works right away.
- **Everything:** remove `/mcp` from `run_worker_first` in `wrangler.jsonc`, change `tests/hosting-config.test.ts` to match, and push.

## Trying it locally

`npm run dev` doesn't run this endpoint. Run `npm run build` and `npx wrangler dev`, then connect to `http://localhost:8787/mcp`.

## What was checked

Locally on 2026-12-24, with the built Worker, Postgres 16, PostgREST 14, and Supabase's own login server: an MCP client connected through `/connect`, read and changed a bar, and lost access as soon as it was disconnected. It could not reach the database directly, recipe marks, another account's bar, or the account itself. The nightly deletion was not run. Saved bars have not been tried with ChatGPT.
