import type { Detail, Gaps } from "../lib/sentenceGaps.ts";
import { CHIP, CHIPS, LIST, MUTED_SMALL } from "./ui/styles.ts";

const DETAIL_TEXT: Readonly<Record<Detail, string>> = {
  token: "the token (USDC)",
  chain: "the network (Base or Unichain)",
  recipient: "who gets paid (a name from your contacts or a full 0x address)",
  amount: "how much (a percentage such as 10%, or an amount such as 2 USDC)",
};

export function AmbiguousHelp({ gaps, onPick }: { readonly gaps: Gaps; readonly onPick: (sentence: string) => void }) {
  return (
    <div className="gaps my-3 rounded-[1.2rem] bg-white/50 border border-white/50 px-4 py-3" data-testid="ambiguous-help">
      {gaps.missing.length === 0 ? (
        <p>Alkawari&rsquo;s code found a token, a network, a recipient and an amount in your sentence, so the unclear part is something else. Try one of the examples above.</p>
      ) : (
        <>
          <p>Alkawari&rsquo;s code checked your sentence. It does not say:</p>
          <ul className={LIST} data-testid="missing">
            {gaps.missing.map((detail) => <li key={detail} data-detail={detail}>{DETAIL_TEXT[detail]}</li>)}
          </ul>
        </>
      )}
      {gaps.corrections.length > 0 && (
        <>
          <p className={MUTED_SMALL}>Examples with those filled in. Pick one to plan it; you still review the summary before anything is signed.</p>
          <div className={CHIPS}>
            {gaps.corrections.map((text) => (
              <button key={text} type="button" className={CHIP} onClick={() => { onPick(text); }}>{text}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
