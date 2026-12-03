"use client";

import { useState } from "react";
import { browserPost, hostedBotClient } from "../lib/hostedBot.ts";
import { runLinkFlow, type LinkStep } from "../lib/linkFlow.ts";
import { signMessage } from "../lib/wallet.ts";
import { useWallet } from "./useWallet.ts";
import { WalletChooser } from "./WalletChooser.tsx";

function StepView({ step }: { readonly step: LinkStep }) {
  switch (step.phase) {
    case "idle":
      return null;
    case "requesting":
      return <p className="muted" role="status">Asking the alert service for a one-time code…</p>;
    case "signing":
      return (
        <div role="status">
          <p>Sign this message in your wallet. It is free and is not a transaction:</p>
          <pre className="small">{step.message}</pre>
        </div>
      );
    case "verifying":
      return <p className="muted" role="status">Checking the signature…</p>;
    case "waiting":
      return (
        <div className="notice" role="status">
          <p>Waiting for Telegram. Open the bot and press <strong>Start</strong>; it replies &ldquo;Linked to …&rdquo;.</p>
          <p><a href={step.botUrl} target="_blank" rel="noopener noreferrer">Open the Alkawari bot in Telegram</a></p>
        </div>
      );
    case "linked":
      return <p className="ok" role="status">Linked. Alerts for this wallet&rsquo;s rules arrive in that Telegram chat within about a minute of the event. Send /stop to the bot to unlink.</p>;
    case "failed":
      return <p className="error" role="alert">Not linked: {step.reason}</p>;
  }
}

export function TelegramAlerts({ botServiceUrl }: { readonly botServiceUrl: string | null }) {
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
      report: setStep,
    }, account);
  }

  return (
    <section className="panel" aria-labelledby="telegram-title">
      <h2 id="telegram-title">Alerts on Telegram</h2>
      {baseUrl === null ? (
        <p className="muted">Telegram alerts are not set up on this deployment of the app. You can still run the self-hosted notifier.</p>
      ) : (
        <>
          <p className="muted">
            Alkawari&rsquo;s bot service messages you when your rules run, refuse or raise an alert. You sign one free message to prove the wallet is yours.
            Ordinary wallets only; smart-contract wallets are not supported. The service keeps the link between this wallet and your Telegram chat until you send /stop.
          </p>
          {wallet.account === null ? (
            <button type="button" className="secondary" disabled={wallet.choices.length === 0} onClick={wallet.connect}>Connect wallet</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => { void link(); }}>Get alerts on Telegram</button>
          )}
          <StepView step={step} />
          <WalletChooser wallet={wallet} />
        </>
      )}
    </section>
  );
}
