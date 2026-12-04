import Link from "next/link";
import { PageHeader } from "../../../../../../../components/ui/PageHeader.tsx";
import { ERROR, MAIN } from "../../../../../../../components/ui/styles.ts";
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
    <main className={MAIN}>
      <PageHeader title="Receipt">The summary you signed, its fingerprint, and the rule as the chain holds it now.</PageHeader>
      {parsed === null ? (
        <p className={`${ERROR} my-4`} role="alert">This link does not name an Alkawari deployment, a testnet chain and a rule number.</p>
      ) : (
        <>
          <p className="my-3"><Link href={ruleHref(parsed.deployment, parsed.chainId, parsed.ruleId, parsed.fromHint)}>Back to the rule</Link></p>
          <ReceiptView deployment={parsed.deployment} chainId={parsed.chainId} ruleId={parsed.ruleId} fromHint={parsed.fromHint} />
        </>
      )}
    </main>
  );
}
