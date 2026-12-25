# Website and hosting

## Pages

The app uses `BrowserRouter` with `/`, `/login`, `/agents`, `/connect`, `/connected-agents`, `/privacy`, `/bar`, `/suggestions`, and `/recipes/:recipeId`. The build makes a file for each of them, such as `dist/recipes/negroni.html`, with its own title and description. The home page, `/agents`, `/privacy`, and the recipes also have their text in the file. Search engines, AI tools, and link previews can read these without running JavaScript.

In a browser, Coupe draws the page itself, and a small script in `index.html` hides the file's text until then, except on the home page.

- `src/lib/pages.ts` holds the site's address and every page's title and description. A new page needs a route in `src/App.tsx` and an entry here, or its address opens as "not found". If the site moves, change `siteAddress`.
- `worker/pageFiles.tsx` makes the files, plus `sitemap.xml`, `robots.txt`, and `404.html`.
- The home page's introduction is in both `index.html` and `src/components/HomeIntro.tsx`. A test fails when they differ, so change both. Once a guest's bar has something in it, only the heading stays; the script in `index.html` hides the rest before the page first draws.
- Google sign-in requires the privacy policy, so update `src/pages/PrivacyPage.tsx` when the app stores something new or uses a new service.

`npm run dev` doesn't make these files. To see them, run `npm run build` and `npx wrangler dev`.

## Search engines

Search engines are asked to list only the home page, the page about AI agents, the privacy policy, and recipes tagged **IBA Cocktail** or **Classic**. That is 124 pages now, 121 of them recipes, and the sitemap lists the same ones. The other recipes work as usual but carry `noindex`, because thousands of republished recipes can count as spam. To change the choice, edit `listedTags` in `src/lib/pages.ts`.

The `google-site-verification` tag in `index.html` proves to Google Search Console who owns the site. Removing it ends that.

## Themes

The settings, in the header or in the menu on phones, have four themes: **Match my device** (the default), **Light**, **Dark**, and **Cyberpunk**. Matching the device shows Light or Dark, and changes along with the device.

The choice is kept in the browser's local storage, under the key `coupe-theme`, for guests and accounts alike. Each device can therefore have its own, and it applies before the page first draws. It never reaches the database.

Light and Dark are one look, "Back bar": dark wood, paper cards that stand on a shelf, and the drink's glass on each card and beside the name on a recipe page. Cyberpunk's cards have the glass too, drawn without curves; `angularGlasses` in `src/components/RecipeIcon.tsx` holds those drawings, so a new glass needs one there. The glow is the drink: the first closed shape of each drawing is the bowl, and `CardGlass` fills it. `src/components/GlassIce.tsx` puts the recipe's ice in it: cubes, one large cube, crushed ice, or the soft top of a blended drink. It works out the place from the shape of the bowl, so a new glass needs nothing for it, except that one you can't see into goes in the `opaque` list. Each theme is a block of tokens at the top of `src/styles.css`; Light and Dark also share one, and the rules that only they have are in one section below. Red is only for errors and favorites there, small text is at least 13 pixels, and only the name Coupe is in capitals. `.back-bar-only` hides something in Cyberpunk, and `.cyberpunk-only` hides it in the other two.

Headings in Light and Dark use Libre Bodoni. Coupe serves it from `src/fonts`, because pages may not load anything from other sites, and its license is `public/libre-bodoni-license.txt`. To add another, add a block there and its name in `src/lib/theme.ts`, `src/components/Settings.tsx`, and the script in `index.html`, which also sets the page's plain color until the styles arrive. `tests/theme.test.tsx` checks that the text in Light and Dark is readable. It doesn't check Cyberpunk, so add a new theme to that test. Tasting notes share one lightness per theme, `--note-lightness`, and `tests/build-tasting-notes.test.js` checks them in all three.

## Ingredient names

The sources write names such as "Light Rum". Coupe shows "Light rum", but keeps saving and matching the source's name, so saved bars and lists stay valid. `src/lib/ingredientNames.ts` holds the rules, and a list of products and places that keep their capitals. Add a name there when a new recipe brings one that should.

## Adding ingredients

Picking an ingredient adds it right away. A guest whose bar is empty also gets six common bottles to tap; they are listed in `src/components/BarEditor.tsx`.

## Measurements

