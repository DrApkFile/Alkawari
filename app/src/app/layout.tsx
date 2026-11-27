import type { ReactNode } from "react";

export const metadata = {
  title: "Alkawari",
  description: "Describe an automation in a sentence; review the capped rule before you sign it.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
