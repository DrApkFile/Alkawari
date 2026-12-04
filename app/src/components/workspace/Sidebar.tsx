"use client";

import { Activity, Plus, ShieldCheck, Swords, X } from "lucide-react";
import { HOME_HREF } from "../landing/links.ts";
import { SidebarContacts } from "./SidebarContacts.tsx";
import { SidebarRules } from "./SidebarRules.tsx";
import { SidebarTelegram } from "./SidebarTelegram.tsx";
import { SidebarWallet } from "./SidebarWallet.tsx";
import { SIDEBAR_ITEM } from "./sidebarStyles.ts";
import type { Contacts } from "./useContacts.ts";

interface Props {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onNew: () => void;
  readonly contacts: Contacts;
  readonly botServiceUrl: string | null;
}

const LINKS = [
  { href: "/proof", label: "Proof", Icon: ShieldCheck },
  { href: "/break", label: "Try to break it", Icon: Swords },
  { href: "/status", label: "Status", Icon: Activity },
] as const;

export function Sidebar({ open, onClose, onNew, contacts, botServiceUrl }: Props) {
  return (
    <>
      {open && <div className="md:hidden fixed inset-0 z-30 bg-[rgba(30,50,90,0.25)]" aria-hidden onClick={onClose} />}
      <aside
        id="workspace-sidebar"
        aria-label="Workspace"
        className={`${open ? "flex" : "hidden"} md:flex flex-col gap-4 w-[min(19rem,calc(100vw-2rem))] md:w-72 shrink-0 bg-white/30 backdrop-blur-xl rounded-[1.5rem] md:rounded-[2.2rem] p-3 text-[rgba(30,50,90,0.9)] max-md:fixed max-md:z-40 max-md:inset-y-3 max-md:left-3 max-md:bg-white/80 md:h-full`}
      >
        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <a href={HOME_HREF} className="flex items-center gap-2 no-underline!">
            <img src="/logo-mark.svg" alt="" className="h-8 w-auto" />
            <span className="text-lg tracking-tight">Alkawari</span>
          </a>
          <button type="button" aria-label="Close menu" onClick={onClose} className="md:hidden p-1.5 rounded-full hover:bg-white/60 cursor-pointer"><X className="w-4 h-4" aria-hidden /></button>
        </div>
        <button type="button" onClick={onNew} className="flex items-center gap-2 w-fit rounded-full bg-[rgba(30,50,90,0.85)] hover:bg-[rgba(30,50,90,1)] text-white pl-1.5 pr-4 py-1.5 text-[14px] cursor-pointer transition-colors">
          <span className="bg-white/20 p-1 rounded-full"><Plus className="w-4 h-4" aria-hidden /></span> New promise
        </button>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-5 pr-1">
          <SidebarRules />
          <SidebarContacts contacts={contacts} />
          <section aria-labelledby="telegram-title">
            <h2 id="telegram-title" className="sr-only">Alerts</h2>
            <SidebarTelegram botServiceUrl={botServiceUrl} />
          </section>
        </div>
        <div className="border-t border-[rgba(30,50,90,0.12)] pt-2 space-y-2">
          <nav aria-label="Site">
            {LINKS.map(({ href, label, Icon }) => (
              <a key={href} href={href} className={`${SIDEBAR_ITEM} py-1.5!`}><Icon className="w-4 h-4" aria-hidden /> {label}</a>
            ))}
          </nav>
          <SidebarWallet />
        </div>
      </aside>
    </>
  );
}
