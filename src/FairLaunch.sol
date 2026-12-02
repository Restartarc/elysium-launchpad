// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {FullMath} from "@uniswap/v4-core/src/libraries/FullMath.sol";
import {LiquidityAmounts} from "@uniswap/v4-periphery/src/libraries/LiquidityAmounts.sol";

import {LaunchToken} from "./LaunchToken.sol";
import {SaleMath} from "./libraries/SaleMath.sol";

/// @title FairLaunch
/// @notice One token launch, from sale to locked liquidity.
///
/// Lifecycle
///   1. Sale:   anyone commits HYPE during [saleStart, saleEnd). Order and timing inside the window
///              give no advantage: everyone clears at one price (SaleMath).
///   2. Finalize (anyone, after saleEnd):
///              - below minRaise -> Failed: full refunds, whole supply burned, no pool.
///              - otherwise      -> creates the HYPE/token v4 pool at exactly the clearing price,
///                                  adds full-range liquidity that can never be removed, and starts
///                                  the fee ramp (FeeRampHook) so buying in the first block after
///                                  open is expensive.
///   3. Claim (after the ramp ends): committers get tokens + any oversubscription refund. Nobody
///              holds sale tokens during the ramp, so nobody can seed a second, ramp-free pool.
///   4. Fees:   LP fees from the locked position are split by the creator's tax table, which is fixed
///              at creation. Recipients marked `isTeam` are surfaced as a team-tax badge.
///   5. Dev allocation vests linearly after the ramp + cliff, to the creator's public address.
contract FairLaunch is IUnlockCallback {
    // ------------------------------------------------------------------ types

    enum State {
        Sale,
        Live,
        Failed
    }

    struct TaxRecipient {
        address to;
        uint16 bps; // share of collected LP fees, sums to 10_000 across recipients
        bool isTeam; // true if this goes to the creator/team (shown as a badge)
    }

    struct Config {
        address dev; // creator; receives the vested dev allocation
        address treasury; // receives the part of the raise not paired into the pool
        uint64 saleStart;
        uint64 saleEnd;
        uint128 minRaise;
        uint128 maxRaise; // 0 = uncapped
        uint256 saleSupply;
        uint256 lpReserve;
        uint256 devAllocation;
        uint16 lpShareBps; // share of the accepted raise paired into the pool
        uint32 rampDuration;
        uint24 startFee; // LP fee in pips (1_000_000 = 100%) at pool open
        uint24 floorFee; // LP fee after the ramp; this is the "tax"
        int24 tickSpacing;
        uint32 devCliff; // seconds after the ramp ends before dev tokens start vesting
        uint32 devVesting; // linear vesting length after the cliff (0 = all at cliff)
    }

    struct Card {
        address dev;
        uint256 devShareBps;
        uint256 saleShareBps;
        uint256 lpShareOfSupplyBps;
        uint256 raiseToPoolBps;
        uint256 teamTaxBps;
        uint24 floorFee;
        uint24 startFee;
        uint32 rampDuration;
        uint32 devCliff;
        uint32 devVesting;
    }

    // ------------------------------------------------------------------ constants

    address public constant BURN = 0x000000000000000000000000000000000000dEaD;
    uint256 private constant BPS = 10_000;
    uint256 private constant PUSH_GAS = 50_000; // enough for EOAs and smart wallets' receive()
    uint8 private constant ACTION_ADD = 1;
    uint8 private constant ACTION_COLLECT = 2;

    // ------------------------------------------------------------------ immutables

    IPoolManager public immutable poolManager;
    IHooks public immutable hook;
    LaunchToken public immutable token;
    address public immutable factory;

    // ------------------------------------------------------------------ state

    Config internal cfg;
    TaxRecipient[] internal taxTable;

    State public state;
    uint256 public totalCommitted;
    uint256 public acceptedRaise;
    mapping(address => uint256) public committed;
    mapping(address => bool) public claimed;

    uint64 public openTime;
    uint128 public liquidity;
    uint256 public devReleased;

    /// @notice HYPE that could not be pushed (recipient reverted); pull with withdrawPending().
    mapping(address => uint256) public pendingHype;
    uint256 public totalPendingHype;

    uint256 private _lock = 1;

    // ------------------------------------------------------------------ events

    event Committed(address indexed buyer, uint256 amount, uint256 totalCommitted);
    event SaleFailed(uint256 totalCommitted);
    event Finalized(
        uint256 acceptedRaise, uint256 lpHype, uint256 lpTokens, uint256 treasuryHype, uint160 sqrtPriceX96, uint128 liquidity
    );
    event Claimed(address indexed buyer, uint256 tokens, uint256 refund);
    event FeesCollected(uint256 hypeFees, uint256 tokenFees);
    event TaxPaid(address indexed to, bool indexed isTeam, uint256 hype, uint256 tokens);
    event DevReleased(address indexed dev, uint256 amount);

    // ------------------------------------------------------------------ errors

    error Reentrancy();
    error WrongState();
    error SaleNotOpen();
    error SaleNotOver();
    error ZeroAmount();
    error NothingToClaim();
    error ClaimsNotOpen();
    error NotPoolManager();
    error SettlementExceedsBudget();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(
        IPoolManager poolManager_,
        IHooks hook_,
        Config memory config_,
        TaxRecipient[] memory taxTable_,
        string memory name_,
        string memory symbol_
    ) {
        poolManager = poolManager_;
        hook = hook_;
        factory = msg.sender;
        cfg = config_;
        for (uint256 i; i < taxTable_.length; ++i) {
            taxTable.push(taxTable_[i]);
        }
        token = new LaunchToken(
            name_, symbol_, config_.saleSupply + config_.lpReserve + config_.devAllocation, address(this)
        );
    }

    // ================================================================== sale

    function commit() external payable nonReentrant {
        if (state != State.Sale || block.timestamp < cfg.saleStart || block.timestamp >= cfg.saleEnd) {
            revert SaleNotOpen();
        }
        if (msg.value == 0) revert ZeroAmount();
        committed[msg.sender] += msg.value;
        totalCommitted += msg.value;
        emit Committed(msg.sender, msg.value, totalCommitted);
    }

    function finalize() external nonReentrant {
        if (state != State.Sale) revert WrongState();
        if (block.timestamp < cfg.saleEnd) revert SaleNotOver();

        uint256 total = totalCommitted;
        if (total == 0 || total < cfg.minRaise) {
            _fail();
            return;
        }
        // Liveness: if opening the pool reverts for any reason (extreme price, dust liquidity, a
        // PoolManager change), the sale fails cleanly into full refunds instead of locking funds.
        try this.openPool() {}
        catch {
            _fail();
        }
    }

    /// @dev Only callable by this contract, from finalize(). Split out so a revert can be caught.
    function openPool() external {
        if (msg.sender != address(this)) revert WrongState();
        uint256 accepted = SaleMath.acceptedRaise(totalCommitted, cfg.maxRaise);
        acceptedRaise = accepted;
        (uint256 lpHype, uint256 lpTokens) =
            SaleMath.liquidityAmounts(accepted, cfg.saleSupply, cfg.lpReserve, cfg.lpShareBps);

        state = State.Live;
        openTime = uint64(block.timestamp); // read by the hook in beforeInitialize

        uint160 sqrtPriceX96 = _sqrtPriceX96(lpTokens, lpHype);
        poolManager.initialize(poolKey(), sqrtPriceX96);

        (uint256 usedHype, uint256 usedTokens) =
            abi.decode(poolManager.unlock(abi.encode(ACTION_ADD, lpHype, lpTokens, sqrtPriceX96)), (uint256, uint256));

        // Tokens reserved for the pool but not used (rounding, or lpShare < 100%) are burned.
        uint256 unusedTokens = cfg.lpReserve - usedTokens;
        if (unusedTokens > 0) token.transfer(BURN, unusedTokens);

        uint256 treasuryHype = accepted - usedHype;
        if (treasuryHype > 0) _sendHype(cfg.treasury, treasuryHype);

        emit Finalized(accepted, usedHype, usedTokens, treasuryHype, sqrtPriceX96, liquidity);
    }

    function _fail() internal {
        state = State.Failed;
        token.transfer(BURN, token.balanceOf(address(this)));
        emit SaleFailed(totalCommitted);
    }

    /// @notice Tokens and refund for one committer. Opens when the fee ramp ends (or at once if the sale failed).
    function claim() external nonReentrant {
        uint256 c = committed[msg.sender];
        if (c == 0 || claimed[msg.sender]) revert NothingToClaim();

        if (state == State.Failed) {
            claimed[msg.sender] = true;
            _sendHype(msg.sender, c);
            emit Claimed(msg.sender, 0, c);
            return;
        }
        if (state != State.Live) revert WrongState();
        if (block.timestamp < claimsOpenAt()) revert ClaimsNotOpen();

        claimed[msg.sender] = true;
        uint256 total = totalCommitted;
        uint256 tokens = SaleMath.tokensFor(c, total, cfg.saleSupply);
        uint256 refund = SaleMath.refundFor(c, total, acceptedRaise);
        if (tokens > 0) token.transfer(msg.sender, tokens);
        if (refund > 0) _sendHype(msg.sender, refund);
        emit Claimed(msg.sender, tokens, refund);
    }

    // ================================================================== fees

    /// @notice Collect LP fees from the locked position and pay them out by the fixed tax table. Anyone can call.
    function collectFees() external nonReentrant returns (uint256 hypeFees, uint256 tokenFees) {
        if (state != State.Live) revert WrongState();
        (hypeFees, tokenFees) = abi.decode(poolManager.unlock(abi.encode(ACTION_COLLECT, 0, 0, 0)), (uint256, uint256));
        emit FeesCollected(hypeFees, tokenFees);

        uint256 n = taxTable.length;
        uint256 hypeLeft = hypeFees;
        uint256 tokenLeft = tokenFees;
        for (uint256 i; i < n; ++i) {
            TaxRecipient memory r = taxTable[i];
            uint256 h = i == n - 1 ? hypeLeft : hypeFees * r.bps / BPS;
            uint256 t = i == n - 1 ? tokenLeft : tokenFees * r.bps / BPS;
            hypeLeft -= h;
            tokenLeft -= t;
            if (h > 0) _sendHype(r.to, h);
            if (t > 0) token.transfer(r.to, t);
            emit TaxPaid(r.to, r.isTeam, h, t);
        }
    }

    // ================================================================== dev allocation

    function devVested(uint256 timestamp) public view returns (uint256) {
        if (state != State.Live) return 0;
        uint256 start = claimsOpenAt() + cfg.devCliff;
        if (timestamp < start) return 0;
        if (cfg.devVesting == 0) return cfg.devAllocation;
        uint256 elapsed = timestamp - start;
        if (elapsed >= cfg.devVesting) return cfg.devAllocation;
        return cfg.devAllocation * elapsed / cfg.devVesting;
    }

    /// @notice Release vested dev tokens to the creator's public address. Anyone can call.
    function releaseDev() external nonReentrant returns (uint256 amount) {
        amount = devVested(block.timestamp) - devReleased;
        if (amount == 0) revert NothingToClaim();
        devReleased += amount;
        token.transfer(cfg.dev, amount);
        emit DevReleased(cfg.dev, amount);
    }

    function withdrawPending() external nonReentrant {
        uint256 amount = pendingHype[msg.sender];
        if (amount == 0) revert NothingToClaim();
        pendingHype[msg.sender] = 0;
        totalPendingHype -= amount;
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok, "withdraw failed");
    }

    // ================================================================== v4 callback

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        (uint8 action, uint256 hypeBudget, uint256 tokenBudget, uint160 sqrtPriceX96) =
            abi.decode(data, (uint8, uint256, uint256, uint160));
        PoolKey memory key = poolKey();
        (int24 lower, int24 upper) = fullRange();

        if (action == ACTION_ADD) {
            // Size liquidity 1 wei under budget on each side: modifyLiquidity rounds amounts owed up.
            uint128 liq = LiquidityAmounts.getLiquidityForAmounts(
                sqrtPriceX96,
                TickMath.getSqrtPriceAtTick(lower),
                TickMath.getSqrtPriceAtTick(upper),
                hypeBudget > 0 ? hypeBudget - 1 : 0,
                tokenBudget > 0 ? tokenBudget - 1 : 0
            );
            (BalanceDelta delta,) = poolManager.modifyLiquidity(
                key,
                ModifyLiquidityParams({
                    tickLower: lower, tickUpper: upper, liquidityDelta: int256(uint256(liq)), salt: bytes32(0)
                }),
                ""
            );
            uint256 owedHype = uint256(uint128(-delta.amount0()));
            uint256 owedTokens = uint256(uint128(-delta.amount1()));
            if (owedHype > hypeBudget || owedTokens > tokenBudget) revert SettlementExceedsBudget();

            poolManager.settle{value: owedHype}();
            poolManager.sync(key.currency1);
            token.transfer(address(poolManager), owedTokens);
            poolManager.settle();

            liquidity = liq;
            return abi.encode(owedHype, owedTokens);
        }

        // ACTION_COLLECT: a zero-liquidity modify returns the fees accrued to the position.
        (BalanceDelta fees,) = poolManager.modifyLiquidity(
            key, ModifyLiquidityParams({tickLower: lower, tickUpper: upper, liquidityDelta: 0, salt: bytes32(0)}), ""
        );
        uint256 fee0 = fees.amount0() > 0 ? uint256(uint128(fees.amount0())) : 0;
        uint256 fee1 = fees.amount1() > 0 ? uint256(uint128(fees.amount1())) : 0;
        if (fee0 > 0) poolManager.take(key.currency0, address(this), fee0);
        if (fee1 > 0) poolManager.take(key.currency1, address(this), fee1);
        return abi.encode(fee0, fee1);
    }

    /// @dev Native HYPE arrives only from the PoolManager (fee collection) or through commit().
    receive() external payable {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
    }

    // ================================================================== views

    function poolKey() public view returns (PoolKey memory) {
        return PoolKey({
            currency0: Currency.wrap(address(0)), // native HYPE always sorts first
            currency1: Currency.wrap(address(token)),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: cfg.tickSpacing,
            hooks: hook
        });
    }

    function fullRange() public view returns (int24 lower, int24 upper) {
        lower = TickMath.minUsableTick(cfg.tickSpacing);
        upper = TickMath.maxUsableTick(cfg.tickSpacing);
    }

    function claimsOpenAt() public view returns (uint256) {
        return openTime == 0 ? type(uint256).max : uint256(openTime) + cfg.rampDuration;
    }

    /// @notice Read by FeeRampHook when the pool is initialized.
    function rampConfig() external view returns (uint64, uint32, uint24, uint24) {
        return (openTime, cfg.rampDuration, cfg.startFee, cfg.floorFee);
    }

    function config() external view returns (Config memory) {
        return cfg;
    }

    function taxRecipients() external view returns (TaxRecipient[] memory) {
        return taxTable;
    }

    /// @notice Everything the token page's fairness card shows, straight from chain state.
    /// ABI-encoded as a flat tuple of 11 static fields, in this order.
    function fairnessCard() external view returns (Card memory card) {
        uint256 supply = token.totalSupply();
        card.dev = cfg.dev;
        card.devShareBps = cfg.devAllocation * BPS / supply;
        card.saleShareBps = cfg.saleSupply * BPS / supply;
        card.lpShareOfSupplyBps = cfg.lpReserve * BPS / supply;
        card.raiseToPoolBps = cfg.lpShareBps;
        for (uint256 i; i < taxTable.length; ++i) {
            if (taxTable[i].isTeam) card.teamTaxBps += taxTable[i].bps;
        }
        card.floorFee = cfg.floorFee;
        card.startFee = cfg.startFee;
        card.rampDuration = cfg.rampDuration;
        card.devCliff = cfg.devCliff;
        card.devVesting = cfg.devVesting;
    }

    // ================================================================== internal

    /// @dev Push with a gas cap so a recipient that burns gas (or reverts) can't block finalize, claims
    ///      or fee collection for everyone else; what it doesn't accept waits in pendingHype for
    ///      withdrawPending(), which forwards all gas.
    function _sendHype(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount, gas: PUSH_GAS}("");
        if (!ok) {
            pendingHype[to] += amount;
            totalPendingHype += amount;
        }
    }

    /// @dev sqrt(token1/token0) in Q64.96, with token0 = HYPE and token1 = the launch token.
    function _sqrtPriceX96(uint256 tokens, uint256 hype) internal pure returns (uint160) {
        uint256 ratioX96 = FullMath.mulDiv(tokens, 1 << 96, hype); // price * 2^96
        uint256 s = _sqrt(ratioX96) << 48; // sqrt(price * 2^96) * 2^48 = sqrt(price) * 2^96
        require(s > TickMath.MIN_SQRT_PRICE && s < TickMath.MAX_SQRT_PRICE, "price out of range");
        return uint160(s);
    }

    function _sqrt(uint256 x) private pure returns (uint256 z) {
        if (x == 0) return 0;
        z = x;
        uint256 y = (x >> 1) + 1;
        while (y < z) {
            z = y;
            y = (x / y + y) >> 1;
        }
    }
}
