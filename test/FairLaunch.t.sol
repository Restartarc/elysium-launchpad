// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";

import {Vm} from "forge-std/Vm.sol";
import {BaseTest} from "./utils/BaseTest.sol";
import {FairLaunch} from "../src/FairLaunch.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";
import {LaunchToken} from "../src/LaunchToken.sol";

contract FairLaunchTest is BaseTest {
    using PoolIdLibrary for PoolKey;

    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");

    // ------------------------------------------------------------------ sale & settlement

    function test_HappyPath_UniformPriceAndLockedPool() public {
        FairLaunch l = createDefault();
        LaunchToken t = l.token();
        commitAs(l, alice, 1 ether);
        commitAs(l, bob, 3 ether);
        commitAs(l, carol, 6 ether);

        endSale(l);
        uint256 treasuryBefore = treasury.balance;
        l.finalize();

        assertEq(uint8(l.state()), uint8(FairLaunch.State.Live));
        assertEq(l.acceptedRaise(), 10 ether);
        assertGt(l.liquidity(), 0);
        // 80% of the raise into the pool, the rest (plus rounding) to the treasury
        assertApproxEqAbs(treasury.balance - treasuryBefore, 2 ether, 1e6);

        // Pool opened at the clearing price: 500M tokens / 10 HYPE = 5e7 tokens per HYPE
        (uint160 sqrtP,,,) = StateLibrary.getSlot0(manager, l.poolKey().toId());
        uint256 priceX96 = uint256(sqrtP) * uint256(sqrtP) >> 96; // tokens per HYPE * 2^96
        assertApproxEqRel(priceX96 >> 96, 5e7, 1e12); // within 1e-6

        endRamp(l);
        for (uint256 i; i < 3; ++i) {
            address u = [alice, bob, carol][i];
            vm.prank(u);
            l.claim();
        }
        // Everyone paid the same price: tokens / HYPE committed is identical
        assertEq(t.balanceOf(alice), 50_000_000 ether);
        assertEq(t.balanceOf(bob), 150_000_000 ether);
        assertEq(t.balanceOf(carol), 300_000_000 ether);
    }

    function test_ClaimsLockedUntilRampEnds() public {
        FairLaunch l = createDefault();
        commitAs(l, alice, 2 ether);
        endSale(l);
        l.finalize();

        vm.prank(alice);
        vm.expectRevert(FairLaunch.ClaimsNotOpen.selector);
        l.claim();

        endRamp(l);
        vm.prank(alice);
        l.claim();
        vm.prank(alice);
        vm.expectRevert(FairLaunch.NothingToClaim.selector);
        l.claim();
    }

    function test_CommitOutsideWindowReverts() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.saleStart = uint64(block.timestamp + 1 hours);
        FairLaunch l = create(p);

        vm.deal(alice, 1 ether);
        vm.prank(alice);
        vm.expectRevert(FairLaunch.SaleNotOpen.selector);
        l.commit{value: 1 ether}();

        vm.warp(l.config().saleEnd);
        vm.prank(alice);
        vm.expectRevert(FairLaunch.SaleNotOpen.selector);
        l.commit{value: 1 ether}();
    }

    function test_FinalizeBeforeEndReverts() public {
        FairLaunch l = createDefault();
        commitAs(l, alice, 2 ether);
        vm.expectRevert(FairLaunch.SaleNotOver.selector);
        l.finalize();
    }

    function test_Oversubscribed_ProRataRefunds() public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        p.maxRaise = 5 ether;
        FairLaunch l = create(p);
        commitAs(l, alice, 2 ether);
        commitAs(l, bob, 8 ether);
        endSale(l);
        l.finalize();
        assertEq(l.acceptedRaise(), 5 ether);

        endRamp(l);
        vm.prank(alice);
        l.claim();
        vm.prank(bob);
        l.claim();

        // Each keeps 50% of their commitment (5 of 10 accepted), refunded the rest
        assertApproxEqAbs(alice.balance, 1 ether, 1);
        assertApproxEqAbs(bob.balance, 4 ether, 1);
        assertEq(l.token().balanceOf(alice), 100_000_000 ether);
        assertEq(l.token().balanceOf(bob), 400_000_000 ether);
        assertLe(address(l).balance, 2); // only rounding dust left
    }

    function test_FailedSale_FullRefundsAndSupplyBurned() public {
        FairLaunch l = createDefault(); // minRaise = 1 HYPE
        commitAs(l, alice, 0.4 ether);
        commitAs(l, bob, 0.5 ether);
        endSale(l);
        l.finalize();

        assertEq(uint8(l.state()), uint8(FairLaunch.State.Failed));
        assertEq(l.token().balanceOf(BURN), l.token().totalSupply());
        vm.prank(alice);
        l.claim();
        vm.prank(bob);
        l.claim();
        assertEq(alice.balance, 0.4 ether);
        assertEq(bob.balance, 0.5 ether);
        assertEq(address(l).balance, 0);
    }

    // ------------------------------------------------------------------ hook: fee ramp, init guard, liquidity guard

    function test_FeeRamp_DecaysLinearlyToFloor() public {
        FairLaunch l = createDefault();
        commitAs(l, alice, 2 ether);
        endSale(l);
        l.finalize();
        PoolId id = l.poolKey().toId();

        assertEq(hook.currentFee(id), 300_000);
        vm.warp(vm.getBlockTimestamp() + 30);
        assertEq(hook.currentFee(id), 155_000); // halfway between 30% and 1%
        vm.warp(vm.getBlockTimestamp() + 30);
        assertEq(hook.currentFee(id), 10_000);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        assertEq(hook.currentFee(id), 10_000);
    }

    function test_BuyingAtOpenPaysTheRamp() public {
        FairLaunch l = createDefault();
        commitAs(l, alice, 100 ether);
        endSale(l);
        l.finalize();
        PoolKey memory key = l.poolKey();

        address sniper = makeAddr("sniper");
        vm.deal(sniper, 2 ether);
        uint256 snap = vm.snapshotState();
        vm.prank(sniper);
        uint256 atOpen = router.buy{value: 1 ether}(key);
        vm.revertToState(snap);

        endRamp(l);
        vm.prank(sniper);
        uint256 afterRamp = router.buy{value: 1 ether}(key);

        // 30% fee at open vs 1% after the ramp
        assertLt(atOpen, afterRamp * 72 / 100);
        assertGt(atOpen, afterRamp * 69 / 100);
    }

    function test_OnlyRegisteredLaunchCanInitializeWithHook() public {
        FairLaunch l = createDefault();
        PoolKey memory key = l.poolKey(); // valid key, but initialized by a stranger
        vm.expectRevert();
        manager.initialize(key, TickMath.getSqrtPriceAtTick(0));
    }

    function test_ThirdPartyLiquidityBlockedDuringRamp() public {
        FairLaunch l = createDefault();
        commitAs(l, alice, 10 ether);
        endSale(l);
        l.finalize();
        PoolKey memory key = l.poolKey();
        (int24 lower, int24 upper) = l.fullRange();

        address lp = makeAddr("lp");
        vm.deal(lp, 10 ether);
        vm.startPrank(lp);
        router.buy{value: 1 ether}(key);
        l.token().approve(address(router), type(uint256).max);
        vm.expectRevert();
        router.addLiquidity{value: 1 ether}(key, lower, upper, 1e15);

        vm.warp(l.claimsOpenAt());
        router.addLiquidity{value: 1 ether}(key, lower, upper, 1e15); // allowed after the ramp
        vm.stopPrank();
    }

    // ------------------------------------------------------------------ fees & dev allocation

    function test_CollectFees_SplitsByTaxTable() public {
        FairLaunch l = createDefault();
        commitAs(l, alice, 50 ether);
        endSale(l);
        l.finalize();
        endRamp(l);
        PoolKey memory key = l.poolKey();

        address trader = makeAddr("trader");
        vm.deal(trader, 20 ether);
        vm.startPrank(trader);
        uint256 got = router.buy{value: 10 ether}(key);
        l.token().approve(address(router), type(uint256).max);
        router.sell(key, got / 2);
        vm.stopPrank();

        uint256 burnBefore = l.token().balanceOf(BURN);
        uint256 burnHypeBefore = BURN.balance;
        (uint256 hypeFees, uint256 tokenFees) = l.collectFees();
        assertGt(hypeFees, 0);
        assertGt(tokenFees, 0);
        // 1% floor fee on a 10 HYPE buy is ~0.1 HYPE
        assertApproxEqRel(hypeFees, 0.1 ether, 0.01e18);
        assertApproxEqAbs(team.balance, hypeFees / 2, 1);
        assertApproxEqAbs(l.token().balanceOf(team), tokenFees / 2, 1);
        assertApproxEqAbs(l.token().balanceOf(BURN) - burnBefore, tokenFees / 2, 1);
        assertEq(BURN.balance - burnHypeBefore + team.balance, hypeFees); // every wei paid out
        assertEq(l.totalPendingHype(), 0);
    }

    function test_GasBurningRecipientCannotBlockFees() public {
        GasBurner burner = new GasBurner();
        FairLaunch.TaxRecipient[] memory t = new FairLaunch.TaxRecipient[](2);
        t[0] = FairLaunch.TaxRecipient({to: address(burner), bps: 5_000, isTeam: false});
        t[1] = FairLaunch.TaxRecipient({to: team, bps: 5_000, isTeam: true});
        vm.prank(dev);
        FairLaunch l = factory.createLaunch(defaultParams(), t);
        commitAs(l, alice, 50 ether);
        endSale(l);
        l.finalize();
        endRamp(l);

        address trader = makeAddr("trader");
        vm.deal(trader, 10 ether);
        vm.prank(trader);
        router.buy{value: 10 ether}(l.poolKey());

        uint256 gasBefore = gasleft();
        (uint256 hypeFees,) = l.collectFees(); // must not revert...
        assertLt(gasBefore - gasleft(), 1_000_000); // ...and must stay cheap (uncapped, the burner eats ~29M)
        assertApproxEqAbs(team.balance, hypeFees / 2, 1);
        assertApproxEqAbs(l.pendingHype(address(burner)), hypeFees / 2, 1);
        assertEq(l.totalPendingHype(), l.pendingHype(address(burner)));
    }

    function test_DevVesting() public {
        FairLaunch l = createDefault();
        commitAs(l, alice, 5 ether);
        endSale(l);
        l.finalize();
        uint256 alloc = l.config().devAllocation;

        vm.warp(l.claimsOpenAt() + 1 days - 1);
        vm.expectRevert(FairLaunch.NothingToClaim.selector);
        l.releaseDev();

        vm.warp(l.claimsOpenAt() + 1 days + 15 days);
        l.releaseDev();
        assertEq(l.token().balanceOf(dev), alloc / 2);

        vm.warp(l.claimsOpenAt() + 1 days + 60 days);
        l.releaseDev();
        assertEq(l.token().balanceOf(dev), alloc);
    }

    function test_FairnessCard() public {
        FairLaunch l = createDefault();
        FairLaunch.Card memory c = l.fairnessCard();
        assertEq(c.dev, dev);
        assertEq(c.devShareBps, 1_000);
        assertEq(c.saleShareBps, 5_000);
        assertEq(c.lpShareOfSupplyBps, 4_000);
        assertEq(c.raiseToPoolBps, 8_000);
        assertEq(c.teamTaxBps, 5_000);
        assertEq(c.floorFee, 10_000);
        assertEq(c.rampDuration, 60);
    }

    // ------------------------------------------------------------------ factory bounds

    function test_Factory_RejectsBadParams() public {
        LaunchFactory.LaunchParams memory p;

        p = defaultParams();
        p.devBps = 2_500;
        p.saleBps = 3_500;
        _expectInvalid(p);

        p = defaultParams();
        p.floorFee = 60_000; // > 5%
        p.startFee = 300_000;
        _expectInvalid(p);

        p = defaultParams();
        p.rampDuration = 2 hours;
        _expectInvalid(p);

        p = defaultParams();
        p.lpShareBps = 4_000;
        _expectInvalid(p);

        p = defaultParams();
        p.saleDuration = 10;
        _expectInvalid(p);

        p = defaultParams();
        p.minRaise = 0;
        _expectInvalid(p);
    }

    function test_Factory_TeamTaxMustBeLabelled() public {
        FairLaunch.TaxRecipient[] memory t = new FairLaunch.TaxRecipient[](1);
        t[0] = FairLaunch.TaxRecipient({to: dev, bps: 10_000, isTeam: false});
        vm.prank(dev);
        vm.expectRevert(abi.encodeWithSelector(LaunchFactory.InvalidParams.selector, "team tax must be labelled"));
        factory.createLaunch(defaultParams(), t);
    }

    event LaunchMetadata(address indexed launch, string uri);

    function test_Factory_EmitsMetadataOnce() public {
        string memory uri = 'data:application/json,{"name":"Fair Token","image":"data:image/webp;base64,AAAA"}';
        vm.recordLogs();
        vm.prank(dev);
        FairLaunch l = factory.createLaunch(defaultParams(), defaultTax(), uri);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32 topic = keccak256("LaunchMetadata(address,string)");
        uint256 found;
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].topics[0] == topic) {
                ++found;
                assertEq(address(uint160(uint256(logs[i].topics[1]))), address(l));
                assertEq(abi.decode(logs[i].data, (string)), uri);
            }
        }
        assertEq(found, 1);
    }

    function test_Factory_RejectsOversizedMetadata() public {
        bytes memory big = new bytes(48_001);
        vm.prank(dev);
        vm.expectRevert(abi.encodeWithSelector(LaunchFactory.InvalidParams.selector, "metadata"));
        factory.createLaunch(defaultParams(), defaultTax(), string(big));
    }

    function _expectInvalid(LaunchFactory.LaunchParams memory p) internal {
        FairLaunch.TaxRecipient[] memory t = defaultTax();
        vm.prank(dev);
        vm.expectRevert();
        factory.createLaunch(p, t);
    }

    // ------------------------------------------------------------------ fuzz: settlement is solvent and uniform

    function testFuzz_SettlementSolventAndUniform(uint96[5] memory amounts, uint128 maxRaiseSeed) public {
        LaunchFactory.LaunchParams memory p = defaultParams();
        uint256 total;
        for (uint256 i; i < 5; ++i) {
            amounts[i] = uint96(bound(amounts[i], 0.01 ether, 10_000 ether));
            total += amounts[i];
        }
        // half the runs oversubscribed
        if (maxRaiseSeed % 2 == 0 && total >= p.minRaise) p.maxRaise = uint128(bound(maxRaiseSeed, p.minRaise, total));
        FairLaunch l = create(p);

        address[5] memory users;
        for (uint256 i; i < 5; ++i) {
            users[i] = address(uint160(0x1000 + i));
            commitAs(l, users[i], amounts[i]);
        }
        endSale(l);
        l.finalize();
        if (l.state() == FairLaunch.State.Failed) return; // pool could not open: refunds path, covered elsewhere

        endRamp(l);
        uint256 saleSupply = l.config().saleSupply;
        uint256 accepted = l.acceptedRaise();
        uint256 tokensOut;
        for (uint256 i; i < 5; ++i) {
            vm.prank(users[i]);
            l.claim(); // must never revert: the contract always holds enough
            uint256 tok = l.token().balanceOf(users[i]);
            uint256 paid = amounts[i] - users[i].balance;
            tokensOut += tok;
            // uniform price: tok / paid == saleSupply / accepted, up to rounding
            assertApproxEqRel(tok * accepted, paid * saleSupply, 1e12);
        }
        assertLe(tokensOut, saleSupply);
        assertLe(address(l).balance, 5); // at most 1 wei rounding dust per claimer
    }
}

/// @dev Burns every unit of gas it is sent with, to try to make payouts revert.
contract GasBurner {
    receive() external payable {
        while (true) {}
    }
}
