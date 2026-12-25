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
| `find_cocktails` | Takes a list of ingredients and returns cocktails: ready to make first, then those that use something from the list, fewest missing first. Can also filter by tasting note and by what a cocktail must or must not include, with or without a list | No |
| `get_recipe` | Takes a recipe id and returns the full recipe with its credits | No |
| `suggest_next_ingredients` | Takes a list of ingredients and returns those that would each make the most new cocktails ready | No |
| `get_my_bar` | Lists the bar saved in the person's account | Yes |
| `find_cocktails_for_my_bar` | Like `find_cocktails`, with the saved bar and the same filters | Yes |
| `suggest_next_ingredients_for_my_bar` | Like `suggest_next_ingredients`, with the saved bar | Yes |
| `add_to_my_bar` | Adds up to 10 ingredients | Yes |
| `remove_from_my_bar` | Removes up to 5 ingredients | Yes |
| `get_my_shopping_list` | Lists the shopping list | Yes |
| `add_to_my_shopping_list` | Adds up to 10 ingredients | Yes |
| `check_off_my_shopping_list` | Moves up to 10 bought ingredients to the bar | Yes |
| `remove_from_my_shopping_list` | Removes up to 5 ingredients without adding them to the bar | Yes |
| `get_my_recipe_marks` | Lists tried, favorite, and rated cocktails and those with a note, up to 200 at a time | Yes |
| `mark_recipe` | Sets or removes the tried and favorite marks of one recipe | Yes |

The tools without an account only read the public recipes. Every answer links to `VITE_SOURCE_CODE_URL`, as the AGPL asks. The tools are in `worker/mcp.ts`.

- **Loose wording:** agents pass on what people say, so `worker/ingredientWords.ts` lets broad words such as "rum" cover the common types. `find_cocktails` says how it read every ingredient. To change what a word covers, edit that file. The site doesn't use it, because people pick exact ingredients there.
- **Searching by taste:** both searches take `tasting_notes`, `must_include`, and `leave_out`, and a cocktail has to pass them all. The agent turns "a smoky sour without egg white" into those; Coupe doesn't read the sentence. `find_cocktails` also works with only filters. It then searches every cocktail and puts those first whose source gives the tasting notes. The code is in `worker/searchFilters.ts`.
- **Tasting notes:** the same ones as on the site, and the answer keeps the source's notes apart from [Coupe's estimates](recipe-data.md). There is no note for sour, so the tool tells agents to use Citrusy and "lemon or lime".
- **Words in filters:** a word covers every ingredient with that word in its name, which is more than in a list of what someone has: "rum" includes overproof rum, and "pineapple" the juice. `filterWords`, `otherThings`, and `madeWith` in `worker/ingredientWords.ts` hold the exceptions, such as groups like "nuts" and "dairy". Leaving out egg white also leaves out whole eggs. A new ingredient that belongs to a group has to be added there by hand.
- **Leaving out:** a cocktail stays when the ingredient is optional or the recipe allows a substitute, and its `notes` say what to do. Only the listed ingredients are checked, not garnishes, steps, or what a liqueur contains, so the tool tells agents to say that when it is about an allergy.
- **Unknown words in filters:** the whole search is refused, because ignoring the word would return drinks with something the person doesn't want.
- **Sugar and simple syrup:** sugar counts as simple syrup, but every affected drink says that the person has to make the syrup first, and how.
- **What a cocktail uses:** a search lists under `uses` which of the person's ingredients go into each cocktail, in the person's own words or as they are named in their bar.
- **What to get next:** the suggestions come from `src/lib/nextIngredients.ts`, which My bar also uses, so a saved bar gets the same numbers in both places. Because of that, sugar doesn't count as simple syrup here. When syrup is suggested to someone with sugar, the answer says how to make it. These are tools of their own, so searches don't spend time on them, and there are two because only one needs a login.
- **Water and ice:** Coupe assumes everyone has them, so they are never missing. An agent that names them gets them back under `everyone_has`, and they aren't added to a bar.
- **Recipe files:** the build writes each recipe to `dist/recipe-data/`, because reading the whole catalog would take longer than a request may on Cloudflare's free plan.
- **Limits:** a search takes up to 100 ingredients and returns up to 25 cocktails, 10 unless the agent asks for more. It includes cocktails that are up to 3 ingredients short, 1 unless the agent asks for more.
- **Requests:** one request can hold up to 20 actions. A larger one is refused as a whole, and the agent is told to send fewer.
- **Changes:** agents can make up to 1,000 changes a day to one account, counted together and from midnight UTC. After that they are told to try again the next day, and can still read. What people change themselves doesn't count, and neither does undoing. The database keeps count in `private.save_agent_change`, from the same notes that Undo uses.

