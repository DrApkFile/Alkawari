import Link from "next/link";
import { ReceiptView } from "../../../../../components/receipt/ReceiptView.tsx";
import { parseRuleParams } from "../../../../../lib/ruleParams.ts";

interface Props {
  readonly params: Promise<{ readonly chainId: string; readonly ruleId: string }>;
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

export default async function ReceiptPage({ params, searchParams }: Props) {
  const { chainId, ruleId } = await params;
  const parsed = parseRuleParams(chainId, ruleId, (await searchParams)["from"]);
  return (
    <main>
      <header className="masthead">
        <h1>Receipt</h1>
        <p className="lede">The summary you signed, its fingerprint, and the rule as the chain holds it now.</p>
      </header>
      {parsed === null ? (
        <p className="error">This link does not name an Alkawari testnet chain and a rule number.</p>
      ) : (
        <>
          <p><Link href={`/rule/${parsed.chainId}/${parsed.ruleId.toString()}${parsed.fromHint === null ? "" : `?from=${parsed.fromHint.toString()}`}`}>Back to the rule</Link></p>
          <ReceiptView chainId={parsed.chainId} ruleId={parsed.ruleId} fromHint={parsed.fromHint} />
        </>
      )}
    </main>
  );
}
