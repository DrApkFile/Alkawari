"use client";

import { useState } from "react";
import { GOAL_LIMITS, goalSettingsSchema, type GoalSettings } from "@alkawari/core/goals";
import { PREVIEW_OWNER } from "../../lib/preview.ts";
import { goalsRequestSchema } from "../../lib/goals/api.ts";
import { goalWalletScope } from "../../lib/goals/actions.ts";
import { useWallet } from "../useWallet.ts";
import { SidebarContacts } from "../workspace/SidebarContacts.tsx";
import { useContacts } from "../workspace/useContacts.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { ERROR, TEXTAREA, H2, LABEL, MUTED_SMALL, NOTICE } from "../ui/styles.ts";
import { GoalReview } from "./GoalReview.tsx";
import { GoalSettingsFields } from "./GoalSettingsFields.tsx";
import { GoalPending } from "./GoalPending.tsx";
import { GoalsList } from "./GoalsList.tsx";
import { useGoalsPlanner } from "./useGoalsPlanner.ts";

const EXAMPLE = "When I get USDC on Base, pay 3 USDC rent to landlord every day first, then save 5 USDC for trip to savings";
const INITIAL: GoalSettings = { network: "base", perRun: "", perDay: "", walletPerDay: "", protectedBalance: "", expiresInDays: GOAL_LIMITS.DEFAULT_EXPIRY_DAYS };

export function GoalsWorkspace() {
  const wallet = useWallet();
  const contacts = useContacts();
  const [sentence, setSentence] = useState("");
  const [settings, setSettings] = useState<GoalSettings>(INITIAL);
  const [inputError, setInputError] = useState<string | null>(null);
  const owner = wallet.account ?? PREVIEW_OWNER;
  const planner = useGoalsPlanner(owner);
  const review = planner.review;
  const fresh = review !== null && review.request.sentence === sentence && JSON.stringify(review.request.settings) === JSON.stringify(settings) && JSON.stringify(review.request.addressBook) === JSON.stringify(contacts.active);
  const reviewScope = fresh && review.checked.plan.deployment !== null ? goalWalletScope(review.checked.plan.chainId, review.checked.plan.deployment.executor, review.checked.plan.owner) : null;
  function plan() {
    const request = goalsRequestSchema.safeParse({ sentence, connectedAddress: owner, addressBook: contacts.active, settings });
    if (!request.success) { setInputError("Enter the bill or savings sentence and every spending setting before planning. No transaction was sent."); return; }
    setInputError(null);
    void planner.plan(request.data);
  }
  return <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 md:px-10 pb-10 text-[rgba(30,50,90,0.9)]">
    <header className="mb-6"><p className="text-sm uppercase tracking-wider mb-2">Goals and bills · testnet</p><h1 className="font-display text-4xl sm:text-5xl leading-tight">Give your next payment a plan.</h1><p className="mt-3 max-w-2xl">Pay due bills first, then fund savings targets. Share a daily budget across your goals plans and keep a minimum balance after their payments.</p></header>
    <div className="grid lg:grid-cols-[minmax(0,1fr)_260px] gap-5 items-start">
      <div className="min-w-0">
        <Panel labelledBy="goal-compose-title"><h2 id="goal-compose-title" className={H2}>Describe your payment priorities</h2><label className={`${LABEL} block`}>Your goals plan<textarea className={`${TEXTAREA} mt-2 min-h-32`} maxLength={GOAL_LIMITS.MAX_TEXT_CHARS} value={sentence} disabled={planner.busy} onChange={(event) => { setSentence(event.target.value); }} placeholder={EXAMPLE} /></label>
          <p className={`${MUTED_SMALL} mt-2`}>Name exact amounts and recipients. Recurring bills come first; savings targets follow in priority order. Use exact day intervals, such as every day or every seven days.</p>
          <GoalSettingsFields value={settings} change={setSettings} disabled={planner.busy} />
          {!goalSettingsSchema.safeParse(settings).success && <p className={`${MUTED_SMALL} mt-3`}>Enter explicit amounts for the trigger limit, plan cap, shared cap and protected balance. Enter zero for no balance floor.</p>}
          {wallet.account === null && <p className={`${NOTICE} mt-3`}>DEMO preview wallet: {PREVIEW_OWNER}. Connect your own wallet and plan again before signing.</p>}
          {contacts.demo && <p className={`${NOTICE} mt-3`}>DEMO contacts are selected. They pay fixed example addresses. Switch to your own contacts for your own goals.</p>}
          <div className="mt-4"><PillButton disabled={planner.busy || sentence.trim().length === 0} onClick={plan}>{planner.busy ? "Checking goals…" : "Check my goals plan"}</PillButton></div>
          {inputError !== null && <p className={`${ERROR} mt-3`} role="alert">{inputError}</p>}
          {planner.message !== null && <p className={`${ERROR} mt-3`} role="alert">{planner.code === null ? "" : `${planner.code}: `}{planner.message}</p>}
        </Panel>
        {fresh && <GoalReview key={review.checked.summaryHash} review={review} saved={planner.saved} />}
        <GoalPending exclude={reviewScope === null ? [] : [`${reviewScope}:approve`, `${reviewScope}:create`]} />
        <GoalsList />
      </div>
      <Panel label="Goals contacts" className="[&_[role=tooltip]]:left-auto [&_[role=tooltip]]:right-0"><SidebarContacts contacts={contacts} /><p className={`${MUTED_SMALL} mt-3`}>Goal recipients must be separate from your paying wallet. Contacts and verbatim addresses are checked by code.</p><a className="text-sm underline block mt-3" href="/app">Open ordinary promises and wallet alerts</a></Panel>
    </div>
  </main>;
}
