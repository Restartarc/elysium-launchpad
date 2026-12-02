// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams, ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";

interface IERC20Min {
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
}

/// @notice Minimal swap / add-liquidity router for tests (native HYPE is currency0).
contract TestRouter is IUnlockCallback {
    IPoolManager public immutable pm;

    enum Op {
        BuyExactIn,
        SellExactIn,
        AddLiquidity
    }

    struct Call {
        Op op;
        address user;
        PoolKey key;
        uint256 amount;
        int24 lower;
        int24 upper;
    }

    constructor(IPoolManager pm_) {
        pm = pm_;
    }

    /// @return tokensOut tokens received for `msg.value` HYPE
    function buy(PoolKey memory key) external payable returns (uint256 tokensOut) {
        tokensOut = abi.decode(pm.unlock(abi.encode(Call(Op.BuyExactIn, msg.sender, key, msg.value, 0, 0))), (uint256));
        uint256 left = address(this).balance;
        if (left > 0) payable(msg.sender).transfer(left);
    }

    /// @return hypeOut HYPE received for `amount` tokens (caller must approve this router)
    function sell(PoolKey memory key, uint256 amount) external returns (uint256 hypeOut) {
        IERC20Min(Currency.unwrap(key.currency1)).transferFrom(msg.sender, address(this), amount);
        hypeOut = abi.decode(pm.unlock(abi.encode(Call(Op.SellExactIn, msg.sender, key, amount, 0, 0))), (uint256));
    }

    /// @notice Adds `liquidity` with HYPE (msg.value) and tokens pulled from the caller.
    function addLiquidity(PoolKey memory key, int24 lower, int24 upper, uint256 liquidity) external payable {
        pm.unlock(abi.encode(Call(Op.AddLiquidity, msg.sender, key, liquidity, lower, upper)));
    }

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        require(msg.sender == address(pm), "only pm");
        Call memory c = abi.decode(data, (Call));

        if (c.op == Op.BuyExactIn) {
            BalanceDelta d = pm.swap(
                c.key,
                SwapParams({
                    zeroForOne: true,
                    amountSpecified: -int256(c.amount),
                    sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
                }),
                ""
            );
            pm.settle{value: uint256(uint128(-d.amount0()))}();
            uint256 out = uint256(uint128(d.amount1()));
            pm.take(c.key.currency1, c.user, out);
            return abi.encode(out);
        }

        if (c.op == Op.SellExactIn) {
            BalanceDelta d = pm.swap(
                c.key,
                SwapParams({
                    zeroForOne: false,
                    amountSpecified: -int256(c.amount),
                    sqrtPriceLimitX96: TickMath.MAX_SQRT_PRICE - 1
                }),
                ""
            );
            pm.sync(c.key.currency1);
            IERC20Min(Currency.unwrap(c.key.currency1)).transfer(address(pm), uint256(uint128(-d.amount1())));
            pm.settle();
            uint256 out = uint256(uint128(d.amount0()));
            pm.take(c.key.currency0, c.user, out);
            return abi.encode(out);
        }

        (BalanceDelta delta,) = pm.modifyLiquidity(
            c.key,
            ModifyLiquidityParams({
                tickLower: c.lower, tickUpper: c.upper, liquidityDelta: int256(c.amount), salt: bytes32(0)
            }),
            ""
        );
        pm.settle{value: uint256(uint128(-delta.amount0()))}();
        pm.sync(c.key.currency1);
        IERC20Min(Currency.unwrap(c.key.currency1)).transferFrom(c.user, address(pm), uint256(uint128(-delta.amount1())));
        pm.settle();
        return "";
    }

    receive() external payable {}
}
