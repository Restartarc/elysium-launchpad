import { parseAbi } from "viem";

export const factoryAbi = parseAbi([
  "event LaunchCreated(address indexed launch, address indexed token, address indexed dev, uint64 saleStart, uint64 saleEnd, uint16 devBps, uint16 teamTaxBps, uint24 floorFee)",
  "event LaunchMetadata(address indexed launch, string uri)",
  "struct LaunchParams { string name; string symbol; uint256 totalSupply; uint16 saleBps; uint16 lpBps; uint16 devBps; uint64 saleStart; uint32 saleDuration; uint128 minRaise; uint128 maxRaise; uint16 lpShareBps; address treasury; uint32 rampDuration; uint24 startFee; uint24 floorFee; int24 tickSpacing; uint32 devCliff; uint32 devVesting; }",
  "struct TaxRecipient { address to; uint16 bps; bool isTeam; }",
  "function createLaunch(LaunchParams p, TaxRecipient[] tax, string metadataURI) returns (address)",
  "error InvalidParams(string reason)",
]);

export const launchAbi = parseAbi([
  "struct Config { address dev; address treasury; uint64 saleStart; uint64 saleEnd; uint128 minRaise; uint128 maxRaise; uint256 saleSupply; uint256 lpReserve; uint256 devAllocation; uint16 lpShareBps; uint32 rampDuration; uint24 startFee; uint24 floorFee; int24 tickSpacing; uint32 devCliff; uint32 devVesting; }",
  "struct Card { address dev; uint256 devShareBps; uint256 saleShareBps; uint256 lpShareOfSupplyBps; uint256 raiseToPoolBps; uint256 teamTaxBps; uint24 floorFee; uint24 startFee; uint32 rampDuration; uint32 devCliff; uint32 devVesting; }",
  "struct PoolKey { address currency0; address currency1; uint24 fee; int24 tickSpacing; address hooks; }",
  "function config() view returns (Config)",
  "function fairnessCard() view returns (Card)",
  "function taxRecipients() view returns ((address to, uint16 bps, bool isTeam)[])",
  "function state() view returns (uint8)",
  "function totalCommitted() view returns (uint256)",
  "function acceptedRaise() view returns (uint256)",
  "function openTime() view returns (uint64)",
  "function claimsOpenAt() view returns (uint256)",
  "function committed(address) view returns (uint256)",
  "function claimed(address) view returns (bool)",
  "function token() view returns (address)",
  "function poolKey() view returns (PoolKey)",
  "function liquidity() view returns (uint128)",
  "function devReleased() view returns (uint256)",
  "function pendingHype(address) view returns (uint256)",
  "function commit() payable",
  "function finalize()",
  "function claim()",
  "function collectFees() returns (uint256, uint256)",
  "function releaseDev() returns (uint256)",
  "function withdrawPending()",
  "event Committed(address indexed buyer, uint256 amount, uint256 totalCommitted)",
  "error SaleNotOpen()", "error SaleNotOver()", "error ClaimsNotOpen()", "error NothingToClaim()", "error WrongState()", "error ZeroAmount()",
]);

export const erc20Abi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address, address) view returns (uint256)",
  "function approve(address, uint256) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
]);

export const poolManagerAbi = parseAbi([
  "function extsload(bytes32 slot) view returns (bytes32)",
  "event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)",
]);

export const testRouterAbi = parseAbi([
  "struct PoolKey { address currency0; address currency1; uint24 fee; int24 tickSpacing; address hooks; }",
  "function buy(PoolKey key) payable returns (uint256)",
  "function sell(PoolKey key, uint256 amount) returns (uint256)",
]);

export const universalRouterAbi = parseAbi(["function execute(bytes commands, bytes[] inputs, uint256 deadline) payable"]);
export const permit2Abi = parseAbi([
  "function approve(address token, address spender, uint160 amount, uint48 expiration)",
  "function allowance(address user, address token, address spender) view returns (uint160 amount, uint48 expiration, uint48 nonce)",
]);
