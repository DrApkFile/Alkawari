import type { AllowedPhrase } from "./parse.ts";

export const ALLOWED_PHRASES: readonly AllowedPhrase[] = [
  { phrase: "60-second", why: "the README's time budget for a judge, not a measurement" },
  { phrase: "24.x", why: "Node.js version setting in docs/DEPLOY.md" },
  { phrase: "Node 24", why: "Node.js version requirement" },
  { phrase: "429", why: "HTTP status code name" },
  { phrase: "(invariant 6)", why: "reference to invariant number 6 in CLAUDE.md, a label, not a measurement" },
  { phrase: "up to 30 s per attempt", why: "planner timeout setting (D23), configuration, not a result" },
  { phrase: "When I get USDC on Base, send 10% to my savings", why: "the judge's example sentence the audit types, not a result" },
  { phrase: "Unichain rule 2", why: "the name of the rule whose receipt the audit opens, a label" },
  { phrase: "at 390 px", why: "the audit's viewport width setting (CLAUDE.md mobile check)" },
  { phrase: "retried 3 × 5 s", why: "receipt read-back retry setting (READ_RETRIES, READ_RETRY_MS), configuration" },
  { phrase: "Cached 30 s per instance", why: "status cache setting (STATUS_CACHE_MS), configuration" },
  { phrase: "deployment 3", why: "the name of the active deployment, a label (docs/DEPLOY-3.md)" },
  { phrase: "under 3 minutes", why: "the hackathon's demo video length rule, not a result" },
  { phrase: "make it 3 a day", why: "an example change sentence, not a result" },
  { phrase: "gpt-oss-120b", why: "the planner model's name" },
];
