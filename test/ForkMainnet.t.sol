// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";

interface IPermit2 {
    function approve(address token, address spender, uint160 amount, uint48 expiration) external;
}

import {FeeRampHook} from "../src/FeeRampHook.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";
import {FairLaunch} from "../src/FairLaunch.sol";
import {TestRouter} from "./utils/TestRouter.sol";

/// @notice Full launch lifecycle against Uniswap's real v4 PoolManager on Elysium mainnet (chain 99901),
///         on a local fork. Nothing is sent to the chain.
///
///   FORK_TESTS=true forge test --mc ForkMainnetTest -vv
///   (uses ELYSIUM_RPC_URL if set, otherwise the public endpoint; FORK_BLOCK pins a block)
///
///   PAR_FACTORY=0x… runs every test against that already-deployed factory and its hook instead of
///   fresh copies, so it checks the live deployment end to end:
///   FORK_TESTS=true PAR_FACTORY=0x758f4C1551301873130b42F13f6b1E4cA8cCd56C forge test --mc ForkMainnetTest
contract ForkMainnetTest is Test {
    using PoolIdLibrary for PoolKey;

    IPoolManager constant MANAGER = IPoolManager(0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1);
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant BURN = 0x000000000000000000000000000000000000dEaD;
    address constant UR = 0x1B341FDD55d56F8E08409A2C25DDFad93Eb03C1a; // Universal Router the app uses (VITE_ROUTER)
    address constant PERMIT2 = 0x000000000022D473030F116dDEE9F6B43aC78BA3;

    struct ExactIn {
        PoolKey poolKey;
        bool zeroForOne;
        uint128 amountIn;
        uint128 amountOutMinimum;
        bytes hookData;
    }

    struct ExactInHop {
        PoolKey poolKey;
        bool zeroForOne;
        uint128 amountIn;
        uint128 amountOutMinimum;
        uint256 maxHopSlippage;
        bytes hookData;
    }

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

        router = new TestRouter(MANAGER);
        address deployed = vm.envOr("PAR_FACTORY", address(0));
        if (deployed != address(0)) {
            factory = LaunchFactory(deployed);
            hook = FeeRampHook(address(factory.hook()));
            require(address(hook.factory()) == deployed, "PAR_FACTORY's hook is not linked to it");
            return;
        }
        address hookAddr = address(
            uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG)
                | (uint160(0x4444) << 144)
        );
        deployCodeTo("FeeRampHook.sol:FeeRampHook", abi.encode(MANAGER, address(this)), hookAddr);
        hook = FeeRampHook(hookAddr);
        factory = new LaunchFactory(MANAGER, IHooks(hookAddr));
        hook.setFactory(address(factory));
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

    /// The smallest launch the factory allows, like a first canary: 0.01 HYPE minimum, 0.03 HYPE raised.
    function test_Fork_SmallRaiseLaunchOpensAndTrades() public {
        if (!enabled) vm.skip(true);
        LaunchFactory.LaunchParams memory p = _params();
        p.minRaise = 0.01 ether;
        FairLaunch l = _createWith(p);
        _commit(l, alice, 0.01 ether);
        _commit(l, bob, 0.02 ether);
        vm.warp(l.config().saleEnd);
        l.finalize();
        assertEq(uint8(l.state()), uint8(FairLaunch.State.Live), "small pool did not open");
        assertGt(l.liquidity(), 0);
        vm.warp(l.claimsOpenAt());
        vm.prank(alice);
        l.claim();
        assertApproxEqAbs(l.token().balanceOf(alice), uint256(500_000_000 ether) / 3, 1); // one third of the sale
        vm.deal(sniper, 0.001 ether);
        vm.prank(sniper);
        assertGt(router.buy{value: 0.001 ether}(l.poolKey()), 0);
        vm.startPrank(alice);
        l.token().approve(address(router), type(uint256).max);
        assertGt(router.sell(l.poolKey(), 1_000_000 ether), 0);
        vm.stopPrank();
    }

    /// A sale that misses its minimum refunds every buyer in full and never opens a pool.
    function test_Fork_FailedSaleRefundsInFull() public {
        if (!enabled) vm.skip(true);
        LaunchFactory.LaunchParams memory p = _params();
        p.minRaise = 1 ether;
        FairLaunch l = _createWith(p);
        _commit(l, alice, 0.02 ether);
        vm.warp(l.config().saleEnd);
        l.finalize();
        assertEq(uint8(l.state()), uint8(FairLaunch.State.Failed));
        uint256 before = alice.balance;
        vm.prank(alice);
        l.claim();
        assertEq(alice.balance - before, 0.02 ether);
        assertEq(l.liquidity(), 0);
    }

    /// The website trades through Uniswap's Universal Router (V4_SWAP: SWAP_EXACT_IN_SINGLE, SETTLE_ALL,
    /// TAKE_ALL), not the test router. This buys and sells with the same encoding the app builds in
    /// app/src/chain/tx.ts, against the router deployed on Elysium, and reports which param layout it takes.
    function test_Fork_UniversalRouterBuyAndSell() public {
        if (!enabled) vm.skip(true);
        FairLaunch l = _create();
        _commit(l, alice, 1 ether);
        vm.warp(l.config().saleEnd);
        l.finalize();
        vm.warp(l.claimsOpenAt());
        PoolKey memory key = l.poolKey();

        vm.deal(sniper, 1 ether);
        bool plain = _urSwap(key, true, 0.1 ether, false);
        bool hop = _urSwap(key, true, 0.1 ether, true);
        emit log_named_string("UR buy layout", plain ? (hop ? "both" : "plain (VITE_UR_HOP_PRICE unset)") : (hop ? "with hop price (VITE_UR_HOP_PRICE=true)" : "neither"));
        assertTrue(plain || hop, "Universal Router accepted neither swap layout");
        uint256 got = l.token().balanceOf(sniper);
        assertGt(got, 0, "buy through the Universal Router returned no tokens");

        // sell half back: token -> Permit2 -> router
        vm.startPrank(sniper);
        l.token().approve(PERMIT2, type(uint256).max);
        IPermit2(PERMIT2).approve(address(l.token()), UR, type(uint160).max, uint48(block.timestamp + 30 days));
        vm.stopPrank();
        uint256 hypeBefore = sniper.balance;
        assertTrue(_urSwap(key, false, got / 2, !plain), "sell through the Universal Router failed");
        assertGt(sniper.balance, hypeBefore, "sell returned no HYPE");
    }

    function _urSwap(PoolKey memory key, bool zeroForOne, uint256 amountIn, bool withHopPrice) internal returns (bool ok) {
        // the app encodes the params as one tuple, as abi.encode of a struct does
        bytes memory swapParams = withHopPrice
            ? abi.encode(ExactInHop(key, zeroForOne, uint128(amountIn), 0, 0, ""))
            : abi.encode(ExactIn(key, zeroForOne, uint128(amountIn), 0, ""));
        address inC = zeroForOne ? _c(key.currency0) : _c(key.currency1);
        address outC = zeroForOne ? _c(key.currency1) : _c(key.currency0);
        bytes[] memory params = new bytes[](3);
        params[0] = swapParams;
        params[1] = abi.encode(inC, amountIn);
        params[2] = abi.encode(outC, uint256(0));
        bytes[] memory inputs = new bytes[](1);
        inputs[0] = abi.encode(abi.encodePacked(uint8(0x06), uint8(0x0c), uint8(0x0f)), params);
        vm.prank(sniper);
        (ok,) = UR.call{value: zeroForOne ? amountIn : 0}(
            abi.encodeWithSignature("execute(bytes,bytes[],uint256)", hex"10", inputs, block.timestamp + 600)
        );
    }

    function _c(Currency c) internal pure returns (address) {
        return Currency.unwrap(c);
    }

    function test_Fork_StrangerCannotInitializeWithHook() public {
        if (!enabled) vm.skip(true);
        FairLaunch l = _create();
        PoolKey memory key = l.poolKey();
        vm.expectRevert();
        MANAGER.initialize(key, 79228162514264337593543950336); // price 1
    }

    function _create() internal returns (FairLaunch) {
        return _createWith(_params());
    }

    function _createWith(LaunchFactory.LaunchParams memory p) internal returns (FairLaunch l) {
        FairLaunch.TaxRecipient[] memory tax = new FairLaunch.TaxRecipient[](2);
        tax[0] = FairLaunch.TaxRecipient({to: BURN, bps: 6_000, isTeam: false});
        tax[1] = FairLaunch.TaxRecipient({to: team, bps: 4_000, isTeam: true});
        vm.prank(dev);
        l = factory.createLaunch(p, tax);
    }

    function _params() internal view returns (LaunchFactory.LaunchParams memory) {
        return LaunchFactory.LaunchParams({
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
            });
    }

    function _commit(FairLaunch l, address who, uint256 amount) internal {
        vm.deal(who, amount);
        vm.prank(who);
        l.commit{value: amount}();
    }
}
