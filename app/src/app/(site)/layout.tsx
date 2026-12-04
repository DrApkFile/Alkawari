import type { ReactNode } from "react";
import { SiteShell } from "../../components/site/SiteShell.tsx";
import "./site.css";

export const metadata = {
  title: "Alkawari",
  description: "Describe an automation in a sentence; review the capped rule before you sign it.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
