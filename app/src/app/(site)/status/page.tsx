import { Suspense } from "react";
import { StatusView } from "../../../components/status/StatusView.tsx";
import { PageHeader } from "../../../components/ui/PageHeader.tsx";
import { Panel } from "../../../components/ui/Panel.tsx";
import { CODE, MAIN } from "../../../components/ui/styles.ts";
import { statusReport } from "../../../lib/server/status/live.ts";

export const dynamic = "force-dynamic";

async function Checks() {
  return <StatusView report={await statusReport()} />;
}

export default function StatusPage() {
  return (
    <main className={MAIN}>
      <PageHeader title="Status">
        Live, read-only checks of everything a rule depends on. Red or amber always says why. The same data is at <code className={CODE}>/api/status</code>.
      </PageHeader>
      <Panel label="Checks">
        <Suspense fallback={<p role="status">Reading Groq and the three chains now (up to about 20 s)…</p>}>
          <Checks />
        </Suspense>
      </Panel>
    </main>
  );
}
