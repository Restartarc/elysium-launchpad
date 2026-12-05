// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {console2} from "forge-std/Test.sol";
import {BaseTest} from "./utils/BaseTest.sol";
import {FairLaunch} from "../src/FairLaunch.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";

/// @notice Probes for questions raised while preparing the audit package (docs/audit).
///         Each one records what the code does today, with the numbers, so the package can cite it.
contract AuditProbesTest is BaseTest {
    /// finalize() wraps openPool() in try/catch and fails the sale on any revert. Out-of-gas inside
    /// openPool is also caught, so a caller who picks the gas limit could try to push a sale that met
    /// its minimum into the Failed path. Under EIP-150 the catch keeps 1/64 of the gas, so this works
    /// only if openPool costs more than ~63x what the catch path needs. This scans every gas limit
    /// and asserts no limit ends with a successful sale marked Failed.
    function test_Probe_FinalizeCannotBeGasGriefedIntoFailure() public {
        FairLaunch l = createDefault();
        commitAs(l, makeAddr("a"), 3 ether);
        commitAs(l, makeAddr("b"), 2 ether);
        endSale(l);

        uint256 snap = vm.snapshotState();
        uint256 lowestOk = type(uint256).max;
        uint256 griefed;
        for (uint256 g = 30_000; g <= 4_000_000; g += 2_500) {
            vm.revertToState(snap);
            (bool ok,) = address(l).call{gas: g}(abi.encodeCall(FairLaunch.finalize, ()));
            if (!ok) continue;
            if (l.state() == FairLaunch.State.Failed) griefed++;
            else if (g < lowestOk) lowestOk = g;
        }
        vm.revertToState(snap);

        uint256 before = gasleft();
        l.finalize();
        console2.log("finalize gas (success path)", before - gasleft());
        console2.log("lowest gas limit that finalizes Live", lowestOk);
        console2.log("gas limits that ended Failed", griefed);
        assertEq(griefed, 0, "a gas limit forced a successful sale into Failed");
        assertEq(uint8(l.state()), uint8(FairLaunch.State.Live));
    }

    /// Cost of the failure path, for comparison with the success path above.
    function test_Probe_FailurePathGas() public {
        FairLaunch l = createDefault();
        commitAs(l, makeAddr("a"), 0.5 ether); // below the 1 HYPE minimum
        endSale(l);
        uint256 before = gasleft();
        l.finalize();
        console2.log("finalize gas (failure path)", before - gasleft());
        assertEq(uint8(l.state()), uint8(FairLaunch.State.Failed));
    }

    // ---------------------------------------------------------------- F-01 (fixed)
    // lpShareBps promises a share of the raise in locked liquidity. Before the fix, a small lpBps let
    // liquidityAmounts cap the token side and send the rest of the raise to the treasury: an
    // 85/5/10 split at 80% put 5.9% in the pool. The factory now requires
    // lpBps * 10_000 >= saleBps * lpShareBps.

    function _expectReserveTooSmall(LaunchFactory.LaunchParams memory p) internal {
        vm.expectRevert(abi.encodeWithSelector(LaunchFactory.InvalidParams.selector, "lp reserve too small"));
        vm.prank(dev);
        factory.createLaunch(p, defaultTax());
    }

    function test_F01_RejectsSplitThatCannotPairPromisedShare() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.saleBps = 8_500;
        p.lpBps = 500;
        p.devBps = 1_000;
        p.lpShareBps = 8_000; // needs lpBps >= 6_800
        _expectReserveTooSmall(p);
    }

    function test_F01_RejectsThinnestPool() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.saleBps = 9_999;
        p.lpBps = 1;
        p.devBps = 0;
        p.lpShareBps = 5_000;
        _expectReserveTooSmall(p);
    }

    function test_F01_BoundarySplitIsAllowed() public {
        LaunchFactory.LaunchParams memory p = defaultParams(); // 50 / 40 / 10 at 80%: exactly on the bound
        create(p);
        p.lpBps -= 1;
        p.devBps += 1; // one bp under the bound
        _expectReserveTooSmall(p);
    }

    function _expectRampRejected(LaunchFactory.LaunchParams memory p) internal {
        vm.expectRevert(abi.encodeWithSelector(LaunchFactory.InvalidParams.selector, "ramp"));
        vm.prank(dev);
        factory.createLaunch(p, defaultTax());
    }

    /// I-01: a zero ramp would let claims and third-party liquidity open in the pool's first block.
    function test_I01_RejectsZeroRamp() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.rampDuration = 0;
        _expectRampRejected(p);
    }

    function test_I01_MinimumRampBoundary() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.rampDuration = factory.MIN_RAMP_DURATION() - 1;
        _expectRampRejected(p);
        p.rampDuration = factory.MIN_RAMP_DURATION();
        create(p);
        p.rampDuration = factory.MAX_RAMP_DURATION();
        create(p);
        p.rampDuration = factory.MAX_RAMP_DURATION() + 1;
        _expectRampRejected(p);
    }

    /// I-13: for any split the factory accepts, the pool receives lpShareBps of the accepted raise.
    function testFuzz_F01_PoolGetsConfiguredShare(uint16 shareSeed, uint16 devSeed, uint16 saleSeed, uint96 amount, uint96 capSeed)
        public
    {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.lpShareBps = uint16(bound(shareSeed, 5_000, 10_000));
        p.devBps = uint16(bound(devSeed, 0, 2_000));
        uint256 maxSale = (10_000 - uint256(p.devBps)) * 10_000 / (10_000 + p.lpShareBps);
        p.saleBps = uint16(bound(saleSeed, 1, maxSale));
        p.lpBps = 10_000 - p.saleBps - p.devBps;
        uint256 committedAmount = bound(amount, 1 ether, 1_000_000 ether);
        p.maxRaise = capSeed % 2 == 0 ? 0 : uint128(bound(capSeed, 1 ether, committedAmount));

        FairLaunch l = create(p);
        commitAs(l, makeAddr("a"), committedAmount);
        endSale(l);
        uint256 treasuryBefore = treasury.balance;
        l.finalize();
        assertEq(uint8(l.state()), uint8(FairLaunch.State.Live));

        uint256 accepted = l.acceptedRaise();
        uint256 promised = accepted * p.lpShareBps / 10_000;
        uint256 paired = address(manager).balance;
        // the pool may take a few wei less than promised (liquidity is sized just under budget), never more
        assertLe(paired, promised);
        assertApproxEqAbs(paired, promised, promised / 1e12 + 10, "pool got less than lpShareBps of the raise");
        assertEq(paired + (treasury.balance - treasuryBefore), accepted, "raise not fully accounted");
    }
}
