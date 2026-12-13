// Human-run, once. Uses ONECLAW_API_KEY (1ck_) to create the simulation agent: Intents on,
// base-sepolia only, allowlist = WETH + Uniswap router, an HSM wallet, no vault access.
import { appendFileSync } from "node:fs";
import { createClient, type OneclawResponse } from "@1claw/sdk";
import { CHAIN, ROUTER, WETH } from "../src/bundle.js";

const { ONECLAW_API_KEY, ONECLAW_AGENT_ID } = process.env;
if (!ONECLAW_API_KEY?.startsWith("1ck_")) throw new Error("Set ONECLAW_API_KEY (1ck_...) in .env");
if (ONECLAW_AGENT_ID) throw new Error("ONECLAW_AGENT_ID is already set: setup has run");
const human = createClient({ baseUrl: "https://api.1claw.co", apiKey: ONECLAW_API_KEY });
function must<T>(label: string, res: OneclawResponse<T>): T {
  if (res.error || !res.data) throw new Error(`${label} failed (${res.meta?.status}): ${res.error?.detail ?? res.error?.message}`);
  return res.data;
}

const { agent, api_key } = must("create agent", await human.agents.create({
  name: "bundle-sim", description: "Dry-runs testnet bundles; never signs",
  auth_method: "api_key", skip_default_policy: true, token_ttl_seconds: 300,
  intents_api_enabled: true, tx_allowed_chains: [CHAIN], tx_to_allowlist: [WETH, ROUTER], tx_max_value: "0.001", tx_daily_limit: "0.001",
}));
if (!api_key) throw new Error("no api_key returned");
appendFileSync(".env", `\nONECLAW_AGENT_ID=${agent.id}\nONECLAW_AGENT_API_KEY=${api_key}\n`); // written, never printed
const key = must("create signing key", await human.signingKeys.create(agent.id, { chain: "ethereum" }));
const a = must("read agent", await human.agents.get(agent.id));
console.log(`Agent ${agent.id}\nWallet ${key.address}\nvaults=${JSON.stringify(a.vault_ids ?? [])} chains=${a.tx_allowed_chains} allowlist=${a.tx_to_allowlist} max/tx=${a.tx_max_value}`);
