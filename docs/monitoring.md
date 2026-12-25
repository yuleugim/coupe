# Monitoring

How to see whether Coupe is working, and where to look when it isn't. Everything here is on free plans.

| Question | Where to look |
| --- | --- |
| Is the site up? Can agents use it? | [UptimeRobot](#uptime), which also sends an email |
| Why did a save or an agent's request fail? | [Logs](#logs) |
| Did a page break for someone? | [Logs](#logs), with the event `browser_error` |
| How many requests are left today? | **Workers & Pages → coupe → Metrics** in Cloudflare |
| How many people visit, and how fast are pages? | [Web Analytics](#visits), once it is set up |

## Logs

In the [Cloudflare dashboard](https://dash.cloudflare.com/?to=/:account/workers-and-pages), open `coupe`, then **Observability**. The Worker writes a line only when something is wrong. Each has an `event` to filter by:

| `event` | What happened | Other fields |
| --- | --- | --- |
| `save_failed` | A change from the site wasn't saved | `route`, `reason`, `status`, `code` |
| `agent_tool_failed` | A tool failed for an agent | `tool`, `reason`, `status`, `code` |
| `agent_request_failed` | `/mcp` answered with a server error | `status` |
| `agent_daily_limit` | Agents reached an account's limit of changes for the day | `tool` |
| `health_check_failed` | The check for UptimeRobot found no cocktail | `status` |
| `request_crashed` | An error that the Worker didn't expect | `route`, `error`, `reason`, `places` |
| `slow_request` | A request took 2 seconds or more, nearly always waiting for Supabase | `route`, `tool`, `duration` in milliseconds |
| `browser_error` | A page ran into an unexpected error | see [Errors in the browser](#errors-in-the-browser) |

For the database, `reason` is **Unreachable** when Supabase didn't answer, for example because the project is paused, **Refused** when it did, with its `status` and error `code`, and **Not configured** when a build variable is missing. Supabase's own logs have the details.

Mistakes in a request and expired logins aren't logged. A request that Cloudflare stopped for taking too much processor time may not be either; those are counted under **Metrics**.

The free plan keeps logs for 7 days and takes [0.5 GB a day](https://developers.cloudflare.com/observability/pricing/). Cloudflare's own line for every request is switched off in `wrangler.jsonc`, because it holds the visitor's IP address.

Log only names and numbers of Coupe's own, through `worker/log.ts`. Never log what someone typed or saved, an email address, or part of a login. That includes error messages and answers from Supabase, because both can quote such things. `src/lib/errorDetails.ts` replaces known messages with a text of Coupe's own and leaves out the rest.

## Errors in the browser

`src/lib/reportErrors.ts` sends errors that nothing in Coupe handled to `/api/errors`, and the Worker logs them. A report has the kind of error, the places in the code, the kind of page (such as `/recipes/:id`, not which recipe), the browser, the operating system, and the version, which is the name of the site's main file.

- Each tab sends an error once, and at most five in total. Errors of browser extensions, lost connections, and anything offline are left out.
- The Worker accepts only values that Coupe itself could have sent, and limits how many reports it takes from one visitor. The limit is loose: it is set to 10 a minute, under `ratelimits` in `wrangler.jsonc`, but Cloudflare counts approximately, so several times as many can arrive before it applies.
- `npm run dev` sends nothing.

To find a place such as `index-B8IFTi1M.js:12:3456` in the source code:

1. Check out the commit that was live. **Deployments** in Cloudflare lists them with their times.
2. Put the same `VITE_` values as in Cloudflare's [build settings](website.md#hosting) in `.env.local`. File names change with them.
3. Run `npm run find:error -- index-B8IFTi1M.js:12:3456`, with one or more places.

It works for places in the Worker too, which start with `index.js`.

## Uptime

[UptimeRobot](https://dashboard.uptimerobot.com/) opens two addresses every 5 minutes and sends an email when one stops answering:

- `https://coupe.migueluy.workers.dev/` for the site.
- `https://coupe.migueluy.workers.dev/api/health` for agents. `/mcp` itself answers only agents, so this asks it for a cocktail the way an agent does. It answers 200 if that works and 503 if not. It doesn't check the database.

Opening a page is free. The health check uses about 290 of the 100,000 requests a day that the Worker may answer.

## Visits

[Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) counts visits and measures how fast pages load, without cookies. It is off until the build variable `VITE_WEB_ANALYTICS_TOKEN` is set. That also adds its addresses to the [site's headers](website.md#hosting) and a paragraph to the privacy policy.

1. In [Web Analytics](https://dash.cloudflare.com/?to=/:account/web-analytics), choose **Add a site** and enter `coupe.migueluy.workers.dev`.
2. Copy the token from the script it shows: the 32 letters and numbers after `"token"`. It is public, not a secret.
3. Add it as `VITE_WEB_ANALYTICS_TOKEN` to Cloudflare's [build settings](website.md#hosting), and build again.

The script isn't loaded on pages that were opened with login details in the address. Ad blockers often block it, so the numbers are lower than the real ones.
