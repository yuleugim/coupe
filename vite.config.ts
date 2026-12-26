import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import {
  devEndpoint,
  offlineApp,
  pageFiles,
  recipeData,
  recipeFiles,
  recipeIndex,
  saveableItems,
  siteHeaders,
} from "./worker/vitePlugins.ts";

export default defineConfig({
  plugins: [
    react(),
    recipeData(),
    saveableItems(),
    recipeIndex(),
    recipeFiles(),
    devEndpoint(),
    pageFiles(),
    siteHeaders(),
    offlineApp(),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // On its own, so a change to the code doesn't make people download the recipes again.
          groups: [{ name: "recipes", test: /src[\\/]data[\\/]cocktails\.json$/ }],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 20_000,
  },
});
