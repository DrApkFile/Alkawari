import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata = {
  title: "Alkawari",
  description: "Describe an automation in a sentence; review the capped rule before you sign it.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <nav className="topnav" aria-label="Main">
          <a href="/">Home</a>
          <Link href="/app">Write a rule</Link>
          <Link href="/proof">For judges: proof</Link>
          <Link href="/break">Try to break it</Link>
          <Link href="/status">Status</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
