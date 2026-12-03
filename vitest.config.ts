import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "eval/test/**/*.test.ts", "app/test/**/*.test.ts", "scripts/test/**/*.test.ts"],
    reporters: ["verbose"],
  },
});
