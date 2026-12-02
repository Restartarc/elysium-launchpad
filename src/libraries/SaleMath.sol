// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {FullMath} from "@uniswap/v4-core/src/libraries/FullMath.sol";

/// @title SaleMath
/// @notice Uniform-price, pro-rata settlement of a fixed-supply batch sale.
///
/// Everyone who commits during the window pays the same price: acceptedRaise / saleSupply.
/// If the sale is oversubscribed (total > maxRaise), every committer is filled pro rata
/// and refunded the rest. Rounding always favours the contract so it can never owe more
/// than it holds:
///   - tokens are rounded DOWN   => sum(tokens) <= saleSupply
///   - payment is rounded UP     => sum(paid)   >= acceptedRaise, so sum(refunds) <= total - acceptedRaise
library SaleMath {
    uint256 internal constant BPS = 10_000;

    /// @notice HYPE kept from the sale (the rest is refunded). maxRaise == 0 means uncapped.
    function acceptedRaise(uint256 total, uint256 maxRaise) internal pure returns (uint256) {
        return (maxRaise == 0 || total <= maxRaise) ? total : maxRaise;
    }

    function tokensFor(uint256 committed, uint256 total, uint256 saleSupply) internal pure returns (uint256) {
        return FullMath.mulDiv(saleSupply, committed, total);
    }

    function paidFor(uint256 committed, uint256 total, uint256 accepted) internal pure returns (uint256) {
        return FullMath.mulDivRoundingUp(accepted, committed, total);
    }

    function refundFor(uint256 committed, uint256 total, uint256 accepted) internal pure returns (uint256) {
        return committed - paidFor(committed, total, accepted);
    }

    /// @notice Split the accepted raise between pool liquidity and the creator treasury, and size the
    ///         pool's token side so the pool opens at exactly the sale's clearing price.
    /// @return lpHype     HYPE that goes into the pool
    /// @return lpTokens   tokens that go into the pool (<= lpReserve)
    function liquidityAmounts(uint256 accepted, uint256 saleSupply, uint256 lpReserve, uint256 lpShareBps)
        internal
        pure
        returns (uint256 lpHype, uint256 lpTokens)
    {
        lpHype = accepted * lpShareBps / BPS;
        // price = accepted / saleSupply (HYPE per token)  =>  tokens = lpHype * saleSupply / accepted
        lpTokens = FullMath.mulDiv(saleSupply, lpHype, accepted);
        if (lpTokens > lpReserve) {
            // not enough reserved tokens to pair all the HYPE at the clearing price: pair less HYPE
            lpTokens = lpReserve;
            lpHype = FullMath.mulDiv(lpReserve, accepted, saleSupply);
        }
    }
}
