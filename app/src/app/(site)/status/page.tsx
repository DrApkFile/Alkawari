import { Suspense } from "react";
import { StatusView } from "../../../components/status/StatusView.tsx";
import { statusReport } from "../../../lib/server/status/live.ts";

export const dynamic = "force-dynamic";

async function Checks() {
  return <StatusView report={await statusReport()} />;
}

export default function StatusPage() {
  return (
    <main>
      <header className="masthead">
        <h1>Status</h1>
        <p className="lede">Live, read-only checks of everything a rule depends on. Red or amber always says why. The same data is at <code>/api/status</code>.</p>
      </header>
      <section className="panel" aria-label="Checks">
        <Suspense fallback={<p role="status">Reading Groq and the three chains now (up to about 20 s)…</p>}>
          <Checks />
        </Suspense>
      </section>
    </main>
  );
}
