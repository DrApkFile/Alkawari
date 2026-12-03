import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SCANNED = ["evidence", "app/.next", "packages/hosted-bot/dist"];
const ENV_FILES = ["app/.env.local", "contracts/.env", ".env", "packages/notifier/.env"];
const MIN_SECRET_CHARS = 12;
const PUBLIC_VALUE = /^0x[0-9a-fA-F]{40}$/;
const PUBLIC_BY_DESIGN = new Set(["HOSTED_BOT_URL"]);
const PUBLIC_RPC_URLS = new Set(["https://sepolia.base.org", "https://sepolia.unichain.org", "https://lasna-rpc.rnk.dev/", "https://lasna-rpc.rnk.dev"]);
const PATTERNS: readonly [string, RegExp][] = [
  ["Groq API key", /gsk_[A-Za-z0-9]{20,}/],
  ["OpenRouter API key", /sk-or-v1-[A-Za-z0-9]{20,}/],
  ["OpenAI-style API key", /\bsk-[A-Za-z0-9_-]{32,}/],
  ["PEM private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["private key assignment", /PRIVATE_KEY\s*[=:]\s*["']?(0x)?[0-9a-fA-F]{64}/],
  ["bearer token", /Bearer\s+[A-Za-z0-9_.-]{20,}/],
  ["Telegram bot token", /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/],
];

function envValues(): Map<string, string> {
  const values = new Map<string, string>();
  for (const file of ENV_FILES) {
    const path = join(ROOT, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split("\n")) {
      const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*["']?(.*?)["']?\s*$/.exec(line);
      const name = match?.[1];
      const value = match?.[2];
      if (name === undefined || value === undefined || PUBLIC_BY_DESIGN.has(name)) continue;
      if (value.length >= MIN_SECRET_CHARS && !PUBLIC_VALUE.test(value) && !PUBLIC_RPC_URLS.has(value)) values.set(`${file}:${name}`, value);
    }
  }
  return values;
}

function files(path: string): string[] {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((entry) => files(join(path, entry)));
}

const secrets = envValues();
const findings: string[] = [];
let scanned = 0;
for (const path of SCANNED.flatMap((dir) => files(join(ROOT, dir)))) {
  scanned += 1;
  const text = readFileSync(path, "latin1");
  const where = relative(ROOT, path);
  for (const [name, pattern] of PATTERNS) if (pattern.test(text)) findings.push(`${where}: ${name}`);
  for (const [name, value] of secrets) if (text.includes(value)) findings.push(`${where}: value of ${name}`);
}

if (findings.length > 0) {
  process.stderr.write(`secret scan FAILED (${findings.length} findings in ${scanned} files):\n${findings.join("\n")}\n`);
  process.exit(1);
}
process.stdout.write(`secret scan passed: ${scanned} files under ${SCANNED.join(", ")}; ${secrets.size} env values and ${PATTERNS.length} patterns checked\n`);
