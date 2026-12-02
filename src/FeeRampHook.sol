// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";

interface ILaunchRegistry {
    function isLaunch(address) external view returns (bool);
}

interface IRampSource {
    function rampConfig() external view returns (uint64 openTime, uint32 rampDuration, uint24 startFee, uint24 floorFee);
}

/// @title FeeRampHook
/// @notice Uniswap v4 hook for launchpad pools.
///   - beforeInitialize:   only launches registered with the factory can create a pool with this hook.
///   - beforeSwap:         LP fee decays linearly from startFee to floorFee over rampDuration after open,
///                         so the "buy in the first block after the sale" snipe pays most of its edge to LPs
///                         (the locked position, i.e. the creator's tax table).
///   - beforeAddLiquidity: nobody but the launch can add liquidity during the ramp (no JIT liquidity
///                         capturing the ramp fees).
/// It holds no funds, returns no deltas, and has no admin beyond setting the factory once.
contract FeeRampHook is IHooks {
    using PoolIdLibrary for PoolKey;
    using LPFeeLibrary for uint24;

    struct Ramp {
        address launch;
        uint64 openTime;
        uint32 rampDuration;
        uint24 startFee;
        uint24 floorFee;
    }

    IPoolManager public immutable poolManager;
    address public immutable owner;
    ILaunchRegistry public factory;
    mapping(PoolId => Ramp) public ramps;

    event FactorySet(address factory);
    event RampRegistered(
        PoolId indexed id, address indexed launch, uint64 openTime, uint32 rampDuration, uint24 startFee, uint24 floorFee
    );

    error NotPoolManager();
    error NotOwner();
    error FactoryAlreadySet();
    error NotLaunch();
    error NotDynamicFee();
    error LiquidityLockedDuringRamp();
    error HookNotImplemented();

    modifier onlyPoolManager() {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        _;
    }

    /// @param owner_ may call setFactory exactly once. Passed explicitly because CREATE2 deployers
    ///        (used to mine the hook address) would otherwise be msg.sender.
    constructor(IPoolManager poolManager_, address owner_) {
        if (owner_ == address(0)) revert NotOwner(); // a zero owner could never set the factory
        poolManager = poolManager_;
        owner = owner_;
        Hooks.validateHookPermissions(IHooks(address(this)), getHookPermissions());
    }

    function setFactory(address factory_) external {
        if (msg.sender != owner) revert NotOwner();
        if (address(factory) != address(0)) revert FactoryAlreadySet();
        factory = ILaunchRegistry(factory_);
        emit FactorySet(factory_);
    }

    function getHookPermissions() public pure returns (Hooks.Permissions memory) {
        return Hooks.Permissions({
            beforeInitialize: true,
            afterInitialize: false,
            beforeAddLiquidity: true,
            afterAddLiquidity: false,
            beforeRemoveLiquidity: false,
            afterRemoveLiquidity: false,
            beforeSwap: true,
            afterSwap: false,
            beforeDonate: false,
            afterDonate: false,
            beforeSwapReturnDelta: false,
            afterSwapReturnDelta: false,
            afterAddLiquidityReturnDelta: false,
            afterRemoveLiquidityReturnDelta: false
        });
    }

    /// @notice LP fee (pips) a swap in this pool pays right now.
    function currentFee(PoolId id) public view returns (uint24) {
        Ramp memory r = ramps[id];
        if (block.timestamp <= r.openTime) return r.startFee;
        uint256 elapsed = block.timestamp - r.openTime;
        if (elapsed >= r.rampDuration) return r.floorFee;
        return uint24(r.startFee - (uint256(r.startFee - r.floorFee) * elapsed) / r.rampDuration);
    }

    // ------------------------------------------------------------------ enabled hooks

    function beforeInitialize(address sender, PoolKey calldata key, uint160)
        external
        onlyPoolManager
        returns (bytes4)
    {
        if (address(factory) == address(0) || !factory.isLaunch(sender)) revert NotLaunch();
        if (!key.fee.isDynamicFee()) revert NotDynamicFee();
        (uint64 openTime, uint32 rampDuration, uint24 startFee, uint24 floorFee) = IRampSource(sender).rampConfig();
        PoolId id = key.toId();
        ramps[id] = Ramp(sender, openTime, rampDuration, startFee, floorFee);
        emit RampRegistered(id, sender, openTime, rampDuration, startFee, floorFee);
        return IHooks.beforeInitialize.selector;
    }

    function beforeAddLiquidity(address sender, PoolKey calldata key, ModifyLiquidityParams calldata, bytes calldata)
        external
        view
        onlyPoolManager
        returns (bytes4)
    {
        Ramp memory r = ramps[key.toId()];
        if (sender != r.launch && block.timestamp < uint256(r.openTime) + r.rampDuration) {
            revert LiquidityLockedDuringRamp();
        }
        return IHooks.beforeAddLiquidity.selector;
    }

    function beforeSwap(address, PoolKey calldata key, SwapParams calldata, bytes calldata)
        external
        view
        onlyPoolManager
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        return (
            IHooks.beforeSwap.selector,
            BeforeSwapDeltaLibrary.ZERO_DELTA,
            currentFee(key.toId()) | LPFeeLibrary.OVERRIDE_FEE_FLAG
        );
    }

    // ------------------------------------------------------------------ disabled hooks (flags not set)

    function afterInitialize(address, PoolKey calldata, uint160, int24) external pure returns (bytes4) {
        revert HookNotImplemented();
    }

    function afterAddLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeRemoveLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterRemoveLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function afterSwap(address, PoolKey calldata, SwapParams calldata, BalanceDelta, bytes calldata)
        external
        pure
        returns (bytes4, int128)
    {
        revert HookNotImplemented();
    }

    function beforeDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }
}
