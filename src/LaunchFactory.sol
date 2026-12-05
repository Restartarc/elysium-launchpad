// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";

import {FairLaunch} from "./FairLaunch.sol";

/// @title LaunchFactory
/// @notice Creates launches and enforces the launchpad's hard bounds. The creator (msg.sender) is
///         recorded as the public dev address. Nothing here can be changed after deployment: no owner.
contract LaunchFactory {
    // ------------------------------------------------------------------ bounds (product policy)

    uint32 public constant MIN_SALE_DURATION = 60; // 1 minute
    uint32 public constant MAX_SALE_DURATION = 1 days;
    uint32 public constant MAX_SALE_START_DELAY = 7 days;
    uint32 public constant MIN_RAMP_DURATION = 60; // 1 minute (audit item I-01)
    uint32 public constant MAX_RAMP_DURATION = 1 hours;
    uint24 public constant MAX_START_FEE = 500_000; // 50%
    uint24 public constant MAX_FLOOR_FEE = 50_000; // 5% (the ongoing "tax" ceiling)
    uint16 public constant MAX_DEV_BPS = 2_000; // 20% of supply
    uint16 public constant MIN_LP_SHARE_BPS = 5_000; // at least half the raise goes into locked liquidity
    uint128 public constant MIN_RAISE_FLOOR = 0.01 ether; // 0.01 HYPE: avoids dust pools
    uint256 public constant MIN_SUPPLY = 1e18;
    uint256 public constant MAX_SUPPLY = 1e33; // keeps all mulDiv paths far from overflow
    uint32 public constant MAX_DEV_VESTING = 4 * 365 days;
    uint256 public constant MAX_TAX_RECIPIENTS = 4;

    // ------------------------------------------------------------------ state

    IPoolManager public immutable poolManager;
    IHooks public immutable hook;

    mapping(address => bool) public isLaunch;
    address[] public launches;

    struct LaunchParams {
        string name;
        string symbol;
        uint256 totalSupply;
        uint16 saleBps; // share of supply sold in the batch sale
        uint16 lpBps; // share of supply reserved to pair with the raise (unused part is burned)
        uint16 devBps; // share of supply vested to the creator
        uint64 saleStart; // 0 or past = now
        uint32 saleDuration;
        uint128 minRaise;
        uint128 maxRaise; // 0 = uncapped
        uint16 lpShareBps; // share of the accepted raise paired into the pool
        address treasury; // receives the rest of the raise (required if lpShareBps < 100%)
        uint32 rampDuration;
        uint24 startFee;
        uint24 floorFee;
        int24 tickSpacing;
        uint32 devCliff;
        uint32 devVesting;
    }

    event LaunchCreated(
        address indexed launch,
        address indexed token,
        address indexed dev,
        uint64 saleStart,
        uint64 saleEnd,
        uint16 devBps,
        uint16 teamTaxBps,
        uint24 floorFee
    );

    /// @notice Token metadata (name/description/image/socials) as a URI, usually a `data:application/json`
    ///         URI with a small inline WebP. Emitted once at creation and never stored or changeable,
    ///         so a creator can't swap the image after people buy.
    event LaunchMetadata(address indexed launch, string uri);

    uint256 public constant MAX_METADATA_BYTES = 48_000;

    error InvalidParams(string reason);

    constructor(IPoolManager poolManager_, IHooks hook_) {
        poolManager = poolManager_;
        hook = hook_;
    }

    function launchCount() external view returns (uint256) {
        return launches.length;
    }

    function createLaunch(LaunchParams calldata p, FairLaunch.TaxRecipient[] calldata tax)
        external
        returns (FairLaunch launch)
    {
        return _create(p, tax);
    }

    /// @notice Same as createLaunch, plus a one-time metadata event (see LaunchMetadata).
    function createLaunch(LaunchParams calldata p, FairLaunch.TaxRecipient[] calldata tax, string calldata metadataURI)
        external
        returns (FairLaunch launch)
    {
        if (bytes(metadataURI).length > MAX_METADATA_BYTES) revert InvalidParams("metadata");
        launch = _create(p, tax);
        emit LaunchMetadata(address(launch), metadataURI);
    }

    function _create(LaunchParams calldata p, FairLaunch.TaxRecipient[] calldata tax) internal returns (FairLaunch launch) {
        uint16 teamTaxBps = _validate(p, tax);
        FairLaunch.Config memory c = _config(p);

        launch = new FairLaunch(poolManager, hook, c, tax, p.name, p.symbol);
        isLaunch[address(launch)] = true;
        launches.push(address(launch));
        _emitCreated(launch, c, p.devBps, teamTaxBps);
    }

    function _config(LaunchParams calldata p) internal view returns (FairLaunch.Config memory c) {
        uint64 start = p.saleStart > block.timestamp ? p.saleStart : uint64(block.timestamp);
        c.dev = msg.sender;
        c.treasury = p.treasury == address(0) ? msg.sender : p.treasury;
        c.saleStart = start;
        c.saleEnd = start + p.saleDuration;
        c.minRaise = p.minRaise;
        c.maxRaise = p.maxRaise;
        c.saleSupply = p.totalSupply * p.saleBps / 10_000;
        c.devAllocation = p.totalSupply * p.devBps / 10_000;
        c.lpReserve = p.totalSupply - c.saleSupply - c.devAllocation; // takes rounding dust
        c.lpShareBps = p.lpShareBps;
        c.rampDuration = p.rampDuration;
        c.startFee = p.startFee;
        c.floorFee = p.floorFee;
        c.tickSpacing = p.tickSpacing;
        c.devCliff = p.devCliff;
        c.devVesting = p.devVesting;
    }

    function _emitCreated(FairLaunch launch, FairLaunch.Config memory c, uint16 devBps, uint16 teamTaxBps) internal {
        emit LaunchCreated(
            address(launch), address(launch.token()), c.dev, c.saleStart, c.saleEnd, devBps, teamTaxBps, c.floorFee
        );
    }

    function _validate(LaunchParams calldata p, FairLaunch.TaxRecipient[] calldata tax)
        internal
        view
        returns (uint16 teamTaxBps)
    {
        if (bytes(p.name).length == 0 || bytes(p.symbol).length == 0) revert InvalidParams("name");
        if (p.totalSupply < MIN_SUPPLY || p.totalSupply > MAX_SUPPLY) revert InvalidParams("supply");
        if (uint256(p.saleBps) + p.lpBps + p.devBps != 10_000) revert InvalidParams("supply split");
        if (p.saleBps == 0 || p.lpBps == 0) revert InvalidParams("sale/lp share");
        if (p.devBps > MAX_DEV_BPS) revert InvalidParams("dev share");
        if (p.saleStart > block.timestamp + MAX_SALE_START_DELAY) revert InvalidParams("start");
        if (p.saleDuration < MIN_SALE_DURATION || p.saleDuration > MAX_SALE_DURATION) revert InvalidParams("duration");
        if (p.minRaise < MIN_RAISE_FLOOR) revert InvalidParams("min raise");
        if (p.maxRaise != 0 && p.maxRaise < p.minRaise) revert InvalidParams("max raise");
        if (p.lpShareBps < MIN_LP_SHARE_BPS || p.lpShareBps > 10_000) revert InvalidParams("lp share");
        // The pool's token reserve must be able to pair lpShareBps of the raise at the clearing price.
        // Otherwise SaleMath.liquidityAmounts caps the tokens, pairs less HYPE, and the rest of the
        // raise goes to the treasury instead of locked liquidity (audit finding F-01).
        if (uint256(p.lpBps) * 10_000 < uint256(p.saleBps) * p.lpShareBps) revert InvalidParams("lp reserve too small");
        // A zero ramp would open claims and third-party liquidity in the same block the pool opens,
        // while that block still charges startFee, so a just-in-time LP could take the snipers' fees
        // (audit item I-01). A minimum keeps the opening block inside the ramp.
        if (p.rampDuration < MIN_RAMP_DURATION || p.rampDuration > MAX_RAMP_DURATION) revert InvalidParams("ramp");
        if (p.startFee > MAX_START_FEE || p.floorFee > MAX_FLOOR_FEE || p.floorFee > p.startFee) {
            revert InvalidParams("fees");
        }
        if (p.tickSpacing < TickMath.MIN_TICK_SPACING || p.tickSpacing > TickMath.MAX_TICK_SPACING) {
            revert InvalidParams("tick spacing");
        }
        if (p.devVesting > MAX_DEV_VESTING || p.devCliff > MAX_DEV_VESTING) revert InvalidParams("vesting");

        if (tax.length == 0 || tax.length > MAX_TAX_RECIPIENTS) revert InvalidParams("tax recipients");
        uint256 sum;
        for (uint256 i; i < tax.length; ++i) {
            if (tax[i].to == address(0)) revert InvalidParams("tax recipient");
            // The creator can't route tax to their own wallet or treasury without the team badge.
            bool ownAddress = tax[i].to == msg.sender || (p.treasury != address(0) && tax[i].to == p.treasury);
            if (ownAddress && !tax[i].isTeam) revert InvalidParams("team tax must be labelled");
            sum += tax[i].bps;
            if (tax[i].isTeam) teamTaxBps += tax[i].bps;
        }
        if (sum != 10_000) revert InvalidParams("tax bps");
    }
}
