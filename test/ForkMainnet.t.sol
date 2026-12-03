// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";

import {FeeRampHook} from "../src/FeeRampHook.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";
import {FairLaunch} from "../src/FairLaunch.sol";
import {TestRouter} from "./utils/TestRouter.sol";

/// @notice Full launch lifecycle against Uniswap's real v4 PoolManager on Elysium mainnet (chain 99901),
///         on a local fork. Nothing is sent to the chain.
///
///   FORK_TESTS=true forge test --mc ForkMainnetTest -vv
///   (uses ELYSIUM_RPC_URL if set, otherwise the public endpoint; FORK_BLOCK pins a block)
contract ForkMainnetTest is Test {
    using PoolIdLibrary for PoolKey;

    IPoolManager constant MANAGER = IPoolManager(0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1);
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant BURN = 0x000000000000000000000000000000000000dEaD;

    FeeRampHook hook;
    LaunchFactory factory;
    TestRouter router;
    bool enabled;

    address dev = makeAddr("dev");
    address team = makeAddr("team");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address sniper = makeAddr("sniper");

    function setUp() public {
        enabled = vm.envOr("FORK_TESTS", false);
        if (!enabled) return;
        string memory rpc = vm.envOr("ELYSIUM_RPC_URL", string("https://rpc.elysium.kinetiq.xyz"));
        uint256 forkBlock = vm.envOr("FORK_BLOCK", uint256(0));
        if (forkBlock == 0) vm.createSelectFork(rpc);
        else vm.createSelectFork(rpc, forkBlock);
        require(block.chainid == 99901, "not Elysium mainnet");

        address hookAddr = address(
            uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG)
                | (uint160(0x4444) << 144)
        );
        deployCodeTo("FeeRampHook.sol:FeeRampHook", abi.encode(MANAGER, address(this)), hookAddr);
        hook = FeeRampHook(hookAddr);
        factory = new LaunchFactory(MANAGER, IHooks(hookAddr));
        hook.setFactory(address(factory));
        router = new TestRouter(MANAGER);
    }

    function test_Fork_ChainHasWhatDeployNeeds() public {
        if (!enabled) vm.skip(true);
        assertGt(address(MANAGER).code.length, 0, "PoolManager missing");
        assertGt(CREATE2_DEPLOYER.code.length, 0, "CREATE2 deployer missing");
    }

    function test_Fork_FullLifecycleOnRealPoolManager() public {
        if (!enabled) vm.skip(true);
        FairLaunch l = _create();

        // sale
        _commit(l, alice, 40 ether);
        _commit(l, bob, 60 ether);
        vm.warp(l.config().saleEnd);
        l.finalize();
        assertEq(uint8(l.state()), uint8(FairLaunch.State.Live), "pool did not open on real PoolManager");
        assertGt(l.liquidity(), 0);

        // pool opened at the clearing price: 500M tokens / 100 HYPE = 5e6 tokens per HYPE
        PoolKey memory key = l.poolKey();
        (uint160 sqrtP,,,) = StateLibrary.getSlot0(MANAGER, key.toId());
        assertApproxEqRel((uint256(sqrtP) * uint256(sqrtP) >> 96) >> 96, 5e6, 1e12);

        // the real PoolManager honours the hook's dynamic fee: a buy at open gets ~30% less than after the ramp
        vm.deal(sniper, 2 ether);
        uint256 snap = vm.snapshotState();
        vm.prank(sniper);
        uint256 atOpen = router.buy{value: 1 ether}(key);
        vm.revertToState(snap);
        vm.warp(l.claimsOpenAt());
        vm.prank(sniper);
        uint256 afterRamp = router.buy{value: 1 ether}(key);
        assertLt(atOpen, afterRamp * 72 / 100);
        assertGt(atOpen, afterRamp * 69 / 100);

        // claims, uniform price
        vm.prank(alice);
        l.claim();
        vm.prank(bob);
        l.claim();
        assertEq(l.token().balanceOf(alice), 200_000_000 ether);
        assertEq(l.token().balanceOf(bob), 300_000_000 ether);

        // sell back through the real pool, then collect fees for the tax table
        vm.startPrank(alice);
        l.token().approve(address(router), type(uint256).max);
        router.sell(key, 10_000_000 ether);
        vm.stopPrank();
        (uint256 hypeFees, uint256 tokenFees) = l.collectFees();
        assertGt(hypeFees, 0);
        assertGt(tokenFees, 0);
        assertApproxEqAbs(team.balance, hypeFees * 4_000 / 10_000, 2);
    }

    function test_Fork_StrangerCannotInitializeWithHook() public {
        if (!enabled) vm.skip(true);
        FairLaunch l = _create();
        PoolKey memory key = l.poolKey();
        vm.expectRevert();
        MANAGER.initialize(key, 79228162514264337593543950336); // price 1
    }

    function _create() internal returns (FairLaunch l) {
        FairLaunch.TaxRecipient[] memory tax = new FairLaunch.TaxRecipient[](2);
        tax[0] = FairLaunch.TaxRecipient({to: BURN, bps: 6_000, isTeam: false});
        tax[1] = FairLaunch.TaxRecipient({to: team, bps: 4_000, isTeam: true});
        vm.prank(dev);
        l = factory.createLaunch(
            LaunchFactory.LaunchParams({
                name: "Fork Fair",
                symbol: "FFAIR",
                totalSupply: 1_000_000_000 ether,
                saleBps: 5_000,
                lpBps: 4_000,
                devBps: 1_000,
                saleStart: 0,
                saleDuration: 5 minutes,
                minRaise: 1 ether,
                maxRaise: 0,
                lpShareBps: 8_000,
                treasury: dev,
                rampDuration: 60,
                startFee: 300_000,
                floorFee: 10_000,
                tickSpacing: 60,
                devCliff: 1 days,
                devVesting: 30 days
            }),
            tax
        );
    }

    function _commit(FairLaunch l, address who, uint256 amount) internal {
        vm.deal(who, amount);
        vm.prank(who);
        l.commit{value: amount}();
    }
}
