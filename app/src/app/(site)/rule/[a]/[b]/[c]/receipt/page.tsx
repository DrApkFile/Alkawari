import Link from "next/link";
import { ReceiptView } from "../../../../../../../components/receipt/ReceiptView.tsx";
import { parseRuleParams, ruleHref } from "../../../../../../../lib/ruleParams.ts";

interface Props {
  readonly params: Promise<{ readonly a: string; readonly b: string; readonly c: string }>;
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

export default async function ReceiptPage({ params, searchParams }: Props) {
  const { a, b, c } = await params;
  const parsed = parseRuleParams(a, b, c, (await searchParams)["from"]);
  return (
    <main>
      <header className="masthead">
        <h1>Receipt</h1>
        <p className="lede">The summary you signed, its fingerprint, and the rule as the chain holds it now.</p>
      </header>
      {parsed === null ? (
        <p className="error">This link does not name an Alkawari deployment, a testnet chain and a rule number.</p>
      ) : (
        <>
          <p><Link href={ruleHref(parsed.deployment, parsed.chainId, parsed.ruleId, parsed.fromHint)}>Back to the rule</Link></p>
          <ReceiptView deployment={parsed.deployment} chainId={parsed.chainId} ruleId={parsed.ruleId} fromHint={parsed.fromHint} />
        </>
      )}
    </main>
  );
}
