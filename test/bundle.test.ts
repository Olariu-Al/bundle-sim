import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeFunctionData, parseAbi } from "viem";
import { buildBundle, report, ROUTER, WETH } from "../src/bundle.js";

const wallet = "0x1111111111111111111111111111111111111111";
const sim = (status: "success" | "reverted", extra = {}) => ({ simulation_id: "s", status, gas_used: 46000, balance_changes: [], simulated_at: "t", ...extra });

test("approve -> swap targets WETH then the router with decodable calldata", () => {
  const steps = buildBundle(wallet, "0.00001", false);
  assert.deepEqual(steps.map((s) => s.tx.to), [WETH, ROUTER]);
  const d = decodeFunctionData({ abi: parseAbi(["function approve(address,uint256)"]), data: steps[0].tx.data as `0x${string}` });
  assert.deepEqual(d.args, [ROUTER, 10_000_000_000_000n]);
  assert.ok(steps.every((s) => s.tx.chain === "base-sepolia" && s.tx.value === "0" && s.tx.gas_limit! > 21000));
});

test("--wrap adds a payable deposit first", () => {
  const steps = buildBundle(wallet, "0.00001", true);
  assert.equal(steps.length, 3);
  assert.equal(steps[0].tx.value, "0.00001");
  assert.equal(steps[0].tx.data, "0xd0e30db0"); // deposit()
});

test("rejects bad addresses and amounts", () => {
  assert.throws(() => buildBundle("0xnope", "0.00001", false), /EVM address/);
  assert.throws(() => buildBundle(wallet, "1e-5", false), /decimal/);
  assert.throws(() => buildBundle(wallet, "0", false), /> 0/);
  assert.throws(() => buildBundle(wallet, "5", false), /<= 0.001/);
});

test("report shows gas per step and the revert reason, exit 1", () => {
  const steps = buildBundle(wallet, "0.00001", false);
  const r = report(steps, { data: { simulations: [sim("success"), sim("reverted", { revert_reason: "STF" })] }, error: null, meta: { status: 200 } });
  assert.equal(r.code, 1);
  assert.match(r.lines[0], /ok .*gas 46,000/);
  assert.match(r.lines[1], /REVERTED.*reason: STF/);
  assert.match(r.lines[2], /FAIL/);
});

test("all success -> exit 0", () => {
  const steps = buildBundle(wallet, "0.00001", false);
  assert.equal(report(steps, { data: { simulations: [sim("success"), sim("success")] }, error: null, meta: { status: 200 } }).code, 0);
});

test("402 -> code 2 (stop, never retry); 403 -> blocked", () => {
  const err = (status: number) => ({ data: null, error: { type: "about:blank", message: "x", detail: "d" }, meta: { status } });
  assert.equal(report([], err(402)).code, 2);
  assert.match(report([], err(403)).lines[0], /BLOCKED/);
});
