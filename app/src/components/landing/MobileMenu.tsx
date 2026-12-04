"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { APP_HREF, NAV_ITEMS } from "./links.ts";

const PILL = "flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 backdrop-blur-md border border-white/20 text-[rgba(30,50,90,0.9)] text-xs font-normal";
const LINK = "block px-3 py-2 rounded-full text-[rgba(30,50,90,0.9)] hover:bg-white/60 transition-colors";

export function MobileMenu({ appLink = false }: { readonly appLink?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => { window.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div className="md:hidden">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => { setOpen(!open); }} className={PILL}>
        {open ? <X className="w-4 h-4" aria-hidden /> : <Menu className="w-4 h-4" aria-hidden />}
        Menu
      </button>
      {open && (
        <div id={panelId} className="absolute left-4 right-4 top-full z-20 p-2 rounded-[1.5rem] bg-white/80 backdrop-blur-xl border border-white/20">
          <ul aria-label="Main" className="flex flex-col text-sm">
            {appLink && <li><a href={APP_HREF} className={LINK}>Make a promise</a></li>}
            {NAV_ITEMS.map((item) => (
              <li key={item.label}>
                <a href={item.href} className={LINK}>{item.label}</a>
                {item.menu.length > 0 && (
                  <ul aria-label={item.label} className="pl-4 text-[13px]">
                    {item.menu.filter((link) => link.href !== item.href).map((link) => (
                      <li key={link.label}><a href={link.href} className={`${LINK} text-[rgba(30,50,90,0.7)]`}>{link.label}</a></li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
