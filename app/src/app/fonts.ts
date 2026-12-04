import { Fraunces, Instrument_Sans, Martian_Mono } from "next/font/google";

const fraunces = Fraunces({ subsets: ["latin"], weight: "variable", style: ["normal", "italic"], axes: ["SOFT", "WONK", "opsz"], display: "swap", variable: "--font-fraunces" });
const instrumentSans = Instrument_Sans({ subsets: ["latin"], weight: "variable", display: "swap", variable: "--font-instrument" });
const martianMono = Martian_Mono({ subsets: ["latin"], weight: "400", display: "swap", variable: "--font-martian" });

export const FONT_VARIABLES = `${fraunces.variable} ${instrumentSans.variable} ${martianMono.variable}`;
