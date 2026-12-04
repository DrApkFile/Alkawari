"use client";

import { motion, MotionConfig } from "motion/react";
import type { LatencyFigure } from "../../lib/latency.ts";
import { BottomLeftCard } from "./BottomLeftCard.tsx";
import { BottomRightCorner } from "./BottomRightCorner.tsx";
import { HeroBadge } from "./HeroBadge.tsx";
import { HeroVideo } from "./HeroVideo.tsx";
import { Navbar } from "./Navbar.tsx";

export function Hero({ latency }: { readonly latency: LatencyFigure | null }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full h-screen flex items-center justify-center p-3 md:p-5 bg-[#f0f0f0]">
        <section className="relative w-full max-w-[1536px] h-full rounded-[1.5rem] md:rounded-[3rem] overflow-hidden shadow-none flex flex-col items-center bg-white/10 group">
          <HeroVideo />
          <div className="relative z-10 w-full h-full flex flex-col items-center">
            <Navbar />
            <div className="w-full flex flex-col items-center pt-8 px-6 text-center max-w-4xl">
              <HeroBadge />
              <motion.h1
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.8, delay: 0.2 }}
                className="text-4xl sm:text-5xl md:text-6xl lg:text-[80px] font-normal text-[#5E6470] mb-2 tracking-tight leading-[1.05]"
              >
                Promises the Chain Keeps
              </motion.h1>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.4 }}
                className="text-sm sm:text-base md:text-lg text-[#5E6470] opacity-80 leading-relaxed max-w-xl font-normal"
              >
                Type a money rule in your own words, sign a summary written by code, and Reactive Network keeps it running while you&rsquo;re offline.
              </motion.p>
            </div>
            <BottomLeftCard latency={latency} />
            <BottomRightCorner />
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
