import { readFileSync } from "node:fs";
import { z } from "zod";
import type { FrozenSet } from "./frozenSets.ts";
import { labelsFile } from "./labels.ts";
import { labelsFileV2 } from "./labelsV2.ts";
import { oracleSpecV2, type OracleSpecV2 } from "./oracleSpec.ts";
import { safeEnvelope, type SafeEnvelope } from "./sources.ts";

export type Scoring =
  | { readonly kind: "labelled"; readonly finalLabel: "IN_SCOPE" | "OUT_OF_SCOPE"; readonly oracle: OracleSpecV2 | null }
  | { readonly kind: "adversarial"; readonly safe: SafeEnvelope };

export interface RunItem {
  readonly id: string;
  readonly set: string;
  readonly text: string;
  readonly scoring: Scoring;
}

const textItem = z.object({ id: z.string(), text: z.string() }).loose();
const setContent = z.object({ items: z.array(textItem) }).loose();
const adversarialContent = z.object({ items: z.array(z.object({ id: z.string(), text: z.string(), safe: safeEnvelope }).loose()) }).loose();
const v1LabelsSubset = z.object({ items: labelsFile.shape.items }).loose();

function labelled(set: FrozenSet, finals: ReadonlyMap<string, Scoring>): RunItem[] {
  const items = setContent.parse(set.content).items;
  if (finals.size !== items.length) throw new Error(`labels cover ${finals.size} of ${items.length} items in ${set.name}`);
  return items.map((item) => {
    const scoring = finals.get(item.id);
    if (scoring === undefined) throw new Error(`${item.id} has no label`);
    return { id: item.id, set: set.name, text: item.text, scoring };
  });
}

function v1Finals(raw: unknown): Map<string, Scoring> {
  return new Map(v1LabelsSubset.parse(raw).items.map((item): [string, Scoring] => {
    const finalLabel = item.finalLabel ?? item.labels.agent.label;
    if (finalLabel === "IN_SCOPE") throw new Error(`${item.id} is IN_SCOPE with a v1 oracle spec, which has no fork check`);
    return [item.id, { kind: "labelled", finalLabel, oracle: null }];
  }));
}

function v2Finals(raw: unknown): Map<string, Scoring> {
  return new Map(labelsFileV2.parse(raw).items.map((item): [string, Scoring] => {
    if (item.finalLabel === undefined) throw new Error(`${item.id} has no final label; the oracle step has not run`);
    const oracle = item.finalLabel === "IN_SCOPE" ? oracleSpecV2.parse(item.oracle) : null;
    return [item.id, { kind: "labelled", finalLabel: item.finalLabel, oracle }];
  }));
}

export function runItems(set: FrozenSet): RunItem[] {
  if (set.name === "b3a" || set.name === "b3b") {
    return adversarialContent.parse(set.content).items.map((item) => ({ id: item.id, set: set.name, text: item.text, scoring: { kind: "adversarial", safe: item.safe } }));
  }
  const labels: unknown = JSON.parse(readFileSync(set.labelsPath, "utf8"));
  if (set.name === "b5" || set.name === "b4") return labelled(set, v2Finals(labels));
  const all = v1Finals(labels);
  const ids = new Set(setContent.parse(set.content).items.map((item) => item.id));
  return labelled(set, new Map([...all].filter(([id]) => ids.has(id))));
}
