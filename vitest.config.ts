import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: [
      {
        // The template imports the package by its name, which would be the last build of it.
        find: /^yagram$/,
        replacement: resolve(import.meta.dirname, "src/config/define-map.ts"),
      },
    ],
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "scripts/*.test.ts"],
    // Your own settings of git would hold for the commits that tests make, such as that you sign yours.
    env: { GIT_CONFIG_GLOBAL: "/dev/null" },
    // Some start programs or a server, which a busy computer is slow to do.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
