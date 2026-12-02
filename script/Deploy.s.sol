// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {HookMiner} from "@uniswap/v4-periphery/test/shared/HookMiner.sol";

import {FeeRampHook} from "../src/FeeRampHook.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";

/// @notice Deploys the hook at a mined address (CREATE2) and the factory, then links them.
///
///   forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account <keystore-name>
///
/// Defaults to Elysium mainnet's Uniswap v4 PoolManager (chain 99901), from Uniswap's deployments page.
/// Do a testnet / fork dry run first: `forge script script/Deploy.s.sol --fork-url $ELYSIUM_RPC_URL`.
contract Deploy is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant ELYSIUM_POOL_MANAGER = 0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1;

    function run() external returns (FeeRampHook hook, LaunchFactory factory) {
        IPoolManager manager = IPoolManager(vm.envOr("POOL_MANAGER", ELYSIUM_POOL_MANAGER));
        require(CREATE2_DEPLOYER.code.length > 0, "CREATE2 deployer missing on this chain");

        vm.startBroadcast();
        address owner = msg.sender;
        uint160 flags = uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG);
        bytes memory args = abi.encode(manager, owner);
        (address expected, bytes32 salt) = HookMiner.find(CREATE2_DEPLOYER, flags, type(FeeRampHook).creationCode, args);

        hook = new FeeRampHook{salt: salt}(manager, owner);
        require(address(hook) == expected, "hook address mismatch");

        factory = new LaunchFactory(manager, IHooks(address(hook)));
        hook.setFactory(address(factory));
        vm.stopBroadcast();

        console2.log("FeeRampHook   ", address(hook));
        console2.log("LaunchFactory ", address(factory));
    }
}
