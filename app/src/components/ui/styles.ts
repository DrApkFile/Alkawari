export const NAVY = "text-[rgba(30,50,90,0.9)]";
export const MUTED = "muted text-[#5E6470]";
export const SMALL = "small text-[13px] leading-snug";
export const MUTED_SMALL = `${MUTED} ${SMALL}`;

export const MAIN = "w-full max-w-3xl mx-auto px-3 sm:px-6 pb-16 text-[rgba(30,50,90,0.9)]";
export const MAIN_WIDE = "w-full max-w-6xl mx-auto px-3 sm:px-6 pb-16 text-[rgba(30,50,90,0.9)]";

export const H1 = "text-4xl sm:text-5xl md:text-6xl font-normal text-[#5E6470] tracking-tight leading-[1.05] mb-3";
export const LEDE = "text-sm sm:text-base md:text-lg text-[#5E6470] leading-relaxed max-w-2xl font-normal";
export const H2 = "text-xl md:text-2xl font-normal tracking-tight text-[rgba(30,50,90,0.95)] mb-3 wrap-anywhere";
export const H3 = "text-base md:text-lg font-normal tracking-tight text-[rgba(30,50,90,0.95)] mb-2";

export const PANEL = "panel my-4 p-4 md:p-6 rounded-[1.5rem] md:rounded-[2.2rem] backdrop-blur-xl min-w-0";
export const TONES = {
  plain: "bg-white/30",
  promise: "promise bg-white/50 ring-1 ring-emerald-700/25 shadow-[inset_4px_0_0_rgba(4,120,87,0.45)]",
  refusal: "refusal bg-red-50/60 ring-1 ring-red-700/25 shadow-[inset_4px_0_0_rgba(185,28,28,0.5)]",
} as const;
export type Tone = keyof typeof TONES;

export const TAG = "tag inline-block rounded-full bg-amber-300/30 border border-amber-500/30 text-amber-950 px-3 py-1 text-[12px] md:text-[13px] mb-3";
export const WARNING = "warning rounded-[1.2rem] bg-amber-300/40 border-2 border-amber-600/50 text-amber-950 px-4 py-3 my-3 text-base wrap-anywhere";
export const NOTICE = "notice rounded-[1.2rem] bg-amber-200/45 border border-amber-500/35 text-amber-950 px-4 py-2.5 my-3 wrap-anywhere";
export const OK = "ok text-emerald-800";
export const BAD = "bad text-red-800";
export const STALE = "stale text-amber-900";
export const ERROR = "error text-red-800";

export const SUMMARY = "summary whitespace-pre-wrap wrap-anywhere text-base md:text-lg leading-relaxed text-[rgba(30,50,90,0.98)] bg-white/65 border border-white/60 rounded-[1.2rem] px-4 py-3 my-3";
export const CODE = "font-mono text-[0.85em] wrap-anywhere";
export const ADDRESS = `address ${CODE}`;

export const LEDGER = "ledger list-none p-0 m-0 mb-3 divide-y divide-dashed divide-[rgba(30,50,90,0.15)] [&>li]:flex [&>li]:flex-wrap [&>li]:gap-x-3 [&>li]:gap-y-1 [&>li]:items-baseline [&>li]:py-2 [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li>span]:min-w-0 [&>li>span]:max-w-full";
export const LABEL = "font-medium text-[rgba(30,50,90,0.95)] sm:min-w-[7em]";
export const FACTS = "facts grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 m-0 [&>dt]:text-[#5E6470] [&>dd]:m-0 [&>dd]:wrap-anywhere";
export const LIST = "list-disc pl-5 my-2 space-y-1";

export const ROW = "row flex flex-wrap gap-2 items-end";
export const FIELD = "flex flex-col gap-1 text-[13px] text-[#5E6470]";
export const INPUT = "w-full rounded-full bg-white/70 border border-white/70 px-4 py-2 text-[15px] text-[rgba(30,50,90,0.95)] placeholder:text-[rgba(30,50,90,0.4)] outline-none focus-visible:ring-2 focus-visible:ring-[rgba(30,50,90,0.35)]";
export const TEXTAREA = "block w-full my-2 mb-3 resize-y rounded-[1.2rem] bg-white/70 border border-white/70 px-4 py-3 text-[15px] text-[rgba(30,50,90,0.95)] outline-none focus-visible:ring-2 focus-visible:ring-[rgba(30,50,90,0.35)]";

export const CHIPS = "chips flex flex-wrap gap-2 mt-2 mb-3";
export const CHIP = "chip text-left text-[13px] px-3 py-1.5 rounded-full bg-white/60 backdrop-blur-md border border-white/40 text-[rgba(30,50,90,0.9)] hover:bg-white/85 transition-colors cursor-pointer";
export const TEXT_BUTTON = "link text-red-800 underline underline-offset-2 cursor-pointer hover:text-red-950";

export const STEP = "step py-3 border-b border-dashed border-[rgba(30,50,90,0.15)] last:border-b-0 space-y-2";
export const DETAILS = "[&>summary]:cursor-pointer [&>summary]:text-[#5E6470] [&>summary]:w-fit";
export const PRE = "whitespace-pre-wrap wrap-anywhere bg-white/55 rounded-[1rem] p-3 text-[12px] font-mono";

export const LEVELS = {
  green: "bg-emerald-500/15 text-emerald-900 ring-1 ring-emerald-700/25",
  amber: "bg-amber-400/30 text-amber-950 ring-1 ring-amber-700/25",
  red: "bg-red-500/15 text-red-900 ring-1 ring-red-700/25",
} as const;
export const LEVEL = "level inline-block w-fit rounded-full px-2.5 py-0.5 text-[12px] font-semibold uppercase tracking-wider";

export const GLASS_MENU = "rounded-[1.2rem] bg-white/85 backdrop-blur-xl border border-white/40 shadow-[0_12px_40px_rgba(30,50,90,0.15)]";
export const MENU_ITEM = "flex w-full items-center gap-2 px-3 py-2 rounded-full text-left text-[14px] text-[rgba(30,50,90,0.9)] hover:bg-white/70 transition-colors cursor-pointer";

export const PROOF_TABLE = "proof w-full border-collapse text-sm [&_th]:text-left [&_th]:font-medium [&_th]:text-[#5E6470] [&_th]:p-1.5 [&_td]:p-1.5 [&_th]:align-top [&_td]:align-top [&_td]:wrap-anywhere [&_tr]:border-b [&_tr]:border-[rgba(30,50,90,0.12)] max-sm:[&_thead]:hidden max-sm:[&_tr]:block max-sm:[&_tr]:py-1.5 max-sm:[&_td]:block max-sm:[&_td]:px-0 max-sm:[&_td]:py-0.5";
