import type { AllowedPhrase } from "./parse.ts";

export const ALLOWED_PHRASES: readonly AllowedPhrase[] = [
  { phrase: "60-second", why: "the README's time budget for a judge, not a measurement" },
  { phrase: "24.x", why: "Node.js version setting in docs/DEPLOY.md" },
  { phrase: "Node 24", why: "Node.js version requirement" },
  { phrase: "429", why: "HTTP status code name" },
  { phrase: "(invariant 6)", why: "reference to invariant number 6 in CLAUDE.md, a label, not a measurement" },
  { phrase: "up to 30 s per attempt", why: "planner timeout setting (D23), configuration, not a result" },
];
