import { BaseError, ContractFunctionRevertedError, encodeAbiParameters, encodePacked, maxUint256, parseEther, type Address, type Hex, type WalletClient } from "viem";
import { erc20Abi, factoryAbi, launchAbi, permit2Abi, testRouterAbi, universalRouterAbi } from "./abi";
import { CHAIN, FACTORY, PERMIT2, ROUTER, ROUTER_KIND } from "./config";
import { publicClient } from "./wallet";

export type PoolKey = { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address };

/** Turn viem errors into one readable sentence, naming the contract's custom error when there is one. */
export function errorMessage(e: unknown): string {
  if (e instanceof BaseError) {
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    const name = revert?.data?.errorName;
    const known: Record<string, string> = {
      SaleNotOpen: "The sale window isn't open.", SaleNotOver: "The sale hasn't ended yet.",
      ClaimsNotOpen: "Claims open when the fee ramp ends.", NothingToClaim: "Nothing to claim for this wallet.",
      WrongState: "Not possible in this launch's current state.", ZeroAmount: "Enter an amount above zero.",
      InvalidParams: `Invalid launch settings: ${revert?.data?.args?.[0] ?? ""}`,
    };
    if (name && known[name]) return known[name];
    if (/User rejected|denied/i.test(e.message)) return "You rejected the request in your wallet.";
    return e.shortMessage;
  }
  return (e as Error)?.message ?? "Something went wrong.";
}

async function send(client: WalletClient, req: Parameters<typeof publicClient.simulateContract>[0]) {
  const { request } = await publicClient.simulateContract({ ...req, account: client.account! } as never);
  const hash = await client.writeContract({ ...(request as object), chain: CHAIN } as never);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    // the simulation passed but the mined tx failed (state or time moved on): replay it at its block for the reason
    await publicClient.simulateContract({ ...req, account: client.account!, blockNumber: receipt.blockNumber } as never);
    throw new Error("Transaction reverted.");
  }
  return { hash, receipt };
}

export const commit = (c: WalletClient, launch: Address, amountHype: string) =>
  send(c, { address: launch, abi: launchAbi, functionName: "commit", value: parseEther(amountHype) } as never);
export const finalize = (c: WalletClient, launch: Address) => send(c, { address: launch, abi: launchAbi, functionName: "finalize" } as never);
export const claim = (c: WalletClient, launch: Address) => send(c, { address: launch, abi: launchAbi, functionName: "claim" } as never);

export async function createLaunch(c: WalletClient, params: Record<string, unknown>, tax: { to: Address; bps: number; isTeam: boolean }[], metadataURI: string) {
  if (!FACTORY) throw new Error("No factory configured for this network yet.");
  const { request, result } = await publicClient.simulateContract({
    address: FACTORY as Address, abi: factoryAbi, functionName: "createLaunch", args: [params as never, tax, metadataURI], account: c.account!,
  });
  const hash = await c.writeContract({ ...request, chain: CHAIN } as never);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("Transaction reverted.");
  return { hash, launch: result as Address };
}

// ---------------------------------------------------------------- trading

/** Universal Router V4_SWAP with SWAP_EXACT_IN_SINGLE → SETTLE_ALL → TAKE_ALL.
 *  `withHopPrice` adds v4-periphery's newer minHopPriceX36 field; which one the deployed router expects
 *  was checked on an Elysium mainnet fork: Universal Router 2.2.0 there takes the layout without it (the default). */
function urSwap(key: PoolKey, zeroForOne: boolean, amountIn: bigint, minOut: bigint, withHopPrice: boolean): { commands: Hex; inputs: Hex[] } {
  const keyT = { type: "tuple", components: [
    { name: "currency0", type: "address" }, { name: "currency1", type: "address" }, { name: "fee", type: "uint24" },
    { name: "tickSpacing", type: "int24" }, { name: "hooks", type: "address" }] } as const;
  const swapParams = withHopPrice
    ? encodeAbiParameters([{ type: "tuple", components: [keyT, { type: "bool" }, { type: "uint128" }, { type: "uint128" }, { type: "uint256" }, { type: "bytes" }] }],
        [[key, zeroForOne, amountIn, minOut, 0n, "0x"]] as never)
    : encodeAbiParameters([{ type: "tuple", components: [keyT, { type: "bool" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }] }],
        [[key, zeroForOne, amountIn, minOut, "0x"]] as never);
  const [inC, outC] = zeroForOne ? [key.currency0, key.currency1] : [key.currency1, key.currency0];
  const actions = encodePacked(["uint8", "uint8", "uint8"], [0x06, 0x0c, 0x0f]);
  const params = [
    swapParams,
    encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [inC, amountIn]),
    encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [outC, minOut]),
  ];
  return { commands: "0x10", inputs: [encodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], [actions, params])] };
}

export const UR_HOP_PRICE = import.meta.env.VITE_UR_HOP_PRICE === "true";

export async function buy(c: WalletClient, key: PoolKey, hypeIn: string, minOut = 0n) {
  if (!ROUTER) throw new Error("Trading isn't configured on this network yet.");
  const value = parseEther(hypeIn);
  if (ROUTER_KIND === "test") return send(c, { address: ROUTER as Address, abi: testRouterAbi, functionName: "buy", args: [key], value } as never);
  const { commands, inputs } = urSwap(key, true, value, minOut, UR_HOP_PRICE);
  return send(c, { address: ROUTER as Address, abi: universalRouterAbi, functionName: "execute", args: [commands, inputs, BigInt(Math.floor(Date.now() / 1000) + 600)], value } as never);
}

export async function sell(c: WalletClient, key: PoolKey, tokensIn: bigint, minOut = 0n) {
  if (!ROUTER) throw new Error("Trading isn't configured on this network yet.");
  const owner = c.account!.address;
  if (ROUTER_KIND === "test") {
    const allowance = await publicClient.readContract({ address: key.currency1, abi: erc20Abi, functionName: "allowance", args: [owner, ROUTER as Address] });
    if (allowance < tokensIn) await send(c, { address: key.currency1, abi: erc20Abi, functionName: "approve", args: [ROUTER, maxUint256] } as never);
    return send(c, { address: ROUTER as Address, abi: testRouterAbi, functionName: "sell", args: [key, tokensIn] } as never);
  }
  // Universal Router pulls tokens through Permit2: token → Permit2 approval, then Permit2 → router allowance
  const a = await publicClient.readContract({ address: key.currency1, abi: erc20Abi, functionName: "allowance", args: [owner, PERMIT2] });
  if (a < tokensIn) await send(c, { address: key.currency1, abi: erc20Abi, functionName: "approve", args: [PERMIT2, maxUint256] } as never);
  const [amt, exp] = await publicClient.readContract({ address: PERMIT2, abi: permit2Abi, functionName: "allowance", args: [owner, key.currency1, ROUTER as Address] });
  if (amt < tokensIn || exp < Date.now() / 1000 + 60) {
    await send(c, { address: PERMIT2, abi: permit2Abi, functionName: "approve", args: [key.currency1, ROUTER, (1n << 160n) - 1n, Math.floor(Date.now() / 1000) + 30 * 86400] } as never);
  }
  const { commands, inputs } = urSwap(key, false, tokensIn, minOut, UR_HOP_PRICE);
  return send(c, { address: ROUTER as Address, abi: universalRouterAbi, functionName: "execute", args: [commands, inputs, BigInt(Math.floor(Date.now() / 1000) + 600)] } as never);
}
