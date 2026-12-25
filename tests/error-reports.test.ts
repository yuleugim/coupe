import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeError } from "../src/lib/errorDetails";
import { pageType, readBrowser, readErrorReport } from "../src/lib/errorReport";
import { reportErrors } from "../src/lib/reportErrors";
import worker from "../worker/index";

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const report = {
  error: "TypeError",
  reason: "Called something that is not a function",
  places: ["index-B8IFTi1M.js:12:3456"],
  page: "/recipes/:id",
  browser: "Chrome 143",
  system: "Windows",
  version: "index-B8IFTi1M.js",
};

function makeError(message: string, place = `${window.location.origin}/assets/index-B8IFTi1M.js:12:3456`) {
  const error = new TypeError(message);
  error.stack = `TypeError: ${message}\n    at n (${place})\n    at chrome-extension://abc/other.js:1:2`;
  return error;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("what is kept of an error", () => {
  it("never holds what the message quotes", () => {
    for (const message of [
      `Unexpected token 'L', "Less syrup"... is not valid JSON`,
      "Cannot read properties of undefined (reading 'Less syrup')",
      "Less syrup is not a function",
      "Less syrup, someone@example.test",
      "Failing row contains (Less syrup)",
    ]) {
      expect(JSON.stringify(describeError(makeError(message)))).not.toMatch(/syrup|example/);
    }
  });

  it("holds the kind of problem and the place, in every browser's style", () => {
    const [place] = report.places;
    expect(describeError(makeError("e.map is not a function"))).toEqual({
      error: "TypeError",
      reason: report.reason,
      places: [place, "other.js:1:2"],
    });
    const error = new TypeError(`can't access property "x", e is undefined`);
    error.stack = `n@https://coupe.example.test/assets/${place}\n@https://coupe.example.test/assets/${place}`;
    expect(describeError(error)).toMatchObject({
      reason: "Used a property of null or undefined",
      places: [place, place],
    });
    expect(describeError(new Error("Minified React error #31; visit https://react.dev/errors/31?args[]=gin")).reason)
      .toBe("React error #31");
  });

  it("copes with things that aren't errors", () => {
    for (const cause of [undefined, null, "Less syrup", { message: "Less syrup" }]) {
      expect(describeError(cause)).toEqual({ error: "Error", places: [] });
    }
  });

  it("names the kind of page and the browser only", () => {
    expect(pageType("/recipes/negroni")).toBe("/recipes/:id");
    expect(pageType("/bar")).toBe("/bar");
    expect(pageType("/someone@example.test")).toBe("other");
    expect(readBrowser(chrome)).toEqual({ browser: "Chrome 143", system: "Windows" });
    expect(readBrowser(`${chrome} Edg/143.0.0.0`).browser).toBe("Edge 143");
    expect(readBrowser(iphone)).toEqual({ browser: "Safari 26", system: "iOS" });
    expect(readBrowser("something")).toEqual({ browser: "Other", system: "Other" });
  });
});

describe("reporting errors from a page", () => {
  const send = vi.fn<typeof fetch>();
  let stop: () => void;
  const script = document.createElement("script");

  beforeEach(() => {
    send.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", send);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(chrome);
    script.setAttribute("src", "/assets/index-B8IFTi1M.js");
    script.type = "text/plain";
    document.head.append(script);
    window.history.replaceState({}, "", "/recipes/negroni?q=secret");
    stop = reportErrors();
    return () => {
      stop();
      script.remove();
    };
  });
  const fail = (error: unknown) => window.dispatchEvent(new ErrorEvent("error", { error }));
  const reject = (reason: unknown) =>
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));

  it("sends what the Worker accepts, and nothing else", () => {
    fail(makeError("e.map is not a function"));
    expect(send).toHaveBeenCalledTimes(1);
    const [address, init] = send.mock.calls[0];
    expect(address).toBe("/api/errors");
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "omit" });
    const body = JSON.parse(String(init?.body));
    expect(body).toEqual(report);
    expect(readErrorReport(body)).toEqual(report);
  });

  it("also hears promises that failed", () => {
    reject(makeError("e.map is not a function"));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends an error once, and at most five for each tab", () => {
    for (let round = 0; round < 3; round++) fail(makeError("x is not defined"));
    expect(send).toHaveBeenCalledTimes(1);
    for (let line = 1; line < 20; line++) {
      fail(makeError("x is not defined", `${window.location.origin}/assets/index-B8IFTi1M.js:${line}:1`));
    }
    expect(send).toHaveBeenCalledTimes(5);
  });

  it("leaves out other scripts, lost connections, and stopped requests", () => {
    fail(makeError("x is not defined", "chrome-extension://abc/index.js:1:2"));
    fail(makeError("Failed to fetch"));
    fail(makeError("Failed to fetch dynamically imported module: https://coupe.example.test/assets/a.js"));
    reject(Object.assign(makeError("stopped"), { name: "AbortError" }));
    reject("text");
    fail(null);
    expect(send).not.toHaveBeenCalled();
  });

  it("does nothing offline or without session storage, and never fails itself", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fail(makeError("x is not defined"));
    online.mockReturnValue(true);
    const storage = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    fail(makeError("x is not defined"));
    expect(send).not.toHaveBeenCalled();
    storage.mockRestore();

    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fail(makeError("x is not defined"));
    send.mockImplementationOnce(() => {
      throw new Error("Blocked");
    });
    fail(makeError("x is not defined", `${window.location.origin}/assets/index-B8IFTi1M.js:2:2`));
    await new Promise((resolve) => setTimeout(resolve, 20));
    process.off("unhandledRejection", unhandled);
    expect(send).toHaveBeenCalledTimes(2);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe("the address that takes the reports", () => {
  const limit = vi.fn(async (_options: { key: string }) => ({ success: true }));
  const post = (body: unknown, { headers = {}, method = "POST" }: { headers?: object; method?: string } = {}) => {
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return worker.fetch(
      new Request("https://coupe.example.test/api/errors", {
        method,
        headers: {
          origin: "https://coupe.example.test",
          "cf-connecting-ip": "192.0.2.1",
          "content-length": String(text.length),
          ...headers,
        },
        body: method === "GET" ? undefined : text,
      }),
      { ASSETS: { fetch: vi.fn() }, ERROR_REPORT_LIMIT: { limit } },
    );
  };

  beforeEach(() => {
    limit.mockReset().mockResolvedValue({ success: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("logs a report, without the visitor's address", async () => {
    expect((await post(report)).status).toBe(204);
    expect(console.error).toHaveBeenCalledExactlyOnceWith({ event: "browser_error", ...report });
  });

  it("logs only fields it knows", async () => {
    await post({ ...report, note: "Less syrup" });
    expect(console.error).toHaveBeenCalledExactlyOnceWith({ event: "browser_error", ...report });
  });

  it.each([
    ["error", "Less syrup"],
    ["reason", "Less syrup"],
    ["places", []],
    ["places", ["Less syrup"]],
    ["places", Array(11).fill(report.places[0])],
    ["page", "/recipes/negroni"],
    ["browser", "Chrome 143 Less syrup"],
    ["system", "Less syrup"],
    ["version", "Less syrup"],
  ])("refuses an unknown %s", async (field, value) => {
    expect((await post({ ...report, [field]: value })).status).toBe(400);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("refuses what isn't a report, is too long, or comes from another site", async () => {
    expect((await post("{")).status).toBe(400);
    expect((await post("null")).status).toBe(400);
    expect((await post("x".repeat(1_501))).status).toBe(413);
    expect((await post(report, { headers: { origin: "https://other.example.test" } })).status).toBe(403);
    expect((await post(report, { method: "GET" })).status).toBe(405);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("stops listening to a visitor who sends too many", async () => {
    limit.mockResolvedValue({ success: false });
    expect((await post(report)).status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: "192.0.2.1" });
    expect(console.error).not.toHaveBeenCalled();
  });
});
