import Link from "next/link";
import { RuleStatusView } from "../../../../../../components/rule/RuleStatusView.tsx";
import { parseRuleParams, ruleHref } from "../../../../../../lib/ruleParams.ts";
import { hostedBotUrl } from "../../../../../../lib/server/hostedBotUrl.ts";

interface Props {
  readonly params: Promise<{ readonly a: string; readonly b: string; readonly c: string }>;
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

export default async function RulePage({ params, searchParams }: Props) {
  const { a, b, c } = await params;
  const parsed = parseRuleParams(a, b, c, (await searchParams)["from"]);
  return (
    <main>
      <header className="masthead">
        <h1>Your rule</h1>
        <p className="lede">A live record read from the chains: what the executor did, and what the Reactive engine saw.</p>
      </header>
      {parsed === null ? (
        <p className="error">This link does not name an Alkawari deployment, a testnet chain and a rule number.</p>
      ) : (
        <>
          <p>
            <Link href={ruleHref(parsed.deployment, parsed.chainId, parsed.ruleId, parsed.fromHint, true)}>
              Receipt: what you signed, read back from the chain
            </Link>
          </p>
          <RuleStatusView deployment={parsed.deployment} chainId={parsed.chainId} ruleId={parsed.ruleId} fromHint={parsed.fromHint} botServiceUrl={hostedBotUrl()} />
        </>
      )}
    </main>
  );
}
