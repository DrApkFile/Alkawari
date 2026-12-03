import Link from "next/link";
import { RuleStatusView } from "../../../../components/rule/RuleStatusView.tsx";
import { parseRuleParams } from "../../../../lib/ruleParams.ts";

interface Props {
  readonly params: Promise<{ readonly chainId: string; readonly ruleId: string }>;
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

export default async function RulePage({ params, searchParams }: Props) {
  const { chainId, ruleId } = await params;
  const parsed = parseRuleParams(chainId, ruleId, (await searchParams)["from"]);
  return (
    <main>
      <header className="masthead">
        <h1>Your rule</h1>
        <p className="lede">A live record read from the chains: what the executor did, and what the Reactive engine saw.</p>
      </header>
      {parsed === null ? (
        <p className="error">This link does not name an Alkawari testnet chain and a rule number.</p>
      ) : (
        <>
          <p>
            <Link href={`/rule/${parsed.chainId}/${parsed.ruleId.toString()}/receipt${parsed.fromHint === null ? "" : `?from=${parsed.fromHint.toString()}`}`}>
              Receipt: what you signed, read back from the chain
            </Link>
          </p>
          <RuleStatusView chainId={parsed.chainId} ruleId={parsed.ruleId} fromHint={parsed.fromHint} />
        </>
      )}
    </main>
  );
}
