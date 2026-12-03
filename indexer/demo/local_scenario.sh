#!/usr/bin/env bash
# End-to-end indexer check on anvil. Requires anvil running on 127.0.0.1:8545 (fresh state).
#   anvil &   then   indexer/demo/local_scenario.sh
# Prints the factory/launch/router addresses and the indexer's summary for the launch.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="$HOME/.foundry/bin:$PATH"
RPC=http://127.0.0.1:8545
DEV_PK=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80  # anvil account 0 (public test key)

out=$(forge script script/LocalScenario.s.sol --sig "deploy()" --rpc-url $RPC --broadcast --slow 2>&1) || { echo "$out"; exit 1; }
FACTORY=$(echo "$out" | awk '/FACTORY/ {print $2; exit}')
LAUNCH=$(echo "$out" | awk '/LAUNCH/ {print $2; exit}')
ROUTER=$(echo "$out" | awk '/ROUTER/ {print $2; exit}')
echo "factory=$FACTORY launch=$LAUNCH router=$ROUTER"

cast rpc --rpc-url $RPC evm_increaseTime 130 >/dev/null && cast rpc --rpc-url $RPC evm_mine >/dev/null
cast send --rpc-url $RPC --private-key $DEV_PK "$LAUNCH" "finalize()" >/dev/null
cast rpc --rpc-url $RPC evm_increaseTime 70 >/dev/null && cast rpc --rpc-url $RPC evm_mine >/dev/null

forge script script/LocalScenario.s.sol --sig "trade(address,address)" "$LAUNCH" "$ROUTER" \
  --rpc-url $RPC --broadcast --slow >/dev/null

echo "export FACTORY=$FACTORY LAUNCH=$LAUNCH ROUTER=$ROUTER" > indexer/demo/.last_scenario
cd indexer && rm -f /tmp/fairidx-demo.sqlite
python3 -m fairidx --rpc $RPC --factory "$FACTORY" --from-block 0 --scan-funding --db /tmp/fairidx-demo.sqlite --once
