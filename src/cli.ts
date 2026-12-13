// Usage: npm run sim -- [--wrap] [amountEth]. Agent key only; simulation never signs or broadcasts.
import { createClient } from "@1claw/sdk";
import { buildBundle, report } from "./bundle.js";

const { ONECLAW_AGENT_API_KEY, ONECLAW_AGENT_ID } = process.env;
if (!ONECLAW_AGENT_API_KEY?.startsWith("ocv_") || !ONECLAW_AGENT_ID) throw new Error("Set ONECLAW_AGENT_API_KEY (ocv_...) and ONECLAW_AGENT_ID in .env");
const args = process.argv.slice(2);
const wrap = args.includes("--wrap");
const amount = args.find((a) => !a.startsWith("--")) ?? "0.00001";

const agent = createClient({ baseUrl: "https://api.1claw.co", apiKey: ONECLAW_AGENT_API_KEY, agentId: ONECLAW_AGENT_ID });
const keys = await agent.signingKeys.list(ONECLAW_AGENT_ID);
const wallet = keys.data?.keys.find((k) => k.chain === "ethereum" && k.is_active)?.address;
if (!wallet) throw new Error(`no active EVM signing key for this agent (${keys.meta?.status}): ${keys.error?.detail ?? ""}`);

const steps = buildBundle(wallet, amount, wrap);
console.log(`Simulating ${steps.length} steps on base-sepolia from HSM wallet ${wallet}`);
const { lines, code } = report(steps, await agent.agents.simulateBundle(ONECLAW_AGENT_ID, { transactions: steps.map((s) => s.tx) }));
console.log(lines.join("\n"));
process.exit(code);
