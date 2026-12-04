import type { ReactNode } from "react";
import "./landing.css";

export const metadata = {
  title: "Alkawari: promises the chain keeps",
  description: "Type a money rule in your own words, sign a summary written by code, and Reactive Network keeps it running while you're offline.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function LandingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
