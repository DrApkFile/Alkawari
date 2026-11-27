import type { VerifierCode } from "../errors.ts";
import type { VerifyRefusal } from "../types.ts";

export type Checked<T> = { readonly ok: true; readonly value: T } | VerifyRefusal;

export function refuse(reason: VerifierCode, field: string): VerifyRefusal {
  return { ok: false, reason, field };
}

export function pass<T>(value: T): { readonly ok: true; readonly value: T } {
  return { ok: true, value };
}
