# Robotech installer builds

Unsigned developer preview for Chrome native messaging. This is a reviewed export of the read-only companion, not the lOtEk application or remote MCP server. No remote write/process capabilities, private history, or connector credentials are included. The installed companion uses a local workspace, explicit deny-by-default approval, and the official Spark—Gap extension.

macOS: build with Node 24 on a real Mac; run bash scripts/build-robotech-macos-installer.sh. Windows: run scripts/build-lotek-native-installer.ps1 on Windows with Node 24. CI produces artifacts only. Preview packages are unsigned/unnotarized: review OS warnings; do not bypass security controls. Chrome integration and actual user approval need acceptance testing on target machines.
