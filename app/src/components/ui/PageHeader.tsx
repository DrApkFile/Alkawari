"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { H1, LEDE } from "./styles.ts";

export function PageHeader({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <header className="pt-4 pb-2 md:pt-8">
      <motion.h1 initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.1 }} className={H1}>
        {title}
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.25 }} className={LEDE}>
        {children}
      </motion.p>
    </header>
  );
}
