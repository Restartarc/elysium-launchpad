// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {HookMiner} from "@uniswap/v4-periphery/test/shared/HookMiner.sol";

import {FeeRampHook} from "../src/FeeRampHook.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";
import {FairLaunch} from "../src/FairLaunch.sol";
import {TestRouter} from "../test/utils/TestRouter.sol";

/// @notice Anvil-only scenario for the indexer: a dev funds three fresh wallets that buy into their own
///         launch next to two honest buyers, then one sybil sells and another moves tokens away.
///         Driven by indexer/demo/local_scenario.sh (deploy -> time travel + finalize -> trade).
contract LocalScenario is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    // anvil's well-known test keys (accounts 0-2); never use these anywhere real
    uint256 constant DEV_PK = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
    uint256 constant HONEST1_PK = 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d;
    uint256 constant HONEST2_PK = 0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a;

    function sybilKey(uint256 i) internal pure returns (uint256) {
        return uint256(keccak256(abi.encode("fairidx-sybil", i)));
    }

    function deploy() external {
        address dev = vm.addr(DEV_PK);
        // POOL_MANAGER set (e.g. on an anvil fork of Elysium mainnet) = use the real Uniswap v4 PoolManager
        address pmEnv = vm.envOr("POOL_MANAGER", address(0));
        vm.startBroadcast(DEV_PK);
        PoolManager manager = pmEnv != address(0) ? PoolManager(pmEnv) : new PoolManager(dev);
        uint160 flags = uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG);
        (, bytes32 salt) =
            HookMiner.find(CREATE2_DEPLOYER, flags, type(FeeRampHook).creationCode, abi.encode(manager, dev));
        FeeRampHook hook = new FeeRampHook{salt: salt}(manager, dev);
        LaunchFactory factory = new LaunchFactory(manager, IHooks(address(hook)));
        hook.setFactory(address(factory));
        TestRouter router = new TestRouter(manager);

        FairLaunch.TaxRecipient[] memory tax = new FairLaunch.TaxRecipient[](1);
        tax[0] = FairLaunch.TaxRecipient({to: 0x000000000000000000000000000000000000dEaD, bps: 10_000, isTeam: false});
        FairLaunch launch = factory.createLaunch(
            LaunchFactory.LaunchParams({
                name: "Sybil Test",
                symbol: "SYBIL",
                totalSupply: 1_000_000_000 ether,
                saleBps: 5_000,
                lpBps: 4_000,
                devBps: 1_000,
                saleStart: 0,
                saleDuration: 2 minutes,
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
        // the dev quietly funds three fresh wallets
        for (uint256 i; i < 3; ++i) {
            payable(vm.addr(sybilKey(i))).transfer(10 ether);
        }
        vm.stopBroadcast();

        for (uint256 i; i < 3; ++i) {
            vm.startBroadcast(sybilKey(i));
            launch.commit{value: 8 ether}();
            vm.stopBroadcast();
        }
        vm.startBroadcast(HONEST1_PK);
        launch.commit{value: 20 ether}();
        vm.stopBroadcast();
        vm.startBroadcast(HONEST2_PK);
        launch.commit{value: 20 ether}();
        vm.stopBroadcast();

        console2.log("FACTORY", address(factory));
        console2.log("LAUNCH", address(launch));
        console2.log("ROUTER", address(router));
    }

    /// After the sale ended, was finalized and the ramp passed: everyone claims, sybil 0 sells,
    /// sybil 1 moves its tokens to a fresh wallet.
    function trade(FairLaunch launch, TestRouter router) external {
        uint256[5] memory pks = [sybilKey(0), sybilKey(1), sybilKey(2), HONEST1_PK, HONEST2_PK];
        for (uint256 i; i < 5; ++i) {
            vm.startBroadcast(pks[i]);
            launch.claim();
            vm.stopBroadcast();
        }
        uint256 bal0 = launch.token().balanceOf(vm.addr(sybilKey(0)));
        vm.startBroadcast(sybilKey(0));
        launch.token().approve(address(router), bal0);
        router.sell(launch.poolKey(), bal0 / 2);
        vm.stopBroadcast();

        uint256 bal1 = launch.token().balanceOf(vm.addr(sybilKey(1)));
        vm.startBroadcast(sybilKey(1));
        launch.token().transfer(address(uint160(uint256(keccak256("fresh wallet")))), bal1);
        vm.stopBroadcast();
    }
}
