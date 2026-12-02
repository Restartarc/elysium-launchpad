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

/// @notice Local demo on anvil: deploys a PoolManager, the hook and factory, creates one launch and
///         commits to it. Then advance time and finalize with cast (see README "Local demo").
///
///   anvil
///   forge script script/LocalDemo.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
///     --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
contract LocalDemo is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;

    function run() external {
        vm.startBroadcast();
        address me = msg.sender;
        PoolManager manager = new PoolManager(me);

        uint160 flags = uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG);
        bytes memory args = abi.encode(manager, me);
        (, bytes32 salt) = HookMiner.find(CREATE2_DEPLOYER, flags, type(FeeRampHook).creationCode, args);
        FeeRampHook hook = new FeeRampHook{salt: salt}(manager, me);
        LaunchFactory factory = new LaunchFactory(manager, IHooks(address(hook)));
        hook.setFactory(address(factory));

        FairLaunch.TaxRecipient[] memory tax = new FairLaunch.TaxRecipient[](2);
        tax[0] = FairLaunch.TaxRecipient({to: 0x000000000000000000000000000000000000dEaD, bps: 6_000, isTeam: false});
        tax[1] = FairLaunch.TaxRecipient({to: me, bps: 4_000, isTeam: true});

        FairLaunch launch = factory.createLaunch(
            LaunchFactory.LaunchParams({
                name: "Local Fair",
                symbol: "LFAIR",
                totalSupply: 1_000_000_000 ether,
                saleBps: 5_000,
                lpBps: 4_000,
                devBps: 1_000,
                saleStart: 0,
                saleDuration: 2 minutes,
                minRaise: 1 ether,
                maxRaise: 0,
                lpShareBps: 8_000,
                treasury: me,
                rampDuration: 300,
                startFee: 300_000,
                floorFee: 10_000,
                tickSpacing: 60,
                devCliff: 1 days,
                devVesting: 30 days
            }),
            tax
        );
        launch.commit{value: 25 ether}();
        vm.stopBroadcast();

        console2.log("PoolManager ", address(manager));
        console2.log("FeeRampHook ", address(hook));
        console2.log("Factory     ", address(factory));
        console2.log("FairLaunch  ", address(launch));
    }
}
