import { createRoot } from "react-dom/client";
import { verifyGoals } from "@alkawari/core/goals";
import { GoalReview } from "../../src/components/goals/GoalReview.tsx";
import { WalletProvider } from "../../src/components/wallet/WalletProvider.tsx";
import { useWallet } from "../../src/components/useWallet.ts";
import { goalsCheckedSchema, goalsRequestSchema } from "../../src/lib/goals/api.ts";
import { GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, GOAL_TEST_TEXT, goalContext } from "../../../packages/core/test/goals/fixture.ts";

const ctx = goalContext();
const checked = verifyGoals(GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, ctx);
if (!checked.ok) throw new Error(checked.code);
const review = { checked, request: goalsRequestSchema.parse({ sentence: GOAL_TEST_TEXT, connectedAddress: ctx.connectedAddress, addressBook: [...ctx.addressBook], settings: GOAL_TEST_SETTINGS }), response: goalsCheckedSchema.parse({ status: "checked", model: GOAL_TEST_MODEL, context: { now: ctx.now.toString(), deployment: ctx.deployment, policy: { perDay: "0", protectedBalance: "0", version: "0", paused: false } }, summary: checked.summary, summaryHash: checked.summaryHash, plannerRecord: { status: "recorded" } }) };
function Harness() {
  const wallet = useWallet();
  return <main className="p-4 max-w-3xl mx-auto"><h1>Controlled goals component test</h1><p>Local mocked RPC and test wallet; this is not live transaction evidence.</p><button onClick={wallet.connect}>Connect controlled wallet</button><GoalReview review={review} saved={true} /></main>;
}
const root = document.getElementById("root");
if (root === null) throw new Error("Missing test mount");
createRoot(root).render(<WalletProvider><Harness /></WalletProvider>);