The same panel sets how recipes show their amounts: **As written** (the default), **Metric (ml)**, or **Imperial (oz)**. The choice is kept like the theme, under the key `coupe-measures`. `src/lib/measures.ts` holds the rules, and converts only when a recipe is drawn, so the recipe data, the pages' files, and what AI agents get stay as the source wrote them.

- An ounce counts as 30 ml, as bartenders do, so 15, 30, 45, and 60 ml are exactly ½, 1, 1½, and 2 oz.
- Other amounts become ones a jigger can measure, not exact decimals. Metric uses steps of 2.5 ml, or 5 ml from 100 ml up. Imperial uses quarters and thirds of an ounce, and teaspoons up to 5 ml. When a step is more than 5% off, whole millilitres or eighths of an ounce are used.
- In metric, ounces of solids such as sugar become grams, and cups of liquid become 240 ml. A new recipe that measures another solid in ounces or cups needs its name in `solids`.
- Spoons, dashes, parts, and counted items keep their unit, because bar spoons and dashes have no fixed size.
- Text isn't converted, because it also mentions sizes of glasses and bottles. A line under the steps says so when they use the other system. Recipes for homemade ingredients also stay as written.

`tests/measures.test.tsx` checks that converting keeps every recipe's proportions.

## Servings

The control above a recipe changes how many servings the amounts are for, from 1 to 99. It starts at the recipe's own number, where every amount stays exactly as it was. `src/lib/servings.ts` holds the rules. It scales the source's amount and rounds once, in whichever measurements are chosen.

- Poured amounts use the same jigger sizes as above. Small ones become teaspoons, and many teaspoons become tablespoons, then cups, or millilitres in metric.
- Dashes are rounded to halves below 3. Drops, pinches, leaves, eggs, and other pieces stay whole. When a whole number would be far off, both neighbors are shown, such as "1 to 2".
- What is too little to measure shows as "less than" the smallest measure, and half an egg as "about half".
- Top-ups, rinses, sprays, and floats are for one glass, so they stay the same and say "each". Missing amounts stay missing.
- Ranges in notes scale too. Other amounts in notes, and numbered garnishes of a punch, say how many servings they are for. Steps don't change, and a line under them says so when they give amounts.
- Bar Assistant doesn't say how many servings its recipes make. A recipe that pours more than 600 ml without saying so counts **batches** instead, because "1 serving" would be wrong.

The number is not saved. It lasts from the recipe panel to the full page and the mixing view, and starts over once another recipe opens. The recipes' files have no control, so they say what the recipe makes instead.

## Mixing view

**Start mixing**, next to Tried and Favorite, fills the screen with one page in large text: the ingredients, the glass, the garnish, and then the steps. The amounts are for the servings and measurements that were chosen.

The screen stays on while the view is open, through the browser's Screen Wake Lock. The browser lets go of it whenever people switch to another app, so `src/components/useScreenAwake.ts` asks again when they return. A phone can refuse, for example to save battery, and older browsers can't do it at all. A line in the view then says that the screen may turn off.

The view is a step in the browser's history, so Back closes it. The servings are kept there too, because phones reload pages that were in the background. Nothing is saved to the account or local storage.

## Installed app

People can install Coupe, which adds an icon that opens it in its own window, also without a connection. The header has an **Install** button in Chrome, Edge, and similar browsers. On iPhones and iPads, where a page can't start it, the same button opens a box that explains the Share menu. It isn't there inside the installed app or in browsers that don't offer installing to pages, though some of those have it in their own menu. On an iPhone or iPad the installed app has its own storage, so a guest's bar doesn't come along.

Only installed apps keep anything for later. Someone who just visits gets no service worker and no copy of their account, so nothing changes for them.

| Part | Kept on the device | Where |
| --- | --- | --- |
| The app and all recipes, about 6 MB (850 kB to download) | From the first time the installed app opens with a connection | The service worker, `src/serviceWorker.js`, served as `/sw.js` |
| A copy of the account's bar, shopping list, and marks | Each time they load; removed when logging out | Local storage, under `coupe-offline-copy`; `src/lib/offlineCopy.ts` |
| A guest's data | As always | Local storage, under `coupe-guest` |

Without a connection, guests can do everything. Signed-in people can look at everything but not change it, and a line at the top of the page says so. Changes aren't kept for later, because they could then be lost or undo what was changed on another device. Logging out needs a connection too, because Supabase has to end the login.

