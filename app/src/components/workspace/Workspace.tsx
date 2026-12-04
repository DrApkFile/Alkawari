"use client";

import { Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PREVIEW_OWNER } from "../../lib/preview.ts";
import { useWallet } from "../useWallet.ts";
import { ChatComposer } from "./ChatComposer.tsx";
import { EarlierTurn } from "./EarlierTurn.tsx";
import { DemoChip } from "./DemoChip.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { LiveTurn } from "./LiveTurn.tsx";
import { Sidebar } from "./Sidebar.tsx";
import { UserBubble } from "./UserBubble.tsx";
import { useContacts } from "./useContacts.ts";
import { useThread } from "./useThread.ts";

const SIDEBAR_ANCHORS = ["#rules-title", "#book-title", "#demo-contacts-title", "#telegram-title"];

export function Workspace({ botServiceUrl }: { readonly botServiceUrl: string | null }) {
  const wallet = useWallet();
  const contacts = useContacts();
  const thread = useThread(wallet.account ?? PREVIEW_OWNER, contacts.active);
  const [draft, setDraft] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const turns = thread.turns;
  const last = turns.at(-1);

  useEffect(() => { if (SIDEBAR_ANCHORS.includes(window.location.hash)) setDrawer(true); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [turns.length]);

  function send(text: string) {
    if (thread.planning || text.trim().length === 0) return;
    thread.send(text);
    setDraft("");
  }

  function fresh() {
    thread.clear();
    setDraft("");
    setDrawer(false);
  }

  return (
    <div className="site-backdrop relative w-full max-w-[1536px] mx-auto flex-1 min-h-0 rounded-[1.5rem] md:rounded-[2.2rem] overflow-hidden flex text-[rgba(30,50,90,0.9)]">
      <Sidebar open={drawer} collapsed={collapsed} onCollapse={setCollapsed} onClose={() => { setDrawer(false); }} onNew={fresh} contacts={contacts} botServiceUrl={botServiceUrl} />
      <main className="flex-1 min-w-0 flex flex-col p-2 md:p-4">
        <div className="md:hidden flex items-center gap-2 px-1 pb-2">
          <button type="button" aria-label="Open menu" aria-expanded={drawer} aria-controls="workspace-sidebar" onClick={() => { setDrawer(true); }} className="p-2 rounded-full bg-white/60 backdrop-blur-md border border-white/20 cursor-pointer">
            <Menu className="w-5 h-5" aria-hidden />
          </button>
          <span className="text-base tracking-tight">Alkawari</span>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-1 md:px-6">
          {turns.length === 0 ? (
            <EmptyState demo={contacts.demo} value={draft} onChange={setDraft} onSend={() => { send(draft); }} planning={thread.planning} walletConnected={wallet.account !== null} />
          ) : (
            <div className="max-w-3xl mx-auto pb-6" aria-live="polite">
              {turns.map((turn) => (
                <div key={turn.id} data-testid="turn">
                  <UserBubble text={turn.sentence} />
                  {turn === last && !turn.restored ? <LiveTurn turn={turn} book={contacts.active} onPick={send} /> : <EarlierTurn turn={turn} onReplan={send} planning={thread.planning} />}
                </div>
              ))}
              {thread.saveFailed && <p className="text-[12px] text-amber-900 my-2">This browser could not save the thread; it lasts until you close the page.</p>}
              <div ref={end} />
            </div>
          )}
        </div>
        {turns.length > 0 && (
          <div className="max-w-3xl w-full mx-auto pt-2 px-1">
            {contacts.demo && <DemoChip />}
            <ChatComposer value={draft} onChange={setDraft} onSend={() => { send(draft); }} planning={thread.planning} big={false} />
            <p className="text-center text-[11px] text-[#5E6470] mt-1.5">Testnet only. The summary you approve is written by code from the checked plan, never by the AI.</p>
          </div>
        )}
      </main>
    </div>
  );
}
