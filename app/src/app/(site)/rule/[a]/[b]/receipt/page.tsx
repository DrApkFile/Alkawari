import { redirect } from "next/navigation";
import { legacyRuleHref } from "../../../../../../lib/ruleParams.ts";

interface Props {
  readonly params: Promise<{ readonly a: string; readonly b: string }>;
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

export default async function LegacyRuleLink({ params, searchParams }: Props) {
  const { a, b } = await params;
  redirect(legacyRuleHref(a, b, (await searchParams)["from"], true));
}
