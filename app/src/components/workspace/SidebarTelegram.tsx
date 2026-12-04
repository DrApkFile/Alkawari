"use client";

import { Send } from "lucide-react";
import { useCallback, useState } from "react";
import type { LinkStep } from "../../lib/linkFlow.ts";
import { TelegramAlerts } from "../TelegramAlerts.tsx";
import { GlassModal } from "./GlassModal.tsx";
import { ICON, ROW } from "./sidebarStyles.ts";

export function SidebarTelegram({ botServiceUrl, rail }: { readonly botServiceUrl: string | null; readonly rail: boolean }) {
  const [open, setOpen] = useState(false);
  const [linked, setLinked] = useState(false);
  const onStep = useCallback((step: LinkStep) => { setLinked(step.phase === "linked"); }, []);
  const close = useCallback(() => { setOpen(false); }, []);
  const status = linked ? "Linked" : "Not linked here";
  return (
    <>
      <button type="button" className={`${ROW} ${rail ? "justify-center" : ""}`} aria-haspopup="dialog" aria-label={`Telegram alerts, ${status}`} title={rail ? `Telegram alerts: ${status}` : undefined} onClick={() => { setOpen(true); }}>
        <Send className={ICON} aria-hidden />
        {!rail && <span className="flex-1 truncate">Telegram alerts</span>}
        <span data-testid="telegram-status" className={`flex items-center gap-1.5 text-[11px] text-[#5E6470] ${rail ? "sr-only" : ""}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${linked ? "bg-emerald-600" : "bg-[rgba(30,50,90,0.3)]"}`} aria-hidden />
          {status}
        </span>
      </button>
      <GlassModal label="Telegram alerts" wide open={open} onClose={close}>
        <TelegramAlerts botServiceUrl={botServiceUrl} onStep={onStep} />
      </GlassModal>
    </>
  );
}
