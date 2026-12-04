"use client";

import { motion } from "motion/react";
import { PREVIEW_OWNER } from "../../lib/preview.ts";
import { ChatComposer } from "./ChatComposer.tsx";
import { DemoChip } from "./DemoChip.tsx";
import { ExampleChips } from "./ExampleChips.tsx";

interface Props {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  readonly planning: boolean;
  readonly walletConnected: boolean;
  readonly demo: boolean;
}

export function EmptyState({ value, onChange, onSend, planning, walletConnected, demo }: Props) {
  return (
    <div className="min-h-full flex flex-col items-center justify-center gap-5 px-1 py-8 max-w-2xl mx-auto w-full">
      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="text-3xl sm:text-4xl md:text-5xl text-center tracking-tight leading-[1.1] text-[rgba(30,50,90,0.9)] text-balance">
        What should your money <em className="italic">promise</em>?
      </motion.h1>
      <p className="text-center text-[14px] md:text-base text-[#5E6470] max-w-lg text-pretty">
        <em>Alkawari</em> is Hausa for &ldquo;promise&rdquo;. One sentence that names the token, the network, who gets paid and how much. You read exactly what it will do, then sign.
      </p>
      <div className="w-full">
        {demo && <DemoChip />}
        <ChatComposer value={value} onChange={onChange} onSend={onSend} planning={planning} big />
      </div>
      <ExampleChips onPick={onChange} testId="examples" />
      <div className="text-center text-[12px] text-[#5E6470] space-y-1 max-w-lg">
        <p>Testnet only: Base Sepolia and Unichain Sepolia, with test USDC.</p>
        {!walletConnected && (
          <p>No wallet connected: the plan is checked for the DEMO preview wallet <code className="address font-mono break-all">{PREVIEW_OWNER}</code>. Connect a wallet to plan for yours and sign.</p>
        )}
      </div>
    </div>
  );
}
