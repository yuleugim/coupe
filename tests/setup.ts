import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
});

// The first page a test opens loads the whole recipe catalog, which can take
// longer than the default one second.
configure({ asyncUtilTimeout: 10_000 });