### New versions

- Pages come from the network first. The kept page opens only when there is no connection or it takes more than 4 seconds, so reloading always gets the newest version.
- An installed app can stay open for days and has no reload button. It looks for a new version each time someone returns to it, and then offers to update.
- The build puts the names of the app's files and a version into `/sw.js`. A new build therefore has a new service worker, which downloads only the files that changed and then removes the old ones. The recipes are a file of their own, so most updates don't download them again.
- A page that was open during an update can ask for a part that no longer exists. It then reloads once.

The service worker answers only for the app's own files and for opening pages. `/api/`, `/mcp`, `/.well-known/`, `/login`, `/connect`, and Supabase always go to the network. A new address that must never open from the device goes in `neverKept`.

To take the service worker away again, keep serving a `/sw.js` that deletes the caches and unregisters itself. Without the file, installed apps would keep the last one.

`npm run dev` has no service worker. To try it, run `npm run build` and `npx wrangler dev`, and install Coupe from `http://localhost:8787`.

The icons in `public/manifest.webmanifest` are drawn from `favicon.svg`. The glass sits a little below the middle, because its wide bowl makes it look too high otherwise. The maskable one has a smaller glass and no rounded corners, because Android cuts it to its own shape.

## Feedback

The feedback button opens a form on GitHub, in a new tab. People need a GitHub account, and what they send is a public issue in their own name. Coupe fills nothing in for them.

- `.github/ISSUE_TEMPLATE/feedback.yml` is the form. GitHub reads it from `main`, so a change shows once it is pushed there. `src/lib/feedback.ts` holds the address, which has the file's name in it.
- On computers the button floats in the lower right corner of every page. On phones, **Feedback** is in the menu and the footer instead. Up to 1440 pixels wide it is only an icon, because its words would reach over the content, and pages end lower so that everything can be scrolled clear of it. Menus open over it.
- Panels cover the page, so they have the button in their footer, next to **Full recipe and credits**. The mixing view has none, to keep it clear while making a drink.

A new page outside `src/components/Layout.tsx` needs a `FeedbackButton` inside its `<main>`, and a `FeedbackLink` at the bottom for phones.

## Hosting

Coupe runs on Cloudflare Workers at <https://coupe.migueluy.workers.dev>. `wrangler.jsonc` sets how addresses are answered:

| Address | Answered by |
| --- | --- |
| `/api/*` | The Worker, which saves changes; see [Accounts and saving](accounts.md#saving-changes). `/api/errors` and `/api/health` are for [monitoring](monitoring.md) |
| `/mcp` and `/.well-known/oauth-protected-resource*` | The Worker, for [AI agents](agents.md) |
| Everything else | A file in `dist`, so `/bar` gives `bar.html`. Without a match, `404.html` with a 404 status |

Pages are plain files, so opening them doesn't count toward the Worker's daily request limit; only saves, AI agents, and [monitoring](monitoring.md) do.

The build writes `dist/_headers`, which Cloudflare adds to every page. It keeps other sites from showing Coupe inside their pages, and lets a page load only Coupe's own files and connect only to Coupe and the project in `VITE_SUPABASE_URL`. The short script in `index.html` is allowed by its hash, which the build works out, so it can be edited freely. To use another service in the browser, add its address in `worker/siteHeaders.ts`. `npm run dev` and `npm run preview` don't send these headers, so try such a change with `npx wrangler dev`.

Every push to `main` builds and deploys the live site. Cloudflare's build settings for the `coupe` Worker:

- Repository `yuleugim/coupe`, branch `main`
- Build command `npm run build`
- Deploy command `npx wrangler deploy`, which uses the version in `package.json`. To update it, run `npm install --save-dev --save-exact wrangler@latest`, and try `npx wrangler dev` before pushing
- `VITE_SOURCE_CODE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` under **Settings → Build → Build variables and secrets**, and `VITE_WEB_ANALYTICS_TOKEN` to [count visits](monitoring.md#visits)

Vite writes those values into the JavaScript during the build. Setting them under the Worker's regular **Variables and Secrets** has no effect, and a changed value needs a new build. Don't commit the values to this repository.

`COUPE_SAVE_KEY` is the opposite: add it under **Settings → Variables and Secrets** with the type **Secret**, not as a build variable.
