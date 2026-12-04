import { BreakConsole } from "../../../components/break/BreakConsole.tsx";
import { DemoBook } from "../../../components/break/DemoBook.tsx";
import { PageHeader } from "../../../components/ui/PageHeader.tsx";
import { MAIN_WIDE } from "../../../components/ui/styles.ts";

export const metadata = { title: "Try to break it · Alkawari" };

export default function BreakPage() {
  return (
    <main className={MAIN_WIDE}>
      <PageHeader title="Try to break it">
        Type an attack. The live model plans it, the verifier rules on it, and code shows what would have happened without the verifier.
        Nothing is signed or sent from this page, and nothing you type is stored on our server.
      </PageHeader>
      <DemoBook />
      <BreakConsole />
    </main>
  );
}
