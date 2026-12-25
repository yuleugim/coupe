# Accounts and saving

Coupe works without an account. Signing in keeps a person's bar, shopping list, and tried and favorite recipes, ratings, and notes in Supabase, so they are the same on every device.

## Signing in

Google is the only way to log in, and the first login creates the account.

To set up Google for a Supabase project:

1. In Google Auth Platform, create an OAuth client of type **Web application**. Add the app's address as an authorized JavaScript origin, and `https://your-project.supabase.co/auth/v1/callback` as an authorized redirect URI. Request only `openid`, `userinfo.email`, and `userinfo.profile`, and publish the app so anyone can use it. Google requires a public privacy policy, which is at `/privacy`.
2. In Supabase, under Authentication → Providers → Google, switch it on and add the client ID and secret. The secret belongs only there, never in this repository. Switch the **Email** provider off, because the app doesn't use it.
3. In Supabase, under Authentication → URL Configuration, set the Site URL to the app's address and add that address followed by `/**` to the redirect URLs. For local development, also add `http://localhost:5173/**`. Without it, people come back to the Site URL instead of the page they asked for.

## Using Coupe without an account

Everyone who isn't signed in is a guest, and gets every page without passing the login page. For guests, the suggestions are the home page at `/`, with a short introduction and the ingredient picker on top. Signed-in people go from `/` to `/suggestions`. Connected agents need an account, so that page only asks guests to sign in.

A guest's bar, shopping list, and marks, which include ratings and notes, stay in the browser's local storage, under the key `coupe-guest`, and never reach the save endpoint or the database.

An account comes before data in the browser. When a guest signs in:

- If the account has a bar, a shopping list, or marks, Coupe uses those. The guest's data stays in the browser, unused, until someone uses Coupe signed out there again.
- If the account is empty, Coupe copies the guest's data into it through the save endpoint and then removes it from the browser. If the copy is interrupted, it continues on the next visit.

The installed app also keeps a copy of an account for opening it offline; see [Installed app](website.md#installed-app).

## Saving changes

The app reads an account's data from Supabase directly, but saves through an endpoint in the same Cloudflare Worker that serves the site. The code is in `worker/handleRequest.ts`.

| Request | Saves |
| --- | --- |
| `POST /api/bar-ingredients` with `{ "ingredient": "lime juice" }` | An ingredient, by its normalized name |
| `DELETE /api/bar-ingredients/:id` | The removal of an ingredient |
| `POST /api/shopping-items` with `{ "ingredients": ["gin", "campari"] }` | Up to 50 ingredients on the shopping list, all or none |
| `DELETE /api/shopping-items/:id` | The removal of an ingredient from the shopping list |
| `PUT /api/recipe-marks` with `{ "recipeId": "negroni", "mark": "tried", "value": true }` | A tried or favorite mark |
| `PUT /api/recipe-marks` with `{ "recipeId": "negroni", "mark": "rating", "value": 4 }` | A rating from 1 to 5, or `null` to remove it |
| `PUT /api/recipe-marks` with `{ "recipeId": "negroni", "mark": "note", "value": "Less syrup" }` | A note of up to 500 characters, or empty text to remove it |
| `POST /api/agent-changes/:id/undo` | The undoing of a change by an AI agent |

Ticking something off the shopping list saves it to the bar with the first request. A database trigger then takes it off the list in the same transaction, also when it was added in the ingredient picker or by an AI agent.

The endpoint accepts only ingredients and recipes in `src/data`. Notes are the only free text. The build takes that list from the same files as the app, so there is nothing extra to update. It then forwards the change to Supabase with the person's own login and a **save key**. The database accepts a change only with both, and only to that person's rows. The save key alone gives no access to anyone's data, so the endpoint needs no service-role key.

AI agents can't use these addresses. They have their own tools; see [AI agents](agents.md).

### Creating a save key

Run this in the Supabase SQL editor. It shows the key once and stores only a hash:

```sql
select private.new_save_key('cloudflare');
```

Add it to the Worker as a secret named `COUPE_SAVE_KEY`; see [Hosting](website.md#hosting).

For local development, create another with `new_save_key('local')` and put it in `.env.local`. Both `npm run dev` and `npx wrangler dev` read it there.

Running a line again replaces the key with that name, and the old one stops working. For `cloudflare`, that stops saving on the live site until the Worker has the new key.

## What was checked

- **On the live site (2026-12-23):** Google login works. Row Level Security keeps accounts apart when reading: one account sees none of another account's ingredients or recipe marks.
- **Locally (2026-12-23):** with the built Worker, Postgres 16, and PostgREST 14, saving works, unknown items are refused, one account can't remove another's ingredient, and changes sent straight to the database are refused.

`npm test` checks the endpoint and the text of the database rules. It also runs `supabase/schema.sql` in PGlite, a Postgres that needs no installation, to check who can read and change shopping lists, ratings, and notes. Supabase's own parts are stand-ins there, so after changing the schema, also try it in a real project.
