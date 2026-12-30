param([string]$NodePath = "C:\Program Files\nodejs\node.exe")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (!(Test-Path $NodePath) -or !(Test-Path $csc)) { throw "Node and .NET Framework compiler required on build machine" }
$stage = Join-Path ([IO.Path]::GetTempPath()) ("lotek-" + [guid]::NewGuid())
$out = Join-Path $root "dist\installers"
New-Item -ItemType Directory -Force -Path $stage,$out,(Join-Path $stage "apps\robotech-mcp") | Out-Null
try {
 Copy-Item $NodePath (Join-Path $stage "node.exe")
 foreach ($name in @("native-messaging.cjs","native-runtime.cjs","local-search.cjs","capability-search.cjs")) {
  Copy-Item (Join-Path $root "apps\robotech-mcp\$name") (Join-Path $stage "apps\robotech-mcp")
 }
 & $csc /nologo /target:exe "/out:$stage\robotech-host.exe" "$PSScriptRoot\robotech-host-launcher.cs"
 if ($LASTEXITCODE) { throw "Host compilation failed" }
 $zip = "$stage.zip"
 Compress-Archive -Path "$stage\*" -DestinationPath $zip
 & $csc /nologo /target:winexe /r:System.Windows.Forms.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll "/resource:$zip,payload.zip" "/out:$out\Robotech-Setup.exe" "$PSScriptRoot\lotek-setup.cs"
 if ($LASTEXITCODE) { throw "Setup compilation failed" }
 Get-Item "$out\Robotech-Setup.exe" | Select-Object FullName,Length
} finally { Remove-Item $stage -Recurse -Force; if (Test-Path "$stage.zip") { Remove-Item "$stage.zip" -Force } }
