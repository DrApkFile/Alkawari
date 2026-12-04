"use client";

import { ArrowUpRight, ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import { CornerMasks } from "./CornerMasks.tsx";
import { DOCS_HREF, README_HREF } from "./links.ts";

export function BottomRightCorner() {
  return (
    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.8, delay: 0.4 }}
      className="absolute bottom-0 right-0 p-3 pt-5 pl-8 sm:p-4 sm:pt-6 sm:pl-10 md:p-6 md:pt-8 md:pl-14 bg-[#f0f0f0] rounded-tl-[1.5rem] sm:rounded-tl-[2rem] md:rounded-tl-[3.5rem] flex items-center gap-3 sm:gap-4 md:gap-6"
    >
      <CornerMasks />
      <a
        href={DOCS_HREF}
        tabIndex={-1}
        aria-hidden
        className="bg-[rgba(30,50,90,0.05)] w-10 h-10 md:w-14 md:h-14 rounded-full flex items-center justify-center border border-[rgba(30,50,90,0.1)]"
      >
        <ArrowUpRight className="text-[rgba(30,50,90,0.8)]" />
      </a>
      <div className="flex flex-col">
        <a href={DOCS_HREF} className="text-[16px] md:text-[20px] font-normal text-[rgba(30,50,90,0.95)]">
          Documentation
        </a>
        <a href={README_HREF} className="flex items-center gap-1 text-[rgba(30,50,90,0.6)] cursor-pointer hover:text-[rgba(30,50,90,0.8)] transition-colors">
          <span className="text-[12px] md:text-[15px] font-normal">GitHub</span>
          <ChevronRight className="w-4 h-4" aria-hidden />
        </a>
      </div>
    </motion.div>
  );
}
