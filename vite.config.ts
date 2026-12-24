import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import {
  devEndpoint,
  pageFiles,
  recipeFiles,
  recipeIndex,
  saveableItems,
} from "./worker/vitePlugins.ts";

export default defineConfig({
  plugins: [react(), saveableItems(), recipeIndex(), recipeFiles(), devEndpoint(), pageFiles()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 20_000,
  },
});
