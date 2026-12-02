// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";

import {BaseTest} from "./utils/BaseTest.sol";
import {TestRouter} from "./utils/TestRouter.sol";
import {FairLaunch} from "../src/FairLaunch.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";
import {SaleMath} from "../src/libraries/SaleMath.sol";

/// @notice Random sequences of commit / time / finalize / claim / buy / sell / collect / releaseDev.
contract Handler is Test {
    FairLaunch public l;
    TestRouter public router;
    address[] public actors;

    constructor(FairLaunch l_, TestRouter router_) {
        l = l_;
        router = router_;
        for (uint256 i; i < 6; ++i) actors.push(address(uint160(0xA000 + i)));
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function commit(uint256 who, uint256 amount) external {
        address a = actors[who % actors.length];
        amount = bound(amount, 0.001 ether, 500 ether);
        vm.deal(a, a.balance + amount);
        vm.prank(a);
        l.commit{value: amount}();
    }

    /// Short steps so sequences spend time inside the 5-minute sale and the 60s ramp.
    function warp(uint256 secs) external {
        vm.warp(vm.getBlockTimestamp() + bound(secs, 1, 120));
    }

    /// Long jumps so sequences reach the dev cliff and vesting.
    function warpDays(uint256 d) external {
        if (l.state() == FairLaunch.State.Sale) return; // let the sale play out first
        vm.warp(vm.getBlockTimestamp() + bound(d, 1, 20) * 1 days);
    }

    function finalize() external {
        l.finalize();
    }

    function claim(uint256 who) external {
        vm.prank(actors[who % actors.length]);
        l.claim();
    }

    function buy(uint256 who, uint256 amount) external {
        if (l.state() != FairLaunch.State.Live) return;
        address a = actors[who % actors.length];
        amount = bound(amount, 1e9, 20 ether);
        vm.deal(a, a.balance + amount);
        PoolKey memory key = l.poolKey();
        vm.prank(a);
        router.buy{value: amount}(key);
    }

    function sell(uint256 who, uint256 amount) external {
        if (l.state() != FairLaunch.State.Live) return;
        address a = actors[who % actors.length];
        uint256 bal = l.token().balanceOf(a);
        if (bal == 0) return;
        amount = bound(amount, 1, bal);
        PoolKey memory key = l.poolKey();
        vm.startPrank(a);
        l.token().approve(address(router), amount);
        router.sell(key, amount);
        vm.stopPrank();
    }

    function collect() external {
        l.collectFees();
    }

    function releaseDev() external {
        l.releaseDev();
    }
}

contract InvariantTest is BaseTest {
    FairLaunch l;
    Handler handler;

    function setUp() public override {
        super.setUp();
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.maxRaise = 300 ether; // exercise oversubscription
        l = create(p);
        handler = new Handler(l, router);
        // Every run starts oversubscribed (360 HYPE against a 300 cap) so refund math is always in play.
        commitAs(l, handler.actors(0), 150 ether);
        commitAs(l, handler.actors(1), 120 ether);
        commitAs(l, handler.actors(2), 90 ether);
        targetContract(address(handler));
    }

    /// The contract always holds enough HYPE for every refund it still owes.
    function invariant_HypeSolvent() public view {
        uint256 owed = l.totalPendingHype();
        uint256 total = l.totalCommitted();
        for (uint256 i; i < handler.actorCount(); ++i) {
            address a = handler.actors(i);
            uint256 c = l.committed(a);
            if (c == 0 || l.claimed(a)) continue;
            if (l.state() == FairLaunch.State.Failed) owed += c;
            else if (l.state() == FairLaunch.State.Live) owed += SaleMath.refundFor(c, total, l.acceptedRaise());
            else owed += c; // still in sale: everything is held
        }
        assertGe(address(l).balance, owed);
    }

    /// The contract always holds enough tokens for unclaimed sale tokens plus unreleased dev tokens.
    function invariant_TokensSolvent() public view {
        if (l.state() != FairLaunch.State.Live) return;
        uint256 owed = l.config().devAllocation - l.devReleased();
        uint256 total = l.totalCommitted();
        for (uint256 i; i < handler.actorCount(); ++i) {
            address a = handler.actors(i);
            uint256 c = l.committed(a);
            if (c == 0 || l.claimed(a)) continue;
            owed += SaleMath.tokensFor(c, total, l.config().saleSupply);
        }
        assertGe(l.token().balanceOf(address(l)), owed);
    }

    /// Supply never changes and liquidity, once added, never goes away.
    function invariant_SupplyFixedAndLiquidityLocked() public view {
        assertEq(l.token().totalSupply(), 1_000_000_000 ether);
        if (l.state() == FairLaunch.State.Live) assertGt(l.liquidity(), 0);
    }

    /// Accepted raise never exceeds the cap or what was committed.
    function invariant_AcceptedWithinBounds() public view {
        if (l.state() != FairLaunch.State.Live) return;
        assertLe(l.acceptedRaise(), l.totalCommitted());
        assertLe(l.acceptedRaise(), 300 ether);
    }
}
