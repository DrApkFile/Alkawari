"use client";

import { Activity, PanelLeft, Plus, ShieldCheck, Swords, Target, X } from "lucide-react";
import { HOME_HREF } from "../landing/links.ts";
import { SidebarContacts } from "./SidebarContacts.tsx";
import { SidebarRules } from "./SidebarRules.tsx";
import { SidebarTelegram } from "./SidebarTelegram.tsx";
import { SidebarWallet } from "./SidebarWallet.tsx";
import { ICON, ROW } from "./sidebarStyles.ts";
import type { Contacts } from "./useContacts.ts";

interface Props {
  readonly open: boolean;
  readonly collapsed: boolean;
  readonly onCollapse: (collapsed: boolean) => void;
  readonly onClose: () => void;
  readonly onNew: () => void;
  readonly contacts: Contacts;
  readonly botServiceUrl: string | null;
}

const LINKS = [
  { href: "/goals", label: "Goals and bills", Icon: Target },
  { href: "/proof", label: "Proof", Icon: ShieldCheck },
  { href: "/break", label: "Try to break it", Icon: Swords },
  { href: "/status", label: "Status", Icon: Activity },
] as const;

export function Sidebar({ open, collapsed, onCollapse, onClose, onNew, contacts, botServiceUrl }: Props) {
  const rail = collapsed && !open;
  const center = rail ? "md:justify-center" : "";
  return (
    <>
      {open && <div className="md:hidden fixed inset-0 z-30 bg-[rgba(30,50,90,0.25)]" aria-hidden onClick={onClose} />}
      <aside
        id="workspace-sidebar"
        aria-label="Workspace"
        data-collapsed={rail ? "true" : "false"}
        className={`${open ? "flex" : "hidden"} md:flex flex-col gap-2 shrink-0 p-2 text-[13px] text-[rgba(30,50,90,0.9)] bg-white/40 backdrop-blur-xl border-r border-[rgba(30,50,90,0.1)] max-md:fixed max-md:z-40 max-md:inset-y-0 max-md:left-0 max-md:w-[min(17rem,calc(100vw-3rem))] max-md:bg-white/85 md:h-full md:transition-[width] md:duration-200 motion-reduce:transition-none ${rail ? "md:w-16" : "md:w-[260px]"}`}
      >
        <div className={`flex items-center gap-2 h-10 px-1 ${center}`}>
          {!rail && (
            <a href={HOME_HREF} className="flex flex-1 min-w-0 items-center gap-2 no-underline!">
              <img src="/logo-mark.svg" alt="" className="h-7 w-auto" />
              <span className="font-display text-[19px] tracking-tight">Alkawari</span>
            </a>
          )}
          <button type="button" aria-label={rail ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!rail} aria-controls="workspace-sidebar" onClick={() => { onCollapse(!collapsed); }} className="hidden md:flex p-2 rounded-xl hover:bg-white/55 cursor-pointer">
            <PanelLeft className={ICON} aria-hidden />
          </button>
          <button type="button" aria-label="Close menu" onClick={onClose} className="md:hidden p-2 rounded-xl hover:bg-white/55 cursor-pointer"><X className={ICON} aria-hidden /></button>
        </div>
        <button type="button" onClick={onNew} aria-label="New promise" title={rail ? "New promise" : undefined} className={`${ROW} ${center} font-medium`}>
          <Plus className={ICON} aria-hidden />
          {!rail && <span>New promise</span>}
        </button>
        {!rail && (
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden space-y-4 py-2">
            <SidebarRules />
            <SidebarContacts contacts={contacts} />
          </div>
        )}
        {rail && <div className="flex-1" />}
        <div className="space-y-0.5 border-t border-[rgba(30,50,90,0.1)] pt-2">
          <section aria-labelledby="telegram-title">
            <h2 id="telegram-title" className="sr-only">Alerts</h2>
            <SidebarTelegram botServiceUrl={botServiceUrl} rail={rail} />
          </section>
          <nav aria-label="Site">
            {LINKS.map(({ href, label, Icon }) => (
              <a key={href} href={href} aria-label={label} title={rail ? label : undefined} className={`${ROW} ${center} text-[rgba(30,50,90,0.75)]`}>
                <Icon className={ICON} aria-hidden />
                {!rail && <span>{label}</span>}
              </a>
            ))}
          </nav>
          <SidebarWallet rail={rail} />
        </div>
      </aside>
    </>
  );
}
