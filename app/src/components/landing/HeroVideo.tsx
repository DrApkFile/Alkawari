"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export const HERO_VIDEO_URL = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260428_193507_4286c423-2fd9-4efd-92bd-91a939453fc1.mp4";
export const HERO_POSTER = "/hero-poster.jpg";

export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced === true) video.current?.pause();
  }, [reduced]);
  return (
    <>
      <div aria-hidden className="hero-backdrop absolute inset-0 w-full h-full z-0" />
      <video
        ref={video}
        aria-hidden
        autoPlay
        muted
        loop
        playsInline
        poster={HERO_POSTER}
        className="hero-video absolute inset-0 w-full h-full object-cover object-[65%] lg:object-center z-0"
      >
        <source src={HERO_VIDEO_URL} type="video/mp4" />
      </video>
    </>
  );
}
