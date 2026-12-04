// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {HookMiner} from "@uniswap/v4-periphery/test/shared/HookMiner.sol";

import {FeeRampHook} from "../src/FeeRampHook.sol";
import {LaunchFactory} from "../src/LaunchFactory.sol";

/// @notice Mainnet deploy for Par: the fee-ramp hook at a mined CREATE2 address, the launch factory,
///         and the one-time link between them. Run it through script/deploy-mainnet.sh, which does a
///         dry run first and asks for confirmation before broadcasting.
///
///   DEPLOYER=0x… forge script script/Deploy.s.sol --rpc-url elysium                      # simulate
///   DEPLOYER=0x… forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account <keystore>
///
/// Env:
///   DEPLOYER       required. The address that signs. It becomes the hook's owner, whose only power is
///                  calling setFactory once, which this script does. Nothing has an owner afterwards.
///   POOL_MANAGER   optional. Defaults to Uniswap v4's PoolManager on Elysium mainnet.
///   EXPECT_CHAIN   optional. Defaults to 99901 (Elysium mainnet). The script refuses any other chain.
///   MIN_BALANCE    optional, in wei. Defaults to 0.02 HYPE, enough for the three transactions.
///
/// Writes deployments/<chainid>.json with the addresses and the block to index from.
contract Deploy is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant ELYSIUM_POOL_MANAGER = 0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1;
    uint160 constant FLAGS = uint160(Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG);

    function run() external returns (FeeRampHook hook, LaunchFactory factory) {
        address deployer = vm.envAddress("DEPLOYER");
        IPoolManager manager = IPoolManager(vm.envOr("POOL_MANAGER", ELYSIUM_POOL_MANAGER));
        uint256 expectChain = vm.envOr("EXPECT_CHAIN", uint256(99901));
        uint256 minBalance = vm.envOr("MIN_BALANCE", uint256(0.02 ether));

        // ---- preflight: wrong chain, missing infrastructure or an empty wallet stop here, before any transaction
        require(block.chainid == expectChain, "wrong chain: set EXPECT_CHAIN only if you mean it");
        require(address(manager).code.length > 0, "no PoolManager at POOL_MANAGER on this chain");
        require(CREATE2_DEPLOYER.code.length > 0, "CREATE2 deployer missing on this chain");
        require(deployer.balance >= minBalance, "deployer balance below MIN_BALANCE");
        uint256 fromBlock = block.number; // the factory lands at or after this block: safe start for the indexer

        // ---- mine the hook address: its low bits must encode exactly the three callbacks it uses
        bytes memory args = abi.encode(manager, deployer);
        (address expected, bytes32 salt) = HookMiner.find(CREATE2_DEPLOYER, FLAGS, type(FeeRampHook).creationCode, args);
        console2.log("Chain           ", block.chainid);
        console2.log("Deployer        ", deployer);
        console2.log("Balance (wei)   ", deployer.balance);
        console2.log("PoolManager     ", address(manager));
        console2.log("Hook will be at ", expected);

        vm.startBroadcast(deployer);
        if (expected.code.length > 0) {
            // Same salt, code and owner means it is our hook (a re-run, or someone replayed it for us).
            hook = FeeRampHook(expected);
            require(hook.owner() == deployer, "code at hook address has another owner");
            require(address(hook.factory()) == address(0), "hook already linked: this deploy has been done");
            console2.log("Reusing hook already at the mined address");
        } else {
            hook = new FeeRampHook{salt: salt}(manager, deployer);
            require(address(hook) == expected, "hook address mismatch");
        }
        factory = new LaunchFactory(manager, IHooks(address(hook)));
        hook.setFactory(address(factory));
        vm.stopBroadcast();

        // ---- postflight: the wiring the launches depend on
        require(address(hook.factory()) == address(factory), "hook not linked to factory");
        require(address(factory.hook()) == address(hook), "factory points at another hook");
        require(address(factory.poolManager()) == address(manager), "factory points at another PoolManager");
        require(address(hook.poolManager()) == address(manager), "hook points at another PoolManager");
        require(uint160(address(hook)) & Hooks.ALL_HOOK_MASK == FLAGS, "hook address flags wrong");

        string memory k = "deploy";
        vm.serializeUint(k, "chainId", block.chainid);
        vm.serializeUint(k, "fromBlock", fromBlock);
        vm.serializeAddress(k, "deployer", deployer);
        vm.serializeAddress(k, "poolManager", address(manager));
        vm.serializeAddress(k, "hook", address(hook));
        string memory json = vm.serializeAddress(k, "factory", address(factory));
        string memory path = string.concat(vm.projectRoot(), "/deployments/", vm.toString(block.chainid), ".json");
        vm.writeJson(json, path);

        console2.log("");
        console2.log("FeeRampHook     ", address(hook));
        console2.log("LaunchFactory   ", address(factory));
        console2.log("Index from block", fromBlock);
        console2.log("Saved           ", path);
    }
}
