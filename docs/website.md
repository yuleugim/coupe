# Website and hosting

## Pages

The app uses `BrowserRouter` with `/`, `/login`, `/agents`, `/connect`, `/connected-agents`, `/privacy`, `/bar`, `/suggestions`, and `/recipes/:recipeId`. The build makes a file for each page, such as `dist/recipes/negroni.html`, with its own title and description. The home page, `/agents`, `/privacy`, and the recipes also have their text in the file, so search engines, AI tools, and link previews can read them without running JavaScript.

In a browser, Coupe draws the page itself. A small script in `index.html` hides the file's text until then, except on the home page.

- `src/lib/pages.ts` holds the site's address and every page's title and description. A new page needs a route in `src/App.tsx` and an entry here, or its address opens as "not found". If the site moves, change `siteAddress`.
- `worker/pageFiles.tsx` makes the files, plus `sitemap.xml`, `robots.txt`, and `404.html`.
- The home page's introduction is in both `index.html` and `src/components/HomeIntro.tsx`. A test fails when they differ, so change both. Once a guest's bar has something in it, only the heading stays.
- Google sign-in requires the privacy policy, so update `src/pages/PrivacyPage.tsx` when the app stores something new or uses a new service.

`npm run dev` doesn't make these files. To see them, run `npm run build` and `npx wrangler dev`.

## Search engines

Search engines are asked to list only the home page, `/agents`, the privacy policy, and the 120 recipes tagged **IBA Cocktail** or **Classic**. The sitemap has the same 123 pages. The other recipes carry `noindex`, because thousands of republished recipes can count as spam. To change the choice, edit `listedTags` in `src/lib/pages.ts`.

The `google-site-verification` tag in `index.html` proves to Google Search Console who owns the site. Removing it ends that.

## Themes

The settings have four themes: **Match my device** (the default), which shows Light or Dark, and **Light**, **Dark**, and **Cyberpunk**. The choice is kept in the browser's local storage, under the key `coupe-theme`, for guests and accounts alike.

Light and Dark share one look, "Back bar": dark wood, paper cards on a shelf, and headings in Libre Bodoni. Red is only for errors and favorites, small text is at least 13 pixels, and only the name Coupe is in capitals.

### Styles

Each theme is a block of tokens at the top of `src/styles.css`. Light and Dark also share a block, and a section below has the rules that only they use. The class `back-bar-only` hides something in Cyberpunk, and `cyberpunk-only` hides it in Light and Dark.

Coupe serves Libre Bodoni from `src/fonts`, because pages may not load anything from other sites. Its license is `public/libre-bodoni-license.txt`.

### Adding a theme

1. Add a block of tokens to `src/styles.css`.
2. Add its name to `src/lib/theme.ts` and `src/components/Settings.tsx`.
3. Add its name and background color to the script in `index.html`, which sets both before the page first draws.
4. Add it to the tests. `tests/theme.test.tsx` checks that text is readable in Light and Dark, but not in Cyberpunk. `tests/build-tasting-notes.test.js` checks the colors of the tasting notes in all three; their lightness is the token `--note-lightness`.

### Glasses and ice

Cards and recipe pages show the drink's glass, filled, with its ice: cubes, one large cube, crushed ice, or the soft top of a blended drink. The drawings are in `src/components/RecipeIcon.tsx`, and `GlassIce.tsx` next to it adds the ice.

A new glass needs a drawing in `glassIcons` and one without curves in `angularGlasses`, for Cyberpunk. Both must start with the closed shape of the bowl, because that is what gets filled, and the place of the ice comes from it. If the drawing has a line where the drink starts, add its height to `drinkLines`. If people can't see into the glass, add it to `opaque`.

## Ingredient names

The sources write names such as "Light Rum". Coupe shows "Light rum", but saves and matches the source's name, so saved bars and lists stay valid. In `src/lib/ingredientNames.ts`, `everydayWords` lists the words that lose their capital, and `productNames` the names that stay whole. Any other word keeps its capital. When a new recipe brings a name that looks wrong, add it to one of them.

## Adding ingredients

Picking an ingredient adds it right away. A guest whose bar is empty also gets six common bottles to tap, listed in `src/components/BarEditor.tsx`.

## Measurements

The settings also choose how recipes show their amounts: **As written** (the default), **Metric (ml)**, or **Imperial (oz)**. The choice is kept like the theme, under the key `coupe-measures`. `src/lib/measures.ts` converts only when a recipe is drawn, so the recipe data, the pages' files, and what AI agents get stay as the source wrote them.

- An ounce counts as 30 ml, as bartenders do, so 15, 30, 45, and 60 ml are exactly ½, 1, 1½, and 2 oz.
- Other amounts become ones a jigger can measure. Metric uses steps of 2.5 ml, or 5 ml from 100 ml up. Imperial uses quarters and thirds of an ounce, and teaspoons up to 5 ml. When a step is more than 5% off, whole millilitres or eighths of an ounce are used.
- In metric, ounces of solids such as sugar become grams, and cups of liquid become 240 ml. A new recipe that measures another solid in ounces or cups needs its name in `solids`.
- Spoons, dashes, parts, and counted items keep their unit, because bar spoons and dashes have no fixed size.
- Text isn't converted, because it also mentions sizes of glasses and bottles. A line under the steps says so when they use the other system. Recipes for homemade ingredients also stay as written.

