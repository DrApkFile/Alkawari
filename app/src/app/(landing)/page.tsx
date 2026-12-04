import { Hero } from "../../components/landing/Hero.tsx";
import { OldLinkRedirect } from "../../components/landing/OldLinkRedirect.tsx";
import { SAME_CHAIN_MEDIAN } from "../../lib/latency.ts";

export const dynamic = "force-static";

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-[#f0f0f0]">
      <OldLinkRedirect />
      <Hero latency={SAME_CHAIN_MEDIAN} />
    </main>
  );
}
