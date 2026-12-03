export type SqlValue = string | number | null;

export interface Statement {
  readonly sql: string;
  readonly params: readonly SqlValue[];
}

export interface Sql {
  readonly all: (sql: string, params: readonly SqlValue[]) => Promise<readonly Record<string, unknown>[]>;
  readonly batch: (statements: readonly Statement[]) => Promise<void>;
}

export interface D1PreparedLike {
  readonly bind: (...values: SqlValue[]) => D1BoundLike;
}

export interface D1BoundLike {
  readonly all: () => Promise<{ readonly results: readonly Record<string, unknown>[] }>;
}

export interface D1DatabaseLike {
  readonly prepare: (sql: string) => D1PreparedLike;
  readonly batch: (statements: D1BoundLike[]) => Promise<unknown>;
}

export function d1Sql(db: D1DatabaseLike): Sql {
  return {
    all: async (sql, params) => (await db.prepare(sql).bind(...params).all()).results,
    batch: async (statements) => {
      if (statements.length === 0) return;
      await db.batch(statements.map((statement) => db.prepare(statement.sql).bind(...statement.params)));
    },
  };
}

export class BudgetExhausted extends Error {
  override name = "BudgetExhausted";

  constructor() {
    super("subrequest budget for this invocation is used up");
  }
}

export class Budget {
  private used = 0;

  constructor(readonly limit: number) {}

  take(count = 1): void {
    if (this.used + count > this.limit) throw new BudgetExhausted();
    this.used += count;
  }

  get spent(): number {
    return this.used;
  }

  left(): number {
    return this.limit - this.used;
  }
}

export function countedSql(sql: Sql, budget: Budget): Sql {
  return {
    all: (query, params) => { budget.take(); return sql.all(query, params); },
    batch: (statements) => { if (statements.length > 0) budget.take(); return sql.batch(statements); },
  };
}
