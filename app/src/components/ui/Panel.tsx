"use client";

import { motion } from "motion/react";
import type { AriaRole, ReactNode } from "react";
import { PANEL, TONES, type Tone } from "./styles.ts";

interface Props {
  readonly tone?: Tone;
  readonly labelledBy?: string;
  readonly label?: string;
  readonly role?: AriaRole;
  readonly testId?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

export function Panel({ tone = "plain", labelledBy, label, role, testId, className = "", children }: Props) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      aria-labelledby={labelledBy}
      aria-label={label}
      role={role}
      data-testid={testId}
      className={`${PANEL} ${TONES[tone]} ${className}`}
    >
      {children}
    </motion.section>
  );
}
