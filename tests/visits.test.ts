import { afterEach, describe, expect, it } from "vitest";
import { countVisits } from "../src/lib/visits";
import { readVisitsToken } from "../src/lib/visitsToken";
import { createHeadersFile } from "../worker/siteHeaders";

const token = "0123456789abcdef0123456789abcdef";
const at = (address: string) => new URL(address, "https://coupe.example.test") as unknown as Location;
const scripts = () => [...document.body.querySelectorAll("script")].map(({ src }) => src);

afterEach(() => document.body.replaceChildren());

describe("counting visits", () => {
  it("loads Cloudflare's script only when it is set up", () => {
    countVisits(null, at("/"));
    expect(scripts()).toEqual([]);
    countVisits(token, at("/recipes/negroni"));
    expect(scripts()).toEqual(["https://static.cloudflareinsights.com/beacon.min.js"]);
    const script = document.body.querySelector("script")!;
    expect(script.type).toBe("module");
    expect(JSON.parse(script.getAttribute("data-cf-beacon")!)).toEqual({ token });
  });

  it("stays off pages that were opened with login details", () => {
    for (const address of ["/#access_token=secret", "/?code=secret", "/connect?authorization_id=id", "/login"]) {
      countVisits(token, at(address));
    }
    expect(scripts()).toEqual([]);
  });

  it("ignores a setting that isn't a token", () => {
    expect(readVisitsToken(` ${token}\n`)).toBe(token);
    for (const value of [undefined, "", "<script>", `${token}0`]) expect(readVisitsToken(value)).toBeNull();
  });

  it("is allowed by the site's headers only when it is set up", () => {
    const page = "<html></html>";
    expect(createHeadersFile(page)).not.toContain("cloudflareinsights");
    const headers = createHeadersFile(page, { countsVisits: true });
    expect(headers).toMatch(/script-src [^;]*https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js/);
    expect(headers).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com/);
  });
});
