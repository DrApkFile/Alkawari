import Link from "next/link";
import { PageHeader } from "../../../../../../components/ui/PageHeader.tsx";
import { ERROR, MAIN } from "../../../../../../components/ui/styles.ts";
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
    <main className={MAIN}>
      <PageHeader title="Your rule">A live record read from the chains: what the executor did, and what the Reactive engine saw.</PageHeader>
      {parsed === null ? (
        <p className={`${ERROR} my-4`} role="alert">This link does not name an Alkawari deployment, a testnet chain and a rule number.</p>
      ) : (
        <>
          <p className="my-3">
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
