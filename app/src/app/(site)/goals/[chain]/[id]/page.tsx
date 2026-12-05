import { notFound } from "next/navigation";
import { GoalDetail } from "../../../../../components/goals/GoalDetail.tsx";

export default async function Page({ params }: { readonly params: Promise<{ readonly chain: string; readonly id: string }> }) {
  const { chain, id } = await params;
  if (!/^(84532|1301)$/.test(chain) || !/^[1-9]\d{0,77}$/.test(id) || BigInt(id) >= 2n ** 256n) notFound();
  return <GoalDetail key={`${chain}:${id}`} chainId={Number(chain)} id={BigInt(id)} />;
}
