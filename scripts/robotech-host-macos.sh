#!/bin/bash
# Launched by Chrome as the signed-in user, not by the system installer.
set -euo pipefail
umask 077
[[ -n "${HOME:-}" && "$HOME" = /* && "$(id -u)" != 0 ]] || exit 1
root="$(cd "$(dirname "$0")" && pwd)"
workspace="$HOME/Library/Application Support/lOtEk/Robotech/workspace"
mkdir -p "$workspace"
[[ ! -L "$workspace" ]] || exit 1
export LOTEK_ROBOTECH_WORKSPACE="$workspace"
exec "$root/node" "$root/apps/robotech-mcp/native-messaging.cjs"
