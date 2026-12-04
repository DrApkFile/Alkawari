import { TriangleAlert } from "lucide-react";

export function DemoChip() {
  return (
    <p data-testid="demo-chip" className="mb-2 ml-3 inline-flex items-center gap-1.5 rounded-full bg-amber-300/45 border border-amber-500/40 text-amber-950 px-2.5 py-0.5 text-[12px]">
      <TriangleAlert className="w-3.5 h-3.5" aria-hidden />
      Using DEMO contacts: names pay fixed demo addresses
    </p>
  );
}
