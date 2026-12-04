"use client";

import { ArrowUpRight } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";

export type PillVariant = "primary" | "secondary" | "danger";

const BODY: Readonly<Record<PillVariant, string>> = {
  primary: "bg-[rgba(30,50,90,0.85)] text-white enabled:hover:bg-[rgba(30,50,90,1)]",
  secondary: "bg-white text-[rgba(30,50,90,0.9)] enabled:hover:bg-white/90",
  danger: "bg-red-800/90 text-white enabled:hover:bg-red-900",
};

const CHIP: Readonly<Record<PillVariant, string>> = {
  primary: "bg-white/20 text-white",
  secondary: "bg-[rgba(30,50,90,0.1)] text-[rgba(30,50,90,0.9)]",
  danger: "bg-white/20 text-white",
};

const PRESS = { whileHover: { scale: 1.02 }, whileTap: { scale: 0.98 } };

interface Props {
  readonly variant?: PillVariant;
  readonly disabled?: boolean;
  readonly title?: string;
  readonly onClick?: () => void;
  readonly className?: string;
  readonly children: ReactNode;
}

export function PillButton({ variant = "primary", disabled = false, title, onClick, className = "", children }: Props) {
  return (
    <motion.button
      type="button"
      disabled={disabled}
      title={title}
      onClick={onClick}
      {...(disabled ? {} : PRESS)}
      className={`inline-flex items-center rounded-full pl-1.5 pr-5 py-1.5 gap-2 text-[14px] font-normal transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${BODY[variant]} ${className}`}
    >
      <span className={`p-1 rounded-full flex items-center justify-center ${CHIP[variant]}`}>
        <ArrowUpRight className="w-4 h-4" aria-hidden />
      </span>
      <span className="text-left">{children}</span>
    </motion.button>
  );
}
