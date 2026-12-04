"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { TelegramAlerts } from "../TelegramAlerts.tsx";
import { GlassModal } from "./GlassModal.tsx";
import { SIDEBAR_ITEM } from "./sidebarStyles.ts";

export function SidebarTelegram({ botServiceUrl }: { readonly botServiceUrl: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={SIDEBAR_ITEM} aria-haspopup="dialog" onClick={() => { setOpen(true); }}>
        <Send className="w-4 h-4" aria-hidden /> Alerts on Telegram
      </button>
      {open && (
        <GlassModal label="Telegram alerts" wide onClose={() => { setOpen(false); }}>
          <TelegramAlerts botServiceUrl={botServiceUrl} />
        </GlassModal>
      )}
    </>
  );
}
