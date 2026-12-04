import { Workspace } from "../../../components/workspace/Workspace.tsx";
import { hostedBotUrl } from "../../../lib/server/hostedBotUrl.ts";

export default function HomePage() {
  return <Workspace botServiceUrl={hostedBotUrl()} />;
}
