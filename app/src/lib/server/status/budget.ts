export interface Budget {
  readonly call: <T>(read: () => Promise<T>) => Promise<T>;
  readonly used: () => number;
}

export interface BudgetLimits {
  readonly maxRequests: number;
  readonly backoffMs: readonly number[];
  readonly sleep: (ms: number) => Promise<void>;
}

export class RateLimited extends Error {
  override readonly name = "RateLimited";
}

export class BudgetSpent extends Error {
  override readonly name = "BudgetSpent";
}

const RATE_LIMIT = /\b429\b|rate.?limit|too many requests|exceeded the (request|compute)/i;

export function isRateLimit(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as { readonly status?: unknown }).status;
  const details = (error as { readonly details?: unknown }).details;
  return status === 429 || RATE_LIMIT.test(`${error.message} ${typeof details === "string" ? details : ""}`);
}

export function createBudget(limits: BudgetLimits): Budget {
  let used = 0;
  async function call<T>(read: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      if (used >= limits.maxRequests) throw new BudgetSpent(`the cap of ${limits.maxRequests.toString()} RPC requests per check was reached`);
      used += 1;
      try {
        return await read();
      } catch (error) {
        if (!isRateLimit(error)) throw error;
        const wait = limits.backoffMs[attempt];
        if (wait === undefined) throw new RateLimited(`a public RPC rate-limited this server (HTTP 429) after ${(attempt + 1).toString()} tries with back-off`);
        await limits.sleep(wait);
      }
    }
  }
  return { call, used: () => used };
}
