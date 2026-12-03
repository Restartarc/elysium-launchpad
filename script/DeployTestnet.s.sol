// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {HookMiner} from "@uniswap/v4-periphery/test/shared/HookMiner.sol";

import {FeeRampHook} from "../src/FeeRampHook.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";
import {FairLaunch} from "../src/FairLaunch.sol";

/// @notice Elysium testnet (chain 99801). Uniswap has no v4 deployment there, so this deploys a
///         PoolManager from the same v4-core source, then the hook (mined CREATE2 address), the
///         factory, and one test launch whose sale is open for SALE_MINUTES (default 30).
///
///   Dry run:  forge script script/DeployTestnet.s.sol --rpc-url elysium_testnet
///   Deploy:   forge script script/DeployTestnet.s.sol --rpc-url elysium_testnet --broadcast --account <keystore>
///
/// Set POOL_MANAGER to reuse an existing one (e.g. on a second run).
contract DeployTestnet is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant BURN = 0x000000000000000000000000000000000000dEaD;

    function run() external {
        require(block.chainid == 99801, "not Elysium testnet");
        require(CREATE2_DEPLOYER.code.length > 0, "CREATE2 deployer missing");
        uint32 saleMinutes = uint32(vm.envOr("SALE_MINUTES", uint256(30)));

        vm.startBroadcast();
        address me = msg.sender;

        IPoolManager manager = IPoolManager(vm.envOr("POOL_MANAGER", address(0)));
        if (address(manager) == address(0)) manager = new PoolManager(me);

        uint160 flags = uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG);
        bytes memory args = abi.encode(manager, me);
        (address expected, bytes32 salt) = HookMiner.find(CREATE2_DEPLOYER, flags, type(FeeRampHook).creationCode, args);
        FeeRampHook hook = new FeeRampHook{salt: salt}(manager, me);
        require(address(hook) == expected, "hook address mismatch");

        LaunchFactory factory = new LaunchFactory(manager, IHooks(address(hook)));
        hook.setFactory(address(factory));

        FairLaunch.TaxRecipient[] memory tax = new FairLaunch.TaxRecipient[](2);
        tax[0] = FairLaunch.TaxRecipient({to: BURN, bps: 6_000, isTeam: false});
        tax[1] = FairLaunch.TaxRecipient({to: me, bps: 4_000, isTeam: true});
        FairLaunch launch = factory.createLaunch(
            LaunchFactory.LaunchParams({
                name: "Testnet Fair",
                symbol: "TFAIR",
                totalSupply: 1_000_000_000 ether,
                saleBps: 5_000,
                lpBps: 4_000,
                devBps: 1_000,
                saleStart: 0,
                saleDuration: saleMinutes * 60,
                minRaise: 0.01 ether,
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
        vm.stopBroadcast();

        console2.log("PoolManager  ", address(manager));
        console2.log("FeeRampHook  ", address(hook));
        console2.log("LaunchFactory", address(factory));
        console2.log("FairLaunch   ", address(launch));
        console2.log("Token        ", address(launch.token()));
        console2.log("Sale ends    ", launch.config().saleEnd);
    }
}