`tests/measures.test.tsx` checks that converting keeps every recipe's proportions.

## Servings

The control above a recipe sets how many servings the amounts are for, from 1 to 99. It starts at the recipe's own number, where every amount is as written. `src/lib/servings.ts` scales the source's amount and rounds once, in the chosen measurements.

- Poured amounts use the jigger sizes above. Small ones become teaspoons, and many teaspoons become tablespoons, then cups, or millilitres in metric.
- Dashes are rounded to halves below 3. Drops, pinches, leaves, eggs, and other pieces stay whole. When a whole number would be far off, both neighbors are shown, such as "1 to 2".
- What is too little to measure shows as "less than" the smallest measure, and half an egg as "about half".
- Rinses, sprays, splashes, and floats are for one glass, so they stay the same and say "each". Missing amounts stay missing, and nothing is shown for them when a note such as "To top" explains it.
- Ranges in notes scale too. Other amounts in notes, and numbered garnishes of a punch, say how many servings they are for. Steps don't change, and a line under them says so when they give amounts.
- Bar Assistant doesn't say how many servings its recipes make. A recipe that pours more than 600 ml without saying so counts **batches** instead, because "1 serving" would be wrong.

The number is not saved. It lasts from the recipe panel to the full page and the mixing view, and starts over once another recipe opens. The recipes' files have no control, so they say what the recipe makes instead.

## Pick for me

**Pick for me** on the suggestions opens a random cocktail that is ready to make. It picks from the list as it is, so the search and the filters count.

- When there are both, three in four picks are cocktails that aren't marked as tried.
- **Pick another** in the panel opens the next one. None comes back until all have been shown, or Coupe is opened again.
- When nothing in the list is ready, it picks from those that use something in the bar and miss the least, or one more than that. With an empty bar, it picks from the recipes tagged **IBA Cocktail** or **Classic**, or from the whole list when it has none of those. The panel says that the cocktail isn't ready.

The rules are in `src/lib/pickDrink.ts`.

## Versions of a drink

