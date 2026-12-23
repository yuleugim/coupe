import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

async function renderNotice(url: string) {
  vi.resetModules();
  vi.stubEnv("VITE_SOURCE_CODE_URL", url);
  const { LicenseNotice } = await import("../src/components/LicenseNotice");
  render(<LicenseNotice />);
}

afterEach(() => vi.unstubAllEnvs());

describe("license notice", () => {
  it("links to the license and the configured source code", async () => {
    await renderNotice("https://example.com/coupe");

    expect(screen.getByRole("link", { name: "GNU AGPL v3" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get the source code" })).toHaveAttribute(
      "href",
      "https://example.com/coupe",
    );
  });

  it("leaves out the source link until an address is set", async () => {
    await renderNotice("");

    expect(screen.getByRole("link", { name: "GNU AGPL v3" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Get the source code" })).not.toBeInTheDocument();
  });
});
