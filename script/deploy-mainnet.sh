#!/usr/bin/env bash
# Par mainnet deploy. Three steps, each one explicit:
#
#   script/deploy-mainnet.sh check  <deployer-address>   simulate against Elysium mainnet; sends nothing, needs no key
#   script/deploy-mainnet.sh deploy <keystore-name>      simulate, ask you to confirm, then broadcast with your keystore
#   script/deploy-mainnet.sh env                         print the app and indexer settings from deployments/99901.json
#
# The private key never touches this script: forge reads it from your Foundry keystore and asks for its
# password. Create one with:  cast wallet import par-deployer --interactive
# ELYSIUM_RPC_URL comes from .env and is never printed (it carries your node key).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.foundry/bin:$PATH"

CHAIN_ID=99901
OUT="deployments/$CHAIN_ID.json"
[[ -f .env ]] && set -a && source .env && set +a
if [[ -z ${ELYSIUM_RPC_URL:-} ]]; then
  ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz
  echo "note: ELYSIUM_RPC_URL not set in .env; using the public RPC. A private node is steadier for the deploy." >&2
fi

die() { echo "error: $*" >&2; exit 1; }
rpc_chain() { cast chain-id --rpc-url "$ELYSIUM_RPC_URL" 2>/dev/null || die "RPC not reachable"; }

simulate() {
  local deployer=$1
  [[ $(rpc_chain) == "$CHAIN_ID" ]] || die "the RPC in .env is not Elysium mainnet ($CHAIN_ID)"
  echo "Simulating the deploy from $deployer (nothing is sent)…"
  set +e
  DEPLOYER=$deployer forge script script/Deploy.s.sol --rpc-url "$ELYSIUM_RPC_URL" 2>&1 | grep -vF "$ELYSIUM_RPC_URL"
  local status=${PIPESTATUS[0]}
  set -e
  # a simulation also writes the JSON; drop it so only a real broadcast leaves a record
  git checkout -q -- "$OUT" 2>/dev/null || rm -f "$OUT"
  [[ $status == 0 ]] || die "simulation failed (see above); nothing was sent"
}

print_env() {
  [[ -f $OUT ]] || die "$OUT not found: deploy first"
  local factory hook from
  factory=$(python3 -c "import json;print(json.load(open('$OUT'))['factory'])")
  hook=$(python3 -c "import json;print(json.load(open('$OUT'))['hook'])")
  from=$(python3 -c "import json;print(json.load(open('$OUT'))['fromBlock'])")
  cat <<EOF

Hook     $hook
Factory  $factory

App (app/.env.production, or your host's environment):
  VITE_CHAIN_ID=$CHAIN_ID
  VITE_FACTORY=$factory
  VITE_FROM_BLOCK=$from
  VITE_ROUTER=0x1B341FDD55d56F8E08409A2C25DDFad93Eb03C1a
  VITE_ROUTER_KIND=universal
  VITE_INDEXER_URL=https://<your-indexer-host>
  VITE_SOURCE_URL=<public repo URL, once public>
  VITE_X_URL=<official X account>

Indexer:
  cd indexer && python3 -m fairidx --rpc "\$ELYSIUM_RPC_URL" --factory $factory --from-block $from \\
    --explorer https://elysium.kinetiq.xyz/api --db /data/fairidx.sqlite --port 8799

Explorer:
  https://elysium.kinetiq.xyz/address/$factory
EOF
}

case "${1:-}" in
  check)
    [[ ${2:-} =~ ^0x[0-9a-fA-F]{40}$ ]] || die "usage: $0 check <deployer-address>"
    simulate "$2"
    echo; echo "Simulation passed. When ready: $0 deploy <keystore-name>"
    ;;
  deploy)
    account=${2:-}; [[ -n $account ]] || die "usage: $0 deploy <keystore-name>   (see: cast wallet list)"
    [[ -f $OUT ]] && die "$OUT already exists: Par is already deployed on mainnet. Move the file aside only if you mean to deploy a second factory."
    echo "Keystore '$account': enter its password to read the address."
    deployer=$(cast wallet address --account "$account") || die "could not read keystore '$account'"
    simulate "$deployer"
    echo
    echo "This sends 3 transactions on Elysium MAINNET from $deployer:"
    echo "  1. deploy FeeRampHook (CREATE2, mined address)   2. deploy LaunchFactory   3. hook.setFactory(factory)"
    echo "Contracts can't be changed after this. Type 'deploy mainnet' to continue:"
    read -r answer
    [[ $answer == "deploy mainnet" ]] || die "cancelled"
    set +e
    DEPLOYER=$deployer forge script script/Deploy.s.sol --rpc-url "$ELYSIUM_RPC_URL" \
      --broadcast --slow --account "$account" --sender "$deployer" 2>&1 | grep -vF "$ELYSIUM_RPC_URL"
    status=${PIPESTATUS[0]}
    set -e
    if [[ $status != 0 ]]; then
      rm -f "$OUT"
      die "broadcast failed. See broadcast/Deploy.s.sol/$CHAIN_ID/run-latest.json for what was sent; re-running is safe (an already-deployed hook is reused)."
    fi
    print_env
    echo
    echo "Next: verify the source on the explorer (optional but recommended):"
    echo "  forge verify-contract <address> <Contract> --chain $CHAIN_ID --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/"
    ;;
  env) print_env ;;
  *) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
