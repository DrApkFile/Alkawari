import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeAbiParameters, decodeFunctionData, getAddress, isAddressEqual, parseAbi, parseEventLogs, type Address, type Hex } from "viem";
import { z } from "zod";
import { GOALS_ABI } from "@alkawari/core/goals";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { publicClient } from "../../app/src/lib/clients.ts";
import { LASNA_CHAIN_ID } from "../../app/src/lib/chains.ts";
import { goalsManifestSchema } from "../../app/src/lib/goals/deployments.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const hash = z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex);
const args = z.tuple([hash, hash, hash, hash, hash]).parse(process.argv.slice(2));
const DEPLOYER = getAddress("0x2B40C3271B664f096D888569577dA82bFF6Cf234");
const GUARDS = parseAbi(["function _SERVICE_PROVIDER() view returns (address)", "function _CALLBACK_SENDER() view returns (address)", "function owner() view returns (address)", "function isExecutor(uint256,address) view returns (bool)"]);
const CONFIGURE_ABI = parseAbi(["function addExecutor(uint256 chainId_,address executor_)", "event ExecutorAdded(uint256 indexed chainId,address indexed executor)"]);
const artifactSchema = z.strictObject({ bytecode: z.strictObject({ object: z.string().regex(/^0x[0-9a-fA-F]+$/) }) });

async function deployment(chainId: number, transactionHash: Hex, contract: "AlkawariEngine" | "AlkawariGoals") {
  const client = publicClient(chainId);
  const receipt = await client.getTransactionReceipt({ hash: transactionHash });
  const transaction = await client.getTransaction({ hash: transactionHash });
  const rawArtifact: unknown = JSON.parse(readFileSync(resolve(ROOT, `contracts/out/${contract}.sol/${contract}.json`), "utf8"));
  const rawBytecode: unknown = typeof rawArtifact === "object" && rawArtifact !== null ? Reflect.get(rawArtifact, "bytecode") : null;
  const object: unknown = typeof rawBytecode === "object" && rawBytecode !== null ? Reflect.get(rawBytecode, "object") : null;
  const artifact = artifactSchema.parse({ bytecode: { object } });
  const deployedAddress = receipt.contractAddress;
  if (receipt.status !== "success" || deployedAddress === null || deployedAddress === undefined || transaction.to !== null || !isAddressEqual(transaction.from, DEPLOYER) || !transaction.input.startsWith(artifact.bytecode.object)) throw new Error(`Deployment receipt or compiled creation bytecode mismatch on ${chainId}`);
  if (contract === "AlkawariEngine") {
    const constructor: Hex = `0x${transaction.input.slice(artifact.bytecode.object.length)}`;
    if (decodeAbiParameters([{ type: "uint8" }], constructor)[0] !== 0) throw new Error("The goals engine is not configured for testnet");
  }
  const code = await client.getCode({ address: deployedAddress });
  if (code === undefined || code === "0x") throw new Error(`No deployed contract on ${chainId}`);
  return { address: deployedAddress, deployBlock: receipt.blockNumber.toString(), transactionHash };
}

const engine = await deployment(LASNA_CHAIN_ID, args[0], "AlkawariEngine");
const engineClient = publicClient(LASNA_CHAIN_ID);
const engineOwner = await engineClient.readContract({ address: engine.address, abi: GUARDS, functionName: "owner" });
if (!isAddressEqual(engineOwner, DEPLOYER)) throw new Error("The new engine is not owned by the expected deployer");
const chains: { chainId: 84532 | 1301; executor: Address; deployBlock: string; transactionHash: Hex }[] = [];
for (const [index, chainId] of [84532, 1301].entries()) {
  const tx = args[index + 1];
  if (tx === undefined) throw new Error("Missing executor deployment hash");
  const deployed = await deployment(chainId, tx, "AlkawariGoals");
  const network = TESTNET_REGISTRY.chains.find((entry) => entry.chainId === chainId);
  const token = network?.tokens.find((entry) => entry.symbol === "USDC");
  if (network === undefined || token === undefined) throw new Error("Unsupported executor chain");
  const client = publicClient(chainId);
  const [actualToken, proxy, sender, registered] = await Promise.all([
    client.readContract({ address: deployed.address, abi: GOALS_ABI, functionName: "actionToken" }),
    client.readContract({ address: deployed.address, abi: GUARDS, functionName: "_SERVICE_PROVIDER" }),
    client.readContract({ address: deployed.address, abi: GUARDS, functionName: "_CALLBACK_SENDER" }),
    engineClient.readContract({ address: engine.address, abi: GUARDS, functionName: "isExecutor", args: [BigInt(chainId), deployed.address] }),
  ]);
  if (!isAddressEqual(actualToken, token.address) || !isAddressEqual(proxy, network.callbackProxy) || !isAddressEqual(sender, engine.address) || !registered) throw new Error(`Executor pins or engine registration failed on ${chainId}`);
  chains.push({ chainId: z.union([z.literal(84532), z.literal(1301)]).parse(chainId), executor: deployed.address, deployBlock: deployed.deployBlock, transactionHash: tx });
}
for (const [index, transactionHash] of args.slice(3).entries()) {
  const receipt = await engineClient.getTransactionReceipt({ hash: transactionHash });
  const transaction = await engineClient.getTransaction({ hash: transactionHash });
  if (receipt.status !== "success" || transaction.to === null || !isAddressEqual(transaction.to, engine.address) || !isAddressEqual(transaction.from, DEPLOYER)) throw new Error("Engine configuration receipt mismatch");
  const expected = chains[index];
  const call = decodeFunctionData({ abi: CONFIGURE_ABI, data: transaction.input });
  if (expected === undefined || call.args[0] !== BigInt(expected.chainId) || !isAddressEqual(call.args[1], expected.executor)) throw new Error("Engine authorization calldata mismatch");
  const matched = parseEventLogs({ abi: CONFIGURE_ABI, eventName: "ExecutorAdded", logs: receipt.logs, strict: true }).some((log) => isAddressEqual(log.address, engine.address) && log.args.chainId === BigInt(expected.chainId) && isAddressEqual(log.args.executor, expected.executor));
  if (!matched) throw new Error("Engine authorization event missing");
}
const manifest = goalsManifestSchema.parse({ environment: "testnet", engine, chains });
const stamp = new Date().toISOString().replaceAll(":", "-");
mkdirSync(resolve(ROOT, "evidence/goals"), { recursive: true });
writeFileSync(resolve(ROOT, `evidence/goals/deployment-${stamp}.json`), JSON.stringify({ classification: "real testnet receipts and pinned getter checks", checkedAt: new Date().toISOString(), manifest, engineConfigurationTransactions: args.slice(3) }, null, 2) + "\n");
writeFileSync(resolve(ROOT, "contracts/goals-addresses.json"), JSON.stringify(manifest, null, 2) + "\n");
process.stdout.write("Verified goals deployment manifest written. Rebuild and validate the app before publication.\n");
