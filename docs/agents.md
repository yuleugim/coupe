# AI agents

AI agents can ask Coupe what someone can make, over the [Model Context Protocol](https://modelcontextprotocol.io) (MCP). The address is `https://coupe.migueluy.workers.dev/mcp`.

In Claude, add it as a custom connector that signs in when needed. In Claude Code, run:

```sh
claude mcp add --transport http coupe https://coupe.migueluy.workers.dev/mcp
```

Finding cocktails needs no account. Using a saved bar, shopping list, or marks does, which hasn't been tried with ChatGPT yet.

**After an update, use a new chat.** A chat that is already open can keep Coupe's old list of tools, so new ones seem to be missing.

The page at `/agents` (`src/pages/AgentsPage.tsx`) explains this to visitors, so keep its steps for Claude and ChatGPT up to date.

## Tools

| Tool | What it does | Needs an account |
| --- | --- | --- |
| `find_cocktails` | Takes a list of ingredients and returns cocktails: ready to make first, then those that use something from the list, fewest missing first. Can also filter by tasting note and by what a cocktail must or must not include, with or without a list | No |
| `get_recipe` | Takes the name of a drink or a recipe id and returns the full recipe with its credits, or a list to choose from when the name isn't clear | No |
| `find_similar_cocktails` | Takes a drink's name or id and returns the ones most like it. With a list of ingredients, those that are ready to make come first | No |
| `suggest_next_ingredients` | Takes a list of ingredients and returns those that would each make the most new cocktails ready | No |
| `get_my_bar` | Lists the bar saved in the person's account | Yes |
| `find_cocktails_for_my_bar` | Like `find_cocktails`, with the saved bar and the same filters | Yes |
| `find_similar_cocktails_for_my_bar` | Like `find_similar_cocktails`, with the saved bar | Yes |
| `suggest_next_ingredients_for_my_bar` | Like `suggest_next_ingredients`, with the saved bar | Yes |
| `add_to_my_bar` | Adds up to 10 ingredients | Yes |
| `remove_from_my_bar` | Removes up to 5 ingredients | Yes |
| `get_my_shopping_list` | Lists the shopping list | Yes |
| `add_to_my_shopping_list` | Adds up to 10 ingredients | Yes |
| `check_off_my_shopping_list` | Moves up to 10 bought ingredients to the bar | Yes |
| `remove_from_my_shopping_list` | Removes up to 5 ingredients without adding them to the bar | Yes |
| `get_my_recipe_marks` | Lists tried, favorite, and rated cocktails and those with a note, up to 200 at a time | Yes |
| `mark_recipe` | Sets or removes the tried and favorite marks, the rating, and the note of one recipe, all in one call | Yes |

The tools are in `worker/mcp.ts`. Every answer links to `VITE_SOURCE_CODE_URL`, as the AGPL asks.

### Ingredients

- **Loose wording:** agents pass on what people say, so `worker/ingredientWords.ts` lets broad words such as "rum" cover the common types. `find_cocktails` says how it read every ingredient. To change what a word covers, edit that file. A bar on the site doesn't use it, because people pick exact ingredients there, but the groups in the site's filters do.
- **Sugar and simple syrup:** a search counts sugar as simple syrup, but every affected drink says that the person has to make the syrup first, and how. Suggestions for what to get next don't count it, so that a saved bar gets the same numbers as on My bar. They explain how to make syrup instead.
- **Water and ice:** Coupe assumes everyone has them, so they are never missing and aren't added to a bar. An agent that names them gets them back under `everyone_has`.
- **What a cocktail uses:** a search lists under `uses` which of the person's ingredients go into each cocktail, in their own words or as they are named in their bar.

### Finding a drink by name

`get_recipe` and the tools for similar drinks ignore capitals, accents, punctuation, spaces, and small words such as "the". A small spelling mistake is forgiven: "Negorni" finds the Negroni, with a note that it was spelled differently. When several drinks fit, such as "Corpse Reviver", the agent gets up to 8 to choose from. A different name, such as "Godmother" for the Godfather, only gives suggestions. A name finds the drink's first recipe, and a name with a source, such as "Mai Tai, Smuggler's Cove", that [version](website.md#versions-of-a-drink). The answer lists the others with what differs. The code is in `worker/findByName.ts`.

A recipe that only has a video to show how it is made has no `steps`, but `steps_in_video` with the link. The tool tells agents to pass that on and never to make up steps.

### Similar drinks

An agent gets up to three drinks, the same ones as on the drink's [recipe page](website.md#similar-drinks), which explains how they are chosen.

### Searching by taste

Both searches take `tasting_notes`, `must_include`, and `leave_out`, and a cocktail has to pass them all. The agent turns "a smoky sour without egg white" into those; Coupe doesn't read the sentence. With only filters, `find_cocktails` searches every cocktail and puts those first whose source gives the tasting notes. The code is in `worker/searchFilters.ts`.

- **Tasting notes:** the same ones as on the site. The answer keeps the source's notes apart from [Coupe's estimates](recipe-data.md#tasting-notes). There is no note for sour, so the tool tells agents to use Citrusy and "lemon or lime".
- **Words in filters:** a word covers every ingredient with that word in its name, which is more than in a list of what someone has: "rum" includes overproof rum, and "pineapple" the juice. `filterWords`, `otherThings`, and `madeWith` in `worker/ingredientWords.ts` hold the exceptions, such as groups like "nuts" and "dairy". A new ingredient that belongs to a group has to be added there by hand.
- **Leaving out:** a cocktail stays when the ingredient is optional or the recipe allows a substitute, and its `notes` say what to do. Leaving out egg white also leaves out whole eggs. Only the listed ingredients are checked, not garnishes, steps, or what a liqueur contains, so the tool tells agents to say that when it is about an allergy.
- **Unknown words:** the whole search is refused, because ignoring the word would return drinks with something the person doesn't want.

### Limits

- **Searches:** up to 100 ingredients in, and up to 25 cocktails out, 10 unless the agent asks for more. A cocktail can be up to 3 ingredients short, 1 unless the agent asks for more.
- **Requests:** one request can hold up to 20 actions. A larger one is refused as a whole, and the agent is told to send fewer.
- **Changes:** agents can make up to 1,000 changes a day to one account, counted together and from midnight UTC. After that they can still read. What people change themselves doesn't count, and neither does undoing. The limit is in `private.save_agent_change` in `supabase/schema.sql`.
- **Time:** the build writes each recipe to `dist/recipe-data/`, because reading the whole catalog would take longer than a request may on Cloudflare's free plan.

## Agents and accounts

A person can let an agent use their account: see and change the bar, the shopping list, the tried and favorite marks, and ratings and notes. When an agent first uses one of those tools, the endpoint answers 401 and points to Supabase's OAuth server, which sends the person to `/connect` (`src/pages/ConnectPage.tsx`) to allow or refuse it. **Connected agents** in settings lists who has access and what they changed, with buttons to disconnect and undo.

- **Which agents:** `src/lib/agents.ts` lists the addresses that may receive a login: Claude, ChatGPT, and apps on the person's own computer, such as Claude Code. Coupe goes by the address, because an app can register under any name.
- **What they can reach:** Supabase gives a connected agent the person's own access, so the database rules limit it. An agent can use `bar_ingredients`, `shopping_items`, and `recipe_marks` only through this endpoint and only while it is connected, and can't use other tables. It can also see the person's name, email address, and profile picture.
- **Adding data:** a new table with personal data needs such a rule too; a test fails without one. Before giving agents access to more kinds of data, decide how people agree to it, because Supabase doesn't show `/connect` again to someone who approved an agent before.
- **Ratings and notes:** a new note goes on a new line below the old one, unless the agent says that the person wants to replace it. A note that would get longer than 500 characters is refused with everything else in that call. Agents can't delete rows of `recipe_marks`, because that would remove a rating and note without a way to undo it.
- **Changes:** only ingredients in the catalog can be added, and there is no tool to clear a bar. When a word such as "rum" could mean several ingredients, nothing changes for that word, and the agent gets the choices and is told to ask.
- **Undo:** database triggers record each change by an agent in `agent_changes`. Saving a mark, a rating, and a note together counts as three changes, which can be undone separately. For a rating or note, the record holds the old and the new one, and undoing does nothing if it was changed again since. Something that an agent moves from the shopping list to the bar is one change, and undoing it puts it back on the list. A nightly `pg_cron` job deletes changes from the record after 30 days.

## Setting up accounts for agents in Supabase

1. Run `supabase/schema.sql`.
2. Check that the project has an asymmetric JWT signing key.
3. Under Authentication → OAuth Server, switch it on, set the authorization path to `/connect`, and allow dynamic client registration.

## Switching agents off

- **Only accounts:** switch the OAuth server off in Supabase. The tools without an account keep working. This stops new logins, but an agent that is already connected may keep access until its current login expires, which can take up to an hour. Disconnecting it in Coupe works right away.
- **Everything:** remove `/mcp` from `run_worker_first` in `wrangler.jsonc`, change `tests/hosting-config.test.ts` to match, and push.

## Trying it locally

`npm run dev` doesn't run this endpoint. Run `npm run build` and `npx wrangler dev`, then connect to `http://localhost:8787/mcp`.
