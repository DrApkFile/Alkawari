import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["app/test-bundle/**/*.test.ts"],
    reporters: ["verbose"],
  },
});
