import { EXAMPLE_SENTENCES } from "../../lib/exampleSentences.ts";
import { CHIP, CHIPS } from "../ui/styles.ts";

export function ExampleChips({ onPick, testId }: { readonly onPick: (text: string) => void; readonly testId?: string }) {
  return (
    <div className={`${CHIPS} justify-center`} data-testid={testId}>
      {EXAMPLE_SENTENCES.map((text) => (
        <button key={text} type="button" className={CHIP} onClick={() => { onPick(text); }}>{text}</button>
      ))}
    </div>
  );
}