## Agents and accounts

A person can let an agent use their account: see and change the bar, the shopping list, and the tried and favorite marks, and read ratings and notes. When an agent first uses one of those tools, the endpoint answers 401 and points to Supabase's OAuth server, which sends the person to `/connect` (`src/pages/ConnectPage.tsx`) to allow or refuse it. **Connected agents** in settings lists who has access and what they changed, with buttons to disconnect and undo.

- **Which agents:** `src/lib/agents.ts` lists the addresses that may receive a login: Claude, ChatGPT, and apps on the person's own computer, such as Claude Code. Coupe goes by the address, because an app can register under any name.
- **What they can reach:** Supabase gives a connected agent the person's own access, so the database rules limit it. An agent can use `bar_ingredients`, `shopping_items`, and `recipe_marks` only through this endpoint and only while it is connected, and can't use other tables. A new table with personal data needs such a rule too; a test fails without one. An agent can also see the person's name, email address, and profile picture.
- **Ratings and notes:** agents can read them but not change them. There is no tool for it, and a database trigger refuses it. Agents can't delete rows of `recipe_marks` either, because that would remove a note.
- **Earlier connections:** agents that were connected when Coupe offered only the bar got the rest without a new approval, because the only account was the owner's. Before giving agents access to more kinds of data, decide how other people agree to it: Supabase doesn't show `/connect` again to someone who approved an agent before.
- **Changes:** only ingredients in the catalog can be added, and there is no tool to clear a bar. When a word such as "rum" could mean several ingredients, nothing changes for that word and the agent is told to ask. When adding, it gets the common types and any others in the bar, and which of them the person has. When removing, it gets the matching ingredients in the bar. The shopping list works the same way.
- **Undo:** database triggers note each change by an agent in `agent_changes`. Something that an agent moves from the shopping list to the bar is one change, and undoing it puts it back on the list. A nightly `pg_cron` job deletes notes after 30 days.

## Setting up accounts for agents in Supabase

1. Run `supabase/schema.sql`.
2. Check that the project has an asymmetric JWT signing key.
3. Under Authentication → OAuth Server, switch it on, set the authorization path to `/connect`, and allow dynamic client registration.

## Switching agents off

- **Only accounts:** switch the OAuth server off in Supabase. The tools without an account keep working. This stops new logins, but an agent that is already connected may keep access until its current login expires, which can take up to an hour. Disconnecting it in Coupe works right away.
- **Everything:** remove `/mcp` from `run_worker_first` in `wrangler.jsonc`, change `tests/hosting-config.test.ts` to match, and push.

## Trying it locally

`npm run dev` doesn't run this endpoint. Run `npm run build` and `npx wrangler dev`, then connect to `http://localhost:8787/mcp`.

## What was checked

Locally on 2026-12-24, with the built Worker, Postgres 16, PostgREST 14, and Supabase's own login server: an MCP client connected through `/connect`, read and changed a bar, and lost access as soon as it was disconnected. It could not reach the database directly, recipe marks, another account's bar, or the account itself. The nightly deletion was not run. Accounts have not been tried with ChatGPT.

The shopping list and marks came later. Their database rules are tested in Postgres by `tests/database-access.test.ts`, and the tools with a stand-in for the database.
