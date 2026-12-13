import { encodeFunctionData, getAddress, isAddress, parseEther, parseAbi } from "viem";
import type { OneclawResponse, BundleSimulationResponse, SimulateBundleItem } from "@1claw/sdk";

// Base Sepolia (chain 84532) contracts
export const CHAIN = "base-sepolia";
export const WETH = "0x4200000000000000000000000000000000000006";
export const USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
export const ROUTER = "0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4"; // Uniswap SwapRouter02
// Without gas_limit the simulator is sent gas 0 and every step "reverts" (intrinsic gas too low)
const GAS_LIMIT = 300_000;
const MAX_AMOUNT = "0.001"; // ETH; a dry run still should not model big trades

const abi = parseAbi([
  "function deposit() payable",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) payable returns (uint256)",
]);

export type Step = { label: string; tx: SimulateBundleItem };

/** Build wrap? → approve → swap (WETH→USDC) for `wallet`, validating inputs first. */
export function buildBundle(wallet: string, amount: string, wrap: boolean): Step[] {
  if (!isAddress(wallet)) throw new Error(`not an EVM address: ${wallet}`);
  if (!/^\d+(\.\d{1,18})?$/.test(amount)) throw new Error(`amount must be a decimal ETH value: ${amount}`);
  const wei = parseEther(amount);
  if (wei <= 0n || wei > parseEther(MAX_AMOUNT)) throw new Error(`amount must be > 0 and <= ${MAX_AMOUNT} ETH`);
  const recipient = getAddress(wallet);
  const step = (label: string, to: string, data: `0x${string}`, value = "0"): Step => ({ label, tx: { chain: CHAIN, to, value, data, gas_limit: GAS_LIMIT } });
  return [
    ...(wrap ? [step(`wrap ${amount} ETH -> WETH`, WETH, encodeFunctionData({ abi, functionName: "deposit" }), amount)] : []),
    step(`approve router for ${amount} WETH`, WETH, encodeFunctionData({ abi, functionName: "approve", args: [ROUTER, wei] })),
    step(`swap ${amount} WETH -> USDC`, ROUTER, encodeFunctionData({
      abi, functionName: "exactInputSingle",
      args: [{ tokenIn: WETH, tokenOut: USDC, fee: 3000, recipient, amountIn: wei, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }],
    })),
  ];
}

/** One line per step (status, gas, revert reason) and an exit code: 0 all ok, 1 a step failed, 2 quota (402, never retry). */
export function report(steps: Step[], res: OneclawResponse<BundleSimulationResponse>): { lines: string[]; code: number } {
  const status = res.meta?.status ?? 0;
  if (res.error || !res.data) {
    const why = res.error?.detail || res.error?.message || "unknown error";
    if (status === 402) return { lines: [`QUOTA/PAYMENT required (402), stopping: ${why}`], code: 2 };
    return { lines: [`${status === 403 ? "BLOCKED by 1Claw (403)" : `ERROR (${status})`}: ${why}`], code: 1 };
  }
  let code = 0;
  const lines = steps.map((s, i) => {
    const sim = res.data!.simulations[i];
    if (!sim) { code = 1; return `${i + 1}. ${s.label}\n   not simulated`; }
    if (sim.status !== "success") code = 1;
    const why = sim.revert_reason || sim.error_human_readable || sim.error || sim.error_code;
    const mark = sim.status === "success" ? "ok      " : sim.status.toUpperCase().padEnd(8);
    return `${i + 1}. ${s.label}\n   ${mark} gas ${sim.gas_used.toLocaleString("en-US")}${why ? `  reason: ${why}` : ""}`;
  });
  lines.push(code ? "Bundle would FAIL: fix it before signing anything." : "Bundle would succeed. Nothing was signed or sent.");
  return { lines, code };
}
