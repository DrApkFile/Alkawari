import { Composer } from "../../../components/Composer.tsx";
import { MyRules } from "../../../components/MyRules.tsx";
import { TelegramAlerts } from "../../../components/TelegramAlerts.tsx";
import { PageHeader } from "../../../components/ui/PageHeader.tsx";
import { MAIN } from "../../../components/ui/styles.ts";
import { hostedBotUrl } from "../../../lib/server/hostedBotUrl.ts";

export default function HomePage() {
  return (
    <main className={MAIN}>
      <PageHeader title="Alkawari">
        <em>Alkawari</em> is Hausa for &ldquo;promise&rdquo;. Write a money rule in one sentence, read exactly what it will do, then sign it.
        It runs on chain with its limits, and you can cancel it at any time.
      </PageHeader>
      <Composer />
      <MyRules />
      <TelegramAlerts botServiceUrl={hostedBotUrl()} />
    </main>
  );
}
