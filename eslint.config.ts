import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import { noComments } from "./eslint-rules/no-comments.ts";

export default defineConfig(
  {
    ignores: ["**/node_modules/**", "**/.hyperframes/**", "contracts/**", "app/.next/**", "app/next-env.d.ts", "app/postcss.config.mjs", "**/*.json", "packages/hosted-bot/dist/**", "packages/hosted-bot/.wrangler/**", "video/assets/vendor/**"],
  },
  {
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" },
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { alkawari: { rules: { "no-comments": noComments } } },
    rules: {
      "alkawari/no-comments": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "no-magic-numbers": "off",
    },
  },
);
