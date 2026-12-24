# Website and hosting

## Pages

The app uses `BrowserRouter` with `/`, `/login`, `/agents`, `/connect`, `/connected-agents`, `/privacy`, `/bar`, `/suggestions`, and `/recipes/:recipeId`. The build makes a file for each of them, such as `dist/recipes/negroni.html`, with its own title and description. The home page, `/agents`, `/privacy`, and the recipes also have their text in the file. Search engines, AI tools, and link previews can read these without running JavaScript.

In a browser, Coupe draws the page itself, and a small script in `index.html` hides the file's text until then, except on the home page.

- `src/lib/pages.ts` holds the site's address and every page's title and description. A new page needs a route in `src/App.tsx` and an entry here, or its address opens as "not found". If the site moves, change `siteAddress`.
- `worker/pageFiles.tsx` makes the files, plus `sitemap.xml`, `robots.txt`, and `404.html`.
- The home page's introduction is in both `index.html` and `src/components/HomeIntro.tsx`. A test fails when they differ, so change both.
- Google sign-in requires the privacy policy, so update `src/pages/PrivacyPage.tsx` when the app stores something new or uses a new service.

`npm run dev` doesn't make these files. To see them, run `npm run build` and `npx wrangler dev`.

## Search engines

Search engines are asked to list only the home page, the page about AI agents, the privacy policy, and recipes tagged **IBA Cocktail** or **Classic**. That is 124 pages now, 121 of them recipes, and the sitemap lists the same ones. The other recipes work as usual but carry `noindex`, because thousands of republished recipes can count as spam. To change the choice, edit `listedTags` in `src/lib/pages.ts`.

The `google-site-verification` tag in `index.html` proves to Google Search Console who owns the site. Removing it ends that.

## Themes

The settings button in the header opens a panel with four themes: **Match my device** (the default), **Light**, **Dark**, and **Cyberpunk**. Matching the device shows Light or Dark, and changes along with the device.

The choice is kept in the browser's local storage, under the key `coupe-theme`, for guests and accounts alike. Each device can therefore have its own, and it applies before the page first draws. It never reaches the database.

Each theme is a block of tokens at the top of `src/styles.css`; Light and Dark also share one. To add another, add a block there and its name in `src/lib/theme.ts`, `src/components/Settings.tsx`, and the script in `index.html`. `tests/theme.test.tsx` checks that the text in Light and Dark is readable. It doesn't check Cyberpunk, so add a new theme to that test. Tasting notes share one lightness per theme, `--note-lightness`, and `tests/build-tasting-notes.test.js` checks them in all three.

## Measurements

The same panel sets how recipes show their amounts: **As written** (the default), **Metric (ml)**, or **Imperial (oz)**. The choice is kept like the theme, under the key `coupe-measures`. `src/lib/measures.ts` holds the rules, and converts only when a recipe is drawn, so the recipe data, the pages' files, and what AI agents get stay as the source wrote them.

- An ounce counts as 30 ml, as bartenders do, so 15, 30, 45, and 60 ml are exactly ½, 1, 1½, and 2 oz.
- Other amounts become ones a jigger can measure, not exact decimals. Metric uses steps of 2.5 ml, or 5 ml from 100 ml up. Imperial uses quarters and thirds of an ounce, and teaspoons up to 5 ml. When a step is more than 5% off, whole millilitres or eighths of an ounce are used.
- In metric, ounces of solids such as sugar become grams, and cups of liquid become 240 ml. A new recipe that measures another solid in ounces or cups needs its name in `solids`.
- Spoons, dashes, parts, and counted items keep their unit, because bar spoons and dashes have no fixed size.
- Text isn't converted, because it also mentions sizes of glasses and bottles. A line under the steps says so when they use the other system. Recipes for homemade ingredients also stay as written.

`tests/measures.test.tsx` checks that converting keeps every recipe's proportions.

## Hosting

Coupe runs on Cloudflare Workers at <https://coupe.migueluy.workers.dev>. `wrangler.jsonc` sets how addresses are answered:

| Address | Answered by |
| --- | --- |
| `/api/*` | The Worker, which saves changes; see [Accounts and saving](accounts.md#saving-changes) |
| `/mcp` and `/.well-known/oauth-protected-resource*` | The Worker, for [AI agents](agents.md) |
| Everything else | A file in `dist`, so `/bar` gives `bar.html`. Without a match, `404.html` with a 404 status |

Pages are plain files, so opening them doesn't count toward the Worker's daily request limit; only saves and AI agents do. `public/_headers` keeps other sites from showing Coupe inside their pages.

Every push to `main` builds and deploys the live site. Cloudflare's build settings for the `coupe` Worker:

- Repository `yuleugim/coupe`, branch `main`
- Build command `npm run build`
- Deploy command `npx wrangler deploy`
- `VITE_SOURCE_CODE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` under **Settings → Build → Build variables and secrets**

Vite writes those values into the JavaScript during the build. Setting them under the Worker's regular **Variables and Secrets** has no effect, and a changed value needs a new build. Don't commit the values to this repository.

`COUPE_SAVE_KEY` is the opposite: add it under **Settings → Variables and Secrets** with the type **Secret**, not as a build variable.
