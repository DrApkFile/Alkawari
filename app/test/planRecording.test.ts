import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY } from "@alkawari/core";
import type { PlannerCallRecord } from "@alkawari/planner";
import { pendingChangeSchema } from "../src/lib/change/pending.ts";
import { NOT_RECORDED_WHEN_OFF, planResponseSchema, RECORD_UNKNOWN_SAVED_EARLIER } from "../src/lib/planApi.ts";
import { handlePlan, type PlannerOutcome } from "../src/lib/server/planRoute.ts";
import { guardedRecorder, readRecording, RECORDS_ENV } from "../src/lib/server/recording.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const RECORD = { recordedAt: "2026-12-02T12:00:00.000Z" } as unknown as PlannerCallRecord;
const PLAN = {
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_percent", network: "base", token: "USDC", percentBps: 1000, recipient: "book:savings" },
  limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null },
};

async function routeWith(outcome: PlannerOutcome) {
  const reply = await handlePlan(
    { sentence: "When I get paid in USDC on Base, send 10% to savings.", connectedAddress: OWNER, addressBook: [{ label: "savings", address: SAVINGS }] },
    { plan: () => Promise.resolve(outcome), chainNow: () => Promise.resolve(1_795_830_000n), registry: TESTNET_REGISTRY, firstChainId: 84532 },
  );
  return { status: reply.httpStatus, body: planResponseSchema.parse(reply.body) };
}

describe("D42 planner-call records: on locally, off on hosted deployments, never silent", () => {
  it("P01 the setting is on when unset, empty or 'on', off only for 'off', and any other value is refused", () => {
    expect(readRecording({})).toEqual({ ok: true, on: true });
    expect(readRecording({ [RECORDS_ENV]: "" })).toEqual({ ok: true, on: true });
    expect(readRecording({ [RECORDS_ENV]: "on" })).toEqual({ ok: true, on: true });
    expect(readRecording({ [RECORDS_ENV]: "off" })).toEqual({ ok: true, on: false });
    expect(readRecording({ [RECORDS_ENV]: "false" })).toEqual({ ok: false, value: "false" });
  });

  it("P02 when off, the recorder writes nothing and the status says not recorded", () => {
    const writes: PlannerCallRecord[] = [];
    const guarded = guardedRecorder(false, (record) => { writes.push(record); return "/never"; });
    expect(guarded.recorder(RECORD)).toBeNull();
    expect(writes).toEqual([]);
    expect(guarded.status()).toEqual({ status: "not_recorded", reason: NOT_RECORDED_WHEN_OFF });
  });

  it("P03 when on, a written record reports recorded", () => {
    const guarded = guardedRecorder(true, () => "/tmp/x.json");
    expect(guarded.recorder(RECORD)).toBe("/tmp/x.json");
    expect(guarded.status()).toEqual({ status: "recorded" });
  });

  it("P04 when on and the write throws (a read-only filesystem), the call still returns and the status names the failure", () => {
    const guarded = guardedRecorder(true, () => { throw Object.assign(new Error("EROFS: read-only file system, open '/var/task/x'"), { code: "EROFS" }); });
    expect(guarded.recorder(RECORD)).toBeNull();
    const status = guarded.status();
    expect(status.status).toBe("record_failed");
    if (status.status !== "record_failed") throw new Error("expected record_failed");
    expect(status.reason).toContain("(EROFS)");
    expect(status.reason).not.toContain("/var/task");
  });

  it("P05 /api/plan carries the record status on verified, refused and planner-error replies", async () => {
    const off = { status: "not_recorded", reason: NOT_RECORDED_WHEN_OFF } as const;
    expect((await routeWith({ ok: true, output: PLAN, record: off })).body).toMatchObject({ status: "verified", plannerRecord: off });
    expect((await routeWith({ ok: true, output: "not json", record: off })).body).toMatchObject({ status: "refused", plannerRecord: off });
    const failed = { status: "record_failed", reason: "r" } as const;
    expect((await routeWith({ ok: false, code: "PLANNER_TIMEOUT", record: failed })).body).toMatchObject({ status: "error", code: "PLANNER_TIMEOUT", plannerRecord: failed });
  });

  it("P06 a misconfigured setting refuses with RECORDING_MISCONFIGURED instead of guessing on or off", async () => {
    const reply = await routeWith({ ok: false, code: "RECORDING_MISCONFIGURED", record: { status: "not_recorded", reason: "Not recorded: no planner call was made." } });
    expect(reply.status).toBe(503);
    expect(reply.body).toMatchObject({ status: "error", code: "RECORDING_MISCONFIGURED", retryable: false });
  });

  it("P07 a pending change saved before this field existed still loads, with the record status marked unknown", () => {
    const parsed = pendingChangeSchema.parse({ chainId: 84532, oldRuleId: "1", startAt: "0", plan: { ...VERIFIED_WITHOUT_RECORD } });
    expect(parsed.plan.plannerRecord).toEqual(RECORD_UNKNOWN_SAVED_EARLIER);
  });
});

const VERIFIED_WITHOUT_RECORD = {
  status: "verified", summary: "s", newAddressWarnings: [], owner: SAVINGS, actionChainId: 84532, actionChainName: "Base Sepolia",
  executor: "0x697ee576c5909c06Cf2326924d31a8b0a2273750", now: "1", approval: null, approve: null,
  createRule: { chainId: 84532, to: "0x697ee576c5909c06Cf2326924d31a8b0a2273750", data: "0x78a52267" },
  notes: { limitsSource: { perRun: "default", perDay: "default", expiry: "default", maxRuns: "none" }, approvalDays: "30" },
  aiSaid: null,
};
