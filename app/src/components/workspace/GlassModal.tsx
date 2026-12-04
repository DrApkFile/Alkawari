"use client";

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { GLASS_MODAL } from "./sidebarStyles.ts";

interface Props {
  readonly label: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly wide?: boolean;
  readonly open?: boolean;
}

export function GlassModal({ label, onClose, children, wide = false, open = true }: Props) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); };
  }, [onClose, open]);

  return (
    <div className={`${open ? "flex" : "hidden"} fixed inset-0 z-50 items-center justify-center bg-[rgba(30,50,90,0.25)] p-3`} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={label} className={`${GLASS_MODAL} ${wide ? "w-[min(34rem,calc(100vw-1.5rem))]" : ""} max-h-[90dvh] overflow-y-auto`}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg tracking-tight">{label}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 rounded-full hover:bg-white/70 cursor-pointer"><X className="w-4 h-4" aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
