import type { Recorder } from "@alkawari/planner";
import { NOT_RECORDED_WHEN_OFF, type PlannerRecordStatus } from "../planApi.ts";

export const RECORDS_ENV = "ALKAWARI_PLANNER_RECORDS";

export type RecordingSetting = { readonly ok: true; readonly on: boolean } | { readonly ok: false; readonly value: string };

export function readRecording(env: Readonly<Record<string, string | undefined>>): RecordingSetting {
  const value = env[RECORDS_ENV];
  if (value === undefined || value === "" || value === "on") return { ok: true, on: true };
  if (value === "off") return { ok: true, on: false };
  return { ok: false, value };
}

export interface GuardedRecorder {
  readonly recorder: Recorder;
  readonly status: () => PlannerRecordStatus;
}

function describe(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") return error.code;
  return error instanceof Error ? error.name : "unknown error";
}

export function guardedRecorder(on: boolean, write: Recorder): GuardedRecorder {
  let status: PlannerRecordStatus = on ? { status: "record_failed", reason: "The planner returned without handing over a record." } : { status: "not_recorded", reason: NOT_RECORDED_WHEN_OFF };
  const recorder: Recorder = (record) => {
    if (!on) return null;
    try {
      const path = write(record);
      status = path === null ? { status: "record_failed", reason: "The recorder wrote no file." } : { status: "recorded" };
      return path;
    } catch (error) {
      status = { status: "record_failed", reason: `Writing the planner-call record failed (${describe(error)}). The plan below is still the model's real answer, checked as usual.` };
      return null;
    }
  };
  return { recorder, status: () => status };
}
