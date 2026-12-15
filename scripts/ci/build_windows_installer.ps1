param(
    [string]$StageDirectory,
    [string]$OutputName
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Build the Nordic Browser installer from a packaged stage directory,
# then install it silently for the current user, check it, and uninstall.
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$stage = (Resolve-Path -LiteralPath $StageDirectory).Path
$version = (Select-String -Path (Join-Path $root 'Cargo.toml') -Pattern '^version = "([^"]+)"' |
    Select-Object -First 1).Matches[0].Groups[1].Value

$iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (!(Test-Path -LiteralPath $iscc)) {
    choco install innosetup --no-progress -y
    if ($LASTEXITCODE -ne 0) { throw 'Inno Setup install failed' }
}
& $iscc "/DAppVersion=$version" "/DSourceDir=$stage" "/DOutputDir=$PWD" "/DOutputName=$OutputName" `
    (Join-Path $root 'packaging\windows\nordic-browser.iss')
if ($LASTEXITCODE -ne 0) { throw "ISCC failed with exit code $LASTEXITCODE" }
$setup = Join-Path $PWD "$OutputName.exe"
if (!(Test-Path -LiteralPath $setup)) { throw "Installer missing: $setup" }

$target = Join-Path ([IO.Path]::GetTempPath()) ("obscura-install-" + [Guid]::NewGuid())
$process = Start-Process -FilePath $setup -Wait -PassThru -ArgumentList @(
    '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CURRENTUSER', '/TASKS=desktopicon', "/DIR=$target")
if ($process.ExitCode -ne 0) { throw "Installer exited $($process.ExitCode)" }
foreach ($name in @('NordicBrowser.exe', 'obscura-worker.exe', 'nordic-browser.ico', 'LICENSE', 'NOTICE')) {
    if (!(Test-Path -LiteralPath (Join-Path $target $name))) { throw "Not installed: $name" }
}
$out = & (Join-Path $target 'NordicBrowser.exe') fetch 'data:text/html,<title>ok</title>' --eval '1+1'
if ($LASTEXITCODE -ne 0 -or ($out | ConvertFrom-Json) -ne 2) { throw "Installed NordicBrowser.exe failed: $out" }
$help = & (Join-Path $target 'NordicBrowser.exe') app --help
if ($LASTEXITCODE -ne 0) { throw "obscura app --help failed: $help" }
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Nordic Browser.lnk'
if (!(Test-Path -LiteralPath $shortcut)) { throw "Start menu shortcut missing: $shortcut" }
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Nordic Browser.lnk'
if (!(Test-Path -LiteralPath $desktop)) { throw "Desktop shortcut missing: $desktop" }
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
if ($link.Arguments -ne 'app --no-console') { throw "Unexpected shortcut arguments: $($link.Arguments)" }
Write-Host "INSTALL PASS $target"

$uninstall = Start-Process -FilePath (Join-Path $target 'unins000.exe') -Wait -PassThru -ArgumentList @(
    '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART')
if ($uninstall.ExitCode -ne 0) { throw "Uninstaller exited $($uninstall.ExitCode)" }
Start-Sleep -Seconds 2
if (Test-Path -LiteralPath (Join-Path $target 'NordicBrowser.exe')) { throw 'Uninstall left NordicBrowser.exe behind' }
if (Test-Path -LiteralPath $shortcut) { throw 'Uninstall left the Start menu shortcut behind' }
Write-Host "UNINSTALL PASS"
