import { Composer } from "../../../components/Composer.tsx";
import { MyRules } from "../../../components/MyRules.tsx";
import { TelegramAlerts } from "../../../components/TelegramAlerts.tsx";
import { hostedBotUrl } from "../../../lib/server/hostedBotUrl.ts";

export default function HomePage() {
  return (
    <main>
      <header className="masthead">
        <h1>Alkawari</h1>
        <p className="lede">
          <em>Alkawari</em> is Hausa for &ldquo;promise&rdquo;. Write a money rule in one sentence, read exactly what it will do, then sign it.
          It runs on chain with its limits, and you can cancel it at any time.
        </p>
      </header>
      <Composer />
      <MyRules />
      <TelegramAlerts botServiceUrl={hostedBotUrl()} />
    </main>
  );
}
