import { CODE, DETAILS, MUTED } from "../ui/styles.ts";

export function Raw({ text }: { readonly text: string | null }) {
  if (text === null) return null;
  return (
    <details className={`raw inline-block ml-1.5 align-baseline text-[12px] ${MUTED} ${DETAILS}`}>
      <summary>raw</summary>
      <code className={CODE}>{text}</code>
    </details>
  );
}
