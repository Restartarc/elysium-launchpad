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

    /// FINDING (docs/audit/findings.md, F-01): lpShareBps (>= 50%, "raise paired into locked
    /// liquidity") is not what reaches the pool when lpBps is small. liquidityAmounts() caps the
    /// token side at lpReserve and shrinks the HYPE side to keep the clearing price; the rest of the
    /// raise goes to the treasury. The factory doesn't require lpBps >= saleBps * lpShareBps / 10_000.
    /// This records the gap for a split the app's create form allows: 85% sale, 5% pool, 10% dev.
    function test_Probe_RaiseToPoolBelowConfiguredShare() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.saleBps = 8_500;
        p.lpBps = 500;
        p.devBps = 1_000;
        p.lpShareBps = 8_000; // shown to buyers as "80% of the raise, locked"
        FairLaunch l = create(p);
        commitAs(l, makeAddr("a"), 10 ether);
        endSale(l);
        uint256 treasuryBefore = treasury.balance;
        l.finalize();

        uint256 paired = address(manager).balance; // only this pool holds HYPE in the test manager
        uint256 toTreasury = treasury.balance - treasuryBefore;
        console2.log("configured lpShareBps", uint256(p.lpShareBps));
        console2.log("actual share of raise in pool (bps)", paired * 10_000 / l.acceptedRaise());
        console2.log("share of raise to treasury (bps)", toTreasury * 10_000 / l.acceptedRaise());
        // today: the pool gets lpBps/saleBps of the raise (5/85 = ~5.9%), not 80%
        assertLt(paired * 10_000 / l.acceptedRaise(), p.lpShareBps, "documents F-01");
    }

    /// Same mechanism at the extreme the factory allows: lpBps = 1 (0.01% of supply).
    function test_Probe_ThinnestAllowedPool() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.totalSupply = 1e18; // MIN_SUPPLY
        p.saleBps = 9_999;
        p.lpBps = 1;
        p.devBps = 0;
        p.minRaise = 0.01 ether; // MIN_RAISE_FLOOR
        p.lpShareBps = 5_000;
        FairLaunch l = create(p);
        commitAs(l, makeAddr("a"), 0.01 ether);
        endSale(l);
        l.finalize();
        console2.log("pool liquidity", uint256(l.liquidity()));
        console2.log("HYPE paired into pool (wei)", address(manager).balance);
        console2.log("of a raise of (wei)", l.acceptedRaise());
        assertEq(uint8(l.state()), uint8(FairLaunch.State.Live));
    }
}
