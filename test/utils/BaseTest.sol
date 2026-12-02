// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";

import {FeeRampHook} from "../../src/FeeRampHook.sol";
import {LaunchFactory} from "../../src/LaunchFactory.sol";
import {FairLaunch} from "../../src/FairLaunch.sol";
import {LaunchToken} from "../../src/LaunchToken.sol";
import {TestRouter} from "./TestRouter.sol";

abstract contract BaseTest is Test {
    IPoolManager internal manager;
    FeeRampHook internal hook;
    LaunchFactory internal factory;
    TestRouter internal router;

    address internal dev = makeAddr("dev");
    address internal treasury = makeAddr("treasury");
    address internal team = makeAddr("team");
    address internal constant BURN = 0x000000000000000000000000000000000000dEaD;

    uint160 internal constant HOOK_FLAGS =
        uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG);

    function setUp() public virtual {
        manager = new PoolManager(address(this));
        // The hook's address must encode exactly its permission flags in the low 14 bits.
        address hookAddr = address(HOOK_FLAGS | (uint160(0x4444) << 144));
        deployCodeTo("FeeRampHook.sol:FeeRampHook", abi.encode(manager, address(this)), hookAddr);
        hook = FeeRampHook(hookAddr);
        factory = new LaunchFactory(manager, IHooks(hookAddr));
        hook.setFactory(address(factory));
        router = new TestRouter(manager);
    }

    function defaultParams() internal view returns (LaunchFactory.LaunchParams memory p) {
        p = LaunchFactory.LaunchParams({
            name: "Fair Token",
            symbol: "FAIR",
            totalSupply: 1_000_000_000 ether,
            saleBps: 5_000,
            lpBps: 4_000,
            devBps: 1_000,
            saleStart: uint64(block.timestamp),
            saleDuration: 5 minutes,
            minRaise: 1 ether,
            maxRaise: 0,
            lpShareBps: 8_000,
            treasury: treasury,
            rampDuration: 60,
            startFee: 300_000, // 30%
            floorFee: 10_000, // 1%
            tickSpacing: 60,
            devCliff: 1 days,
            devVesting: 30 days
        });
    }

    function defaultTax() internal view returns (FairLaunch.TaxRecipient[] memory t) {
        t = new FairLaunch.TaxRecipient[](2);
        t[0] = FairLaunch.TaxRecipient({to: BURN, bps: 5_000, isTeam: false});
        t[1] = FairLaunch.TaxRecipient({to: team, bps: 5_000, isTeam: true});
    }

    function create(LaunchFactory.LaunchParams memory p) internal returns (FairLaunch l) {
        vm.prank(dev);
        l = factory.createLaunch(p, defaultTax());
    }

    function createDefault() internal returns (FairLaunch) {
        return create(defaultParams());
    }

    function commitAs(FairLaunch l, address who, uint256 amount) internal {
        vm.deal(who, who.balance + amount);
        vm.prank(who);
        l.commit{value: amount}();
    }

    function endSale(FairLaunch l) internal {
        vm.warp(l.config().saleEnd);
    }

    function endRamp(FairLaunch l) internal {
        vm.warp(l.claimsOpenAt());
    }

    function tokenOf(FairLaunch l) internal view returns (LaunchToken) {
        return l.token();
    }
}
