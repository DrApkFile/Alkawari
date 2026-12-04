import { Info } from "lucide-react";
import type { ReactNode } from "react";

export function InfoTip({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <span className="group relative inline-flex">
      <button type="button" aria-label={label} className="p-0.5 rounded-full text-[rgba(30,50,90,0.55)] hover:text-[rgba(30,50,90,0.9)] cursor-help">
        <Info className="w-3.5 h-3.5" aria-hidden />
      </button>
      <span role="tooltip" className="invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity pointer-events-none absolute left-0 top-full mt-1 z-50 w-56 rounded-xl bg-[rgba(30,50,90,0.95)] px-3 py-2 text-[12px] leading-snug text-white normal-case tracking-normal font-normal shadow-lg">
        {children}
      </span>
    </span>
  );
}
