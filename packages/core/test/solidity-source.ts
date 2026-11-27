import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CONTRACTS = fileURLToPath(new URL("../../../contracts/", import.meta.url));

export function readContract(relativePath: string): string {
  return readFileSync(`${CONTRACTS}${relativePath}`, "utf8");
}

function evaluate(expression: string, known: ReadonlyMap<string, bigint>): bigint {
  return expression
    .split("*")
    .map((factor) => factor.trim())
    .reduce((product, factor) => {
      if (/^[0-9_]+$/.test(factor)) return product * BigInt(factor.replaceAll("_", ""));
      const value = known.get(factor);
      if (value === undefined) throw new Error(`unknown Solidity constant ${factor}`);
      return product * value;
    }, 1n);
}

export function solidityConstants(source: string): ReadonlyMap<string, bigint> {
  const constants = new Map<string, bigint>();
  for (const match of source.matchAll(/uint\d*\s+internal\s+constant\s+(\w+)\s*=\s*([^;]+);/g)) {
    const [, name, expression] = match;
    if (name === undefined || expression === undefined) continue;
    constants.set(name, evaluate(expression, constants));
  }
  return constants;
}

export function libraryBody(source: string, library: string): string {
  const start = source.indexOf(`library ${library} {`);
  if (start < 0) throw new Error(`library ${library} not found`);
  return source.slice(start, source.indexOf("}", start));
}

export function structFields(source: string, struct: string): readonly { type: string; name: string }[] {
  const start = source.indexOf(`struct ${struct} {`);
  if (start < 0) throw new Error(`struct ${struct} not found`);
  const body = source.slice(start + struct.length + 9, source.indexOf("}", start));
  return Array.from(body.matchAll(/(\w+)\s+(\w+);/g), (match) => ({ type: match[1] ?? "", name: match[2] ?? "" }));
}

export function literalConstant(source: string, name: string): bigint {
  const match = new RegExp(`constant\\s+${name}\\s*=\\s*([0-9_]+);`).exec(source);
  if (match?.[1] === undefined) throw new Error(`constant ${name} not found`);
  return BigInt(match[1].replaceAll("_", ""));
}
