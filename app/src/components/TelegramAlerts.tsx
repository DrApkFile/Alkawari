"use client";

import { useState } from "react";
import { browserPost, hostedBotClient } from "../lib/hostedBot.ts";
import { runLinkFlow, type LinkStep } from "../lib/linkFlow.ts";
import { signMessage } from "../lib/wallet.ts";
import { Panel } from "./ui/Panel.tsx";
import { PillButton } from "./ui/PillButton.tsx";
import { ERROR, H2, MUTED, NOTICE, OK, PRE } from "./ui/styles.ts";
import { useWallet } from "./useWallet.ts";

function StepView({ step }: { readonly step: LinkStep }) {
  switch (step.phase) {
    case "idle":
      return null;
    case "requesting":
      return <p className={MUTED} role="status">Asking the alert service for a one-time code…</p>;
    case "signing":
      return (
        <div role="status" className="space-y-2">
          <p>Sign this message in your wallet. It is free and is not a transaction:</p>
          <pre className={PRE}>{step.message}</pre>
        </div>
      );
    case "verifying":
      return <p className={MUTED} role="status">Checking the signature…</p>;
    case "waiting":
      return (
        <div className={NOTICE} role="status">
          <p>Waiting for Telegram. Open the bot and press <strong>Start</strong>; it replies &ldquo;Linked to …&rdquo;.</p>
          <p><a href={step.botUrl} target="_blank" rel="noopener noreferrer">Open the Alkawari bot in Telegram</a></p>
        </div>
      );
    case "linked":
      return <p className={OK} role="status">Linked. Alerts for this wallet&rsquo;s rules arrive in that Telegram chat within about a minute of the event. Send /stop to the bot to unlink.</p>;
    case "failed":
      return <p className={ERROR} role="alert">Not linked: {step.reason}</p>;
  }
}

export function TelegramAlerts({ botServiceUrl, onStep }: { readonly botServiceUrl: string | null; readonly onStep?: (step: LinkStep) => void }) {
  const wallet = useWallet();
  const [step, setStep] = useState<LinkStep>({ phase: "idle" });
  const baseUrl = botServiceUrl;
  const busy = step.phase === "requesting" || step.phase === "signing" || step.phase === "verifying" || step.phase === "waiting";

  async function link() {
    const { provider, account } = wallet;
    if (provider === null || account === null || baseUrl === null) return;
    await runLinkFlow({
      client: hostedBotClient(baseUrl, browserPost),
      sign: (message) => signMessage(provider, account, message),
      open: (url) => { window.open(url, "_blank", "noopener,noreferrer"); },
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      nowMs: () => Date.now(),
      report: (next) => {
        setStep(next);
        onStep?.(next);
      },
    }, account);
  }

  return (
    <Panel labelledBy="telegram-title">
      <h2 id="telegram-title" className={H2}>Alerts on Telegram</h2>
      {baseUrl === null ? (
        <p className={MUTED}>Telegram alerts are not set up on this deployment of the app. You can still run the self-hosted notifier.</p>
      ) : (
        <>
          <p className={`${MUTED} mb-3`}>
            Alkawari&rsquo;s bot service messages you when your rules run, refuse or raise an alert. You sign one free message to prove the wallet is yours.
            Ordinary wallets only; smart-contract wallets are not supported. The service keeps the link between this wallet and your Telegram chat until you send /stop.
          </p>
          {wallet.account === null ? (
            <PillButton variant="secondary" disabled={wallet.connecting} onClick={wallet.connect}>Connect wallet</PillButton>
          ) : (
            <PillButton disabled={busy} onClick={() => { void link(); }}>Get alerts on Telegram</PillButton>
          )}
          <div className="mt-3"><StepView step={step} /></div>
        </>
      )}
    </Panel>
  );
}