Some drinks have [recipes from several sources](recipe-data.md#versions-of-a-drink). They count as one drink in suggestions, filters, **Pick for me**, and what to get next.

- **The card** shows the version that the bar can make, else the one that misses the least, else the drink's first recipe. Search and filters come before this, so the card shows a version that passes them.
- **The recipe** says which version it is, and lists the others below the steps with what differs. `src/lib/recipeDifference.ts` works that out from the ingredients. Its list `sameThing` has the ingredients that count as one, such as sugar and simple syrup.
- **Favorites, ratings, and notes** belong to one version.

The rules are in `src/lib/versions.ts`.

## Similar drinks

A recipe's own page shows up to three similar drinks. The panel leaves them out to stay short. AI agents find the same ones.

- **Ingredients** count for 80%. The same ingredient counts fully, one of the same kind counts for 65%, such as bourbon and rye, and one with the same role for 25%, such as gin and bourbon. Rare ingredients count for more than common ones, and dashes and bar spoons for less than full measures. Optional ingredients, water, and ice don't count.
- **Tasting notes** count for 20%, the strongest ones most.
- **Order:** the closest 20 are candidates. Those that the bar can make come first, and each part starts with the closest.
- **Left out:** drinks that score below 0.3 out of 1, other versions of the drink, all but the closest version of another, and all but the closest of several drinks with the same ingredients. A few unusual recipes therefore have no similar drinks.

The score is in `src/lib/similarDrinks.ts`. `src/lib/ingredientKinds.ts` sorts ingredients into kinds and roles by their names. An ingredient that fits none only matches itself, and a test fails when one that is in ten recipes or more has no kind.

## Mixing view

**Start mixing** fills the screen with one page in large text: the ingredients, the glass, the garnish, and the steps, for the chosen servings and measurements. A recipe without steps has a link to its video instead, here and on its page.

The screen stays on through the browser's Screen Wake Lock. The browser lets go of it whenever people switch to another app, so `src/components/useScreenAwake.ts` asks again when they return. A phone can refuse, for example to save battery, and older browsers can't do it at all. A line in the view then says that the screen may turn off.

The servings are kept in the browser's history, because phones reload pages that were in the background. Nothing is saved to the account or local storage.

## Installed app

People can install Coupe, which adds an icon that opens it in its own window, also without a connection. The header has an **Install** button in browsers that let pages offer this, such as Chrome and Edge. On iPhones and iPads, where a page can't start it, the button explains the Share menu instead. The installed app there has its own storage, so a guest's bar doesn't come along.

Only installed apps keep anything for later. Other visitors get no service worker and no copy of their account.

| Part | Kept on the device | Where |
| --- | --- | --- |
| The app and all recipes, about 6 MB (850 kB to download) | From the first time the installed app opens with a connection | The service worker, `src/serviceWorker.js`, served as `/sw.js` |
| A copy of the account's bar, shopping list, and marks | Each time they load; removed when logging out | Local storage, under `coupe-offline-copy`; `src/lib/offlineCopy.ts` |
| A guest's data | As always | Local storage, under `coupe-guest` |

Without a connection, guests can do everything. Signed-in people can look at everything but not change it, and a line at the top says so. Logging out needs a connection too, because Supabase has to end the login.

### New versions

- Pages come from the network first. The kept page opens only when there is no connection or it takes more than 4 seconds, so reloading normally gets the newest version.
- An installed app can stay open for days and has no reload button. It looks for a new version each time someone returns to it, and then offers to update.
- The build puts the names of the app's files and a version into `/sw.js`. A new build therefore has a new service worker, which downloads only the files that changed and then removes the old ones. The recipes are a file of their own, so most updates don't download them again.
- A page that was open during an update can ask for a part that no longer exists. It then reloads once.

### Changing the service worker

- It answers only for the app's own files and for opening pages. `/api/`, `/mcp`, `/.well-known/`, `/login`, `/connect`, and Supabase always go to the network. A new address that must never open from the device goes in `neverKept`.
- To take it away again, keep serving a `/sw.js` that deletes the caches and unregisters itself. Without the file, installed apps would keep the last one.
- `npm run dev` has no service worker. To try it, run `npm run build` and `npx wrangler dev`, and install Coupe from `http://localhost:8787`.

The icons in `public/manifest.webmanifest` are drawn from `favicon.svg`. The maskable one has a smaller glass and no rounded corners, because Android cuts it to its own shape.

## Feedback

The feedback button opens a form on GitHub, in a new tab. People need a GitHub account, and what they send is a public issue in their own name. Coupe fills nothing in for them.

- `.github/ISSUE_TEMPLATE/feedback.yml` is the form. GitHub reads it from `main`, so a change shows once it is pushed there. `src/lib/feedback.ts` holds the address, which has the file's name in it.
- On computers the button floats in the lower right corner of every page, as only an icon up to 1440 pixels wide. On phones, **Feedback** is in the menu and the footer instead. Panels have the button in their footer. The mixing view has none.
- A new page outside `src/components/Layout.tsx` needs a `FeedbackButton` inside its `<main>`, and a `FeedbackLink` at the bottom for phones.

## Hosting

Coupe runs on Cloudflare Workers at <https://coupe.migueluy.workers.dev>. `wrangler.jsonc` sets how addresses are answered:

| Address | Answered by |
| --- | --- |
| `/api/*` | The Worker, which [saves changes](accounts.md#saving-changes). `/api/errors` and `/api/health` are for [monitoring](monitoring.md) |
| `/mcp` and `/.well-known/oauth-protected-resource*` | The Worker, for [AI agents](agents.md) |
| Everything else | A file in `dist`, so `/bar` gives `bar.html`. Without a match, `404.html` with a 404 status |

Opening pages doesn't count toward the Worker's daily request limit, because they are plain files.

### Old addresses

Until December 2026, the addresses of many recipes started with `indexotica-`. `public/_redirects` sends those to the new ones. The rules use a pattern, because Cloudflare allows only 100 of those and 2,000 for single addresses. `npm run dev` and `npm run preview` don't follow them, so try a change with `npx wrangler dev`.

### Headers

The build writes `dist/_headers`, which Cloudflare adds to every page. It keeps other sites from showing Coupe inside their pages, and lets a page load only Coupe's own files and connect only to Coupe and the project in `VITE_SUPABASE_URL`. The short script in `index.html` is allowed by its hash, which the build works out, so it can be edited freely. To use another service in the browser, add its address in `worker/siteHeaders.ts`. `npm run dev` and `npm run preview` don't send these headers, so try such a change with `npx wrangler dev`.

### Build and deploy

Every push to `main` builds and deploys the live site. Cloudflare's build settings for the `coupe` Worker:

- Repository `yuleugim/coupe`, branch `main`
- Build command `npm run build`
- Deploy command `npx wrangler deploy`, which uses the version in `package.json`. To update it, run `npm install --save-dev --save-exact wrangler@latest`, and try `npx wrangler dev` before pushing
- `VITE_SOURCE_CODE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` under **Settings → Build → Build variables and secrets**, and `VITE_WEB_ANALYTICS_TOKEN` to [count visits](monitoring.md#visits)

Vite writes those values into the JavaScript during the build. Setting them under the Worker's regular **Variables and Secrets** has no effect, and a changed value needs a new build. Don't commit the values to this repository.

`COUPE_SAVE_KEY` is the opposite: add it under **Settings → Variables and Secrets** with the type **Secret**, not as a build variable.
