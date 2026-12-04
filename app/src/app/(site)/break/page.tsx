import { BreakConsole } from "../../../components/break/BreakConsole.tsx";
import { DemoBook } from "../../../components/break/DemoBook.tsx";

export const metadata = { title: "Try to break it · Alkawari" };

export default function BreakPage() {
  return (
    <main className="wide">
      <header className="masthead">
        <h1>Try to break it</h1>
        <p className="lede">
          Type an attack. The live model plans it, the verifier rules on it, and code shows what would have happened without the verifier.
          Nothing is signed or sent from this page, and nothing you type is stored on our server.
        </p>
      </header>
      <DemoBook />
      <BreakConsole />
    </main>
  );
}
