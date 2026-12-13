# bundle-sim

**Dry-run a multi-step DeFi bundle before an agent signs anything.** `bundle-sim` builds a Base Sepolia bundle locally (wrap ETH → approve the Uniswap router → swap WETH for USDC), sends it to the [1Claw](https://1claw.co) Intents API's **bundle simulation**, and prints the status, gas and revert reason of every step.
Each step runs on top of the state the previous one left, so a forgotten `approve` or `wrap` shows up as a revert *before* it costs gas. No signature is made and nothing is broadcast.

Built for the [1Claw Creator Contest](https://contest.1claw.co).

## How 1Claw is used

| 1Claw feature | What it does here | Where |
|---|---|---|
| **Bundle simulation** (`POST /v1/agents/:id/transactions/simulate-bundle`) | Simulates the steps in order on Tenderly; returns gas, status and revert reason per step | `src/cli.ts` → `agents.simulateBundle` |
| **HSM signing key** | The agent's wallet lives in 1Claw's HSM; simulations run *from* that address, the private key is never exposed | `scripts/setup.ts` → `signingKeys.create`, `src/cli.ts` → `signingKeys.list` |
| **Agent key (`ocv_`) with a 5-minute token** | The CLI authenticates as an agent with no human powers and no vault access (`skip_default_policy`) | `scripts/setup.ts` → `agents.create` |
| **Transaction guardrails** | `tx_allowed_chains: [base-sepolia]`, `tx_to_allowlist: [WETH, router]`, `tx_max_value`. They are enforced on simulations too: a call to (or an ERC-20 approve for) an unlisted address gets `403` before the simulator runs | `scripts/setup.ts` |
| **RFC 7807 errors** | `403` is shown as blocked; `402` (quota) stops with exit 2 and is never retried | `src/bundle.ts` → `report` |

## Demo

![bundle-sim: approve then swap reverts because the wallet holds no WETH; with --wrap all three steps pass](docs/demo.gif)

Recorded from a real run (`vhs docs/demo.tape`). Video: [`docs/demo.mp4`](docs/demo.mp4).

```
$ npm run sim
1. approve router for 0.00001 WETH
   ok       gas 46,019
2. swap 0.00001 WETH -> USDC
   REVERTED gas 111,872  reason: execution reverted
Bundle would FAIL: fix it before signing anything.

$ npm run sim -- --wrap
1. wrap 0.00001 ETH -> WETH
   ok       gas 44,866
2. approve router for 0.00001 WETH
   ok       gas 46,019
3. swap 0.00001 WETH -> USDC
   ok       gas 121,332
Bundle would succeed. Nothing was signed or sent.
```

Exit code: `0` all steps pass, `1` a step reverts or is blocked, `2` quota (402). Use it as a pre-flight check in CI or in an agent loop.

## Setup

Node 22+ and a 1Claw account with the Intents API.

```bash
npm install
cp .env.example .env          # put your human key in it as ONECLAW_API_KEY=1ck_...
npm run setup                 # once: creates the agent + HSM wallet, appends its id and key to .env
npm run sim                   # approve -> swap
npm run sim -- --wrap 0.0001  # wrap -> approve -> swap, amount in ETH (max 0.001)
npm test                      # unit tests, HTTP mocked
```

Contracts (Base Sepolia): WETH `0x4200…0006`, USDC `0x036C…CF7e`, Uniswap SwapRouter02 `0x94cC…2bc4`, pool fee 0.3%. Calldata is built locally with [viem](https://viem.sh); addresses and amounts are validated before any call.

Note: each step needs a `gas_limit` (set to 300,000 here). Without it the simulator gets gas 0 and every step comes back `reverted`.

## License

MIT
