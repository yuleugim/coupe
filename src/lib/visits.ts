import { readVisitsToken } from "./visitsToken";

// The site's token from Cloudflare Web Analytics, which counts visits and measures how
// fast pages load. It is public. Without it, nothing is counted or loaded.
export const visitsToken = readVisitsToken(import.meta.env.VITE_WEB_ANALYTICS_TOKEN);

// Signing in puts login details in the address, and approving an agent a request id.
// The script never runs on a page that was opened with those.
const mayCount = ({ pathname, search, hash }: Location) =>
  !hash && !["/login", "/connect"].includes(pathname) && !new URLSearchParams(search).has("code");

// worker/siteHeaders.ts allows the script's address.
export function countVisits(token = visitsToken, location = window.location): void {
  if (!token || !mayCount(location)) return;
  const script = document.createElement("script");
  script.type = "module";
  // The same as the script that Cloudflare's dashboard gives.
  script.src = "https://static.cloudflareinsights.com/beacon.min.js";
  script.dataset.cfBeacon = JSON.stringify({ token });
  document.body.append(script);
}
