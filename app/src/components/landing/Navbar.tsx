"use client";

import { ArrowUpRight } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { APP_HREF, HOME_HREF } from "./links.ts";
import { MobileMenu } from "./MobileMenu.tsx";
import { NavMenu } from "./NavMenu.tsx";

const LOGO = (
  <picture className="block">
    <source media="(min-width: 48rem)" srcSet="/logo.svg" />
    <img src="/logo-mark.svg" alt="Alkawari" className="block h-8 md:h-9 w-auto" />
  </picture>
);

export function Navbar({ right = null }: { readonly right?: ReactNode }) {
  const site = right !== null;
  return (
    <nav aria-label="Main" className={`flex items-center justify-between py-6 w-full relative z-10 ${site ? "px-4 sm:px-6 md:px-10 gap-2" : "px-6 md:px-10"}`}>
      <div className="flex-1 hidden md:block">{site && <a href={HOME_HREF} className="shrink-0">{LOGO}</a>}</div>
      <NavMenu />
      <div className="md:hidden flex items-center gap-2">
        {site ? <a href={HOME_HREF} className="shrink-0">{LOGO}</a> : <span className="shrink-0">{LOGO}</span>}
        <MobileMenu appLink={site} />
      </div>
      <div className="flex-1 flex justify-end">{right ?? <MakeAPromise />}</div>
    </nav>
  );
}

export function MakeAPromise({ className = "flex" }: { readonly className?: string }) {
  return (
    <motion.a
      href={APP_HREF}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className={`${className} items-center bg-[rgba(30,50,90,0.8)] text-white rounded-full pl-2 pr-4 md:pr-6 py-1.5 md:py-2 gap-2 md:gap-3 hover:bg-[rgba(30,50,90,1)] transition-colors group`}
    >
      <div className="bg-white/20 p-1 md:p-1.5 rounded-full flex items-center justify-center">
        <ArrowUpRight className="w-4 h-4 md:w-5 md:h-5 text-white" aria-hidden />
      </div>
      <span className="text-xs md:text-sm font-normal">Make a promise</span>
    </motion.a>
  );
}
