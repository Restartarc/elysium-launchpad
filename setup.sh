#!/usr/bin/env bash
# One-time setup: installs Foundry (if missing) and the pinned dependencies, then builds and tests.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v forge >/dev/null 2>&1 && [ ! -x "$HOME/.foundry/bin/forge" ]; then
  echo "Installing Foundry from https://foundry.paradigm.xyz ..."
  curl -L https://foundry.paradigm.xyz | bash
  "$HOME/.foundry/bin/foundryup"
fi
export PATH="$HOME/.foundry/bin:$PATH"

[ -d .git ] || git init -q
[ -d lib/forge-std ] || forge install foundry-rs/forge-std
[ -d lib/v4-periphery ] || forge install uniswap/v4-periphery

forge build --sizes
forge test -vv
