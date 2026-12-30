#!/bin/bash
# Robotech macOS developer preview. No signing, publishing, or install here.
set -euo pipefail
[[ "$(uname -s)" == Darwin ]] || { echo "ROBOTECH_MACOS_BUILD_REQUIRED" >&2; exit 1; }
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
node_bin="$(command -v node)"
case "$(uname -m)" in
  arm64) arch=arm64 ;;
  x86_64) arch=x64 ;;
  *) echo "Unsupported Mac architecture" >&2; exit 1 ;;
esac
[[ "$("$node_bin" -p 'process.platform+":"+process.arch')" == "darwin:$arch" ]] || { echo "Node architecture mismatch" >&2; exit 1; }
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
payload="$stage/root"
host="$payload/Library/Application Support/lOtEk/Robotech"
manifest="$payload/Library/Google/Chrome/NativeMessagingHosts"
mkdir -p "$host/apps/robotech-mcp" "$manifest" "$root/dist/installers"
install -m 755 "$node_bin" "$host/node"
for name in native-messaging.cjs native-runtime.cjs local-search.cjs capability-search.cjs; do
  install -m 644 "$root/apps/robotech-mcp/$name" "$host/apps/robotech-mcp/$name"
done
install -m 755 "$root/scripts/robotech-host-macos.sh" "$host/robotech-host"
cat > "$manifest/com.lotek.robotech.json" <<'JSON'
{"name":"com.lotek.robotech","description":"Robotech native companion (read-only developer preview)","path":"/Library/Application Support/lOtEk/Robotech/robotech-host","type":"stdio","allowed_origins":["chrome-extension://lgfkheblgemccgbiljoecfjfpcbajfkf/"]}
JSON
# Verify the staged executable, protocol framing, and permissions without installing.
"$node_bin" "$root/scripts/smoke-robotech-macos.cjs" "$host/robotech-host" "$manifest/com.lotek.robotech.json"
output="$root/dist/installers/Robotech-Setup-macos-$arch.pkg"
pkgbuild --root "$payload" --identifier systems.nowon.robotech.preview --version 0.1.0 --ownership recommended --install-location / "$output"
pkgutil --expand "$output" "$stage/expanded"
[[ -s "$stage/expanded/Payload" && -s "$stage/expanded/PackageInfo" ]]
(cd "$(dirname "$output")" && shasum -a 256 "$(basename "$output")" > "$(basename "$output").sha256")
echo "Built unsigned developer preview: $output"
