import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatEther, getAddress } from "viem";
import { publicClient } from "../../app/src/lib/clients.ts";
import { goalsDeployment } from "../../app/src/lib/goals/deployments.ts";
import { readFeeCredit } from "../../app/src/lib/ruleHealthLive.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DEPLOYER = getAddress("0x2B40C3271B664f096D888569577dA82bFF6Cf234");
const PAYER = getAddress("0x34B3A8f0F307DcE5985378864Ad8c266B2cC44A8");
const floors = [{ chainId: 5318007, minimumWei: 200_000_000_000_000_000n }, { chainId: 84532, minimumWei: 2_000_000_000_000_000n }, { chainId: 1301, minimumWei: 2_000_000_000_000_000n }];
const wallets = [];
const serviceCredit = [];
const alerts: string[] = [];
for (const floor of floors) {
  const client = publicClient(floor.chainId);
  const [deployer, payer] = await Promise.allSettled([client.getBalance({ address: DEPLOYER }), client.getBalance({ address: PAYER })]);
  const deployerWei = deployer.status === "fulfilled" ? deployer.value : null;
  const payerWei = payer.status === "fulfilled" ? payer.value : null;
  if (deployerWei === null) alerts.push(`Chain ${floor.chainId}: deployer balance unavailable; stop spending until it is read.`);
  else if (deployerWei < floor.minimumWei) alerts.push(`Chain ${floor.chainId}: deployer below reserve; stop spending.`);
  if (payerWei === null) alerts.push(`Chain ${floor.chainId}: payer balance unavailable; leave it untouched.`);
  else if (payerWei < floor.minimumWei) alerts.push(`Chain ${floor.chainId}: payer below reserve; leave it untouched.`);
  wallets.push({ ...floor, deployerWei, payerWei });
  process.stdout.write(`${floor.chainId}: deployer ${deployerWei === null ? "unavailable" : formatEther(deployerWei)}; payer ${payerWei === null ? "unavailable" : formatEther(payerWei)}; deployer reserve ${formatEther(floor.minimumWei)}\n`);
}
for (const chainId of [84532, 1301]) {
  const deployment = goalsDeployment(chainId);
  if (deployment === null) continue;
  serviceCredit.push(await readFeeCredit(chainId, deployment.executor));
  if (chainId === 84532) serviceCredit.push(await readFeeCredit(5318007, deployment.engine));
}
for (const credit of serviceCredit) {
  if (credit.balance === null || credit.reserves === null || credit.debt === null) alerts.push(`Chain ${credit.chainId}: incomplete service-credit read; do not assume execution funding.`);
  else if (credit.debt > 0n || credit.balance + credit.reserves === 0n) alerts.push(`Chain ${credit.chainId}: service debt or exhausted credit; execution needs funding review.`);
}
const report = { classification: "real public RPC balance and goals service-credit snapshot; no signing or automatic top-ups", checkedAt: new Date().toISOString(), wallets: { deployer: DEPLOYER, payer: PAYER }, chains: wallets, serviceCredit, alerts, ongoingMonitoring: false };
mkdirSync(resolve(ROOT, "evidence/goals"), { recursive: true });
const path = resolve(ROOT, `evidence/goals/balances-${report.checkedAt.replaceAll(":", "-")}.json`);
writeFileSync(path, JSON.stringify(report, (_key, value: unknown) => typeof value === "bigint" ? value.toString() : value, 2) + "\n");
for (const alert of alerts) process.stderr.write(`ALERT: ${alert}\n`);
process.stdout.write(`Snapshot saved to ${path}\n`);
process.exitCode = alerts.length === 0 ? 0 : 1;
