import { RuleStatusView } from "../../../../components/rule/RuleStatusView.tsx";
import { ACTION_CHAIN_IDS } from "../../../../lib/chains.ts";

const UINT = /^(0|[1-9]\d{0,76})$/;

interface Props {
  readonly params: Promise<{ readonly chainId: string; readonly ruleId: string }>;
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

export default async function RulePage({ params, searchParams }: Props) {
  const { chainId, ruleId } = await params;
  const query = await searchParams;
  const from = query["from"];
  const chain = UINT.test(chainId) ? Number(chainId) : null;
  const valid = chain !== null && ACTION_CHAIN_IDS.includes(chain) && UINT.test(ruleId) && ruleId !== "0";
  return (
    <main>
      <header className="masthead">
        <h1>Your rule</h1>
        <p className="lede">A live record read from the chains: what the executor did, and what the Reactive engine saw.</p>
      </header>
      {valid ? (
        <RuleStatusView chainId={chain} ruleId={BigInt(ruleId)} fromHint={typeof from === "string" && UINT.test(from) ? BigInt(from) : null} />
      ) : (
        <p className="error">This link does not name an Alkawari testnet chain and a rule number.</p>
      )}
    </main>
  );
}
