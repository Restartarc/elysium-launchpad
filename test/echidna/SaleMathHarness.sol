// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {SaleMath} from "../../src/libraries/SaleMath.sol";

/// @notice Property harness for Echidna and Medusa (no cheatcodes, no PoolManager).
/// The fuzzer calls commit() with arbitrary amounts and setCap() with arbitrary caps; the
/// properties check that settlement can never pay out more than it holds, for any mix.
///
///   echidna test/echidna/SaleMathHarness.sol --contract SaleMathHarness --config echidna.yaml
///   medusa fuzz
contract SaleMathHarness {
    uint256 internal constant SALE_SUPPLY = 500_000_000 ether;
    uint256[] internal commits;
    uint256 internal total;
    uint256 internal cap;

    function commit(uint96 amount) external {
        if (amount == 0 || commits.length >= 50) return;
        commits.push(amount);
        total += amount;
    }

    function setCap(uint128 c) external {
        cap = c;
    }

    function _sums() internal view returns (uint256 tokens, uint256 paid, uint256 refunds, uint256 accepted) {
        accepted = SaleMath.acceptedRaise(total, cap);
        for (uint256 i; i < commits.length; ++i) {
            tokens += SaleMath.tokensFor(commits[i], total, SALE_SUPPLY);
            paid += SaleMath.paidFor(commits[i], total, accepted);
            refunds += SaleMath.refundFor(commits[i], total, accepted);
        }
    }

    function echidna_tokens_never_exceed_supply() external view returns (bool) {
        if (total == 0) return true;
        (uint256 tokens,,,) = _sums();
        return tokens <= SALE_SUPPLY;
    }

    function echidna_refunds_fit_in_unaccepted_hype() external view returns (bool) {
        if (total == 0) return true;
        (,, uint256 refunds, uint256 accepted) = _sums();
        return refunds <= total - accepted;
    }

    function echidna_paid_covers_accepted() external view returns (bool) {
        if (total == 0) return true;
        (, uint256 paid,, uint256 accepted) = _sums();
        return paid >= accepted && paid - accepted <= commits.length; // at most 1 wei rounding per committer
    }

    function echidna_accepted_within_cap() external view returns (bool) {
        uint256 accepted = SaleMath.acceptedRaise(total, cap);
        return accepted <= total && (cap == 0 || accepted <= cap);
    }

    function echidna_pool_opens_at_clearing_price() external view returns (bool) {
        if (total == 0) return true;
        uint256 accepted = SaleMath.acceptedRaise(total, cap);
        (uint256 lpHype, uint256 lpTokens) = SaleMath.liquidityAmounts(accepted, SALE_SUPPLY, 400_000_000 ether, 8_000);
        if (lpHype == 0) return true;
        // lpTokens / lpHype == SALE_SUPPLY / accepted within one token-wei per HYPE-wei of rounding
        uint256 lhs = lpTokens * accepted;
        uint256 rhs = SALE_SUPPLY * lpHype;
        uint256 diff = lhs > rhs ? lhs - rhs : rhs - lhs;
        return diff <= accepted + SALE_SUPPLY;
    }
}
