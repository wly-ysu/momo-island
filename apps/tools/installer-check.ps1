$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$exe=Join-Path $root 'out\MomoIsland-Setup-1.1.0-x64.exe'
$app=Join-Path $root 'build\MomoIsland.exe'
$base=[IO.Path]::GetFullPath((Join-Path $root 'build\test-installs'))
New-Item -ItemType Directory -Force -Path $base | Out-Null
$target=Join-Path $base ('桌宠 测试 '+[guid]::NewGuid().ToString('N'))
if(-not ([IO.Path]::GetFullPath($target).StartsWith($base+'\',[StringComparison]::OrdinalIgnoreCase)) -or (Test-Path -LiteralPath $target)){throw 'Unexpected test path'}
function Start-PetTest([string]$file,[string]$params) {
    $proc=Start-Process -FilePath $file -ArgumentList $params -PassThru -WindowStyle Hidden -WorkingDirectory $root
    if(-not $proc.WaitForExit(60000)){throw "Timed out $file"}
    if($proc.ExitCode -ne 0){throw "$file failed with exit code $($proc.ExitCode)"}
}
$registration='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\MomoIslandPet'
function Get-UserState {
    $desktop=[Environment]::GetFolderPath('DesktopDirectory')
    $programs=[Environment]::GetFolderPath('Programs')
    $stat=foreach($path in @($registration,'HKCU:\Software\MomoIslandPet',"$desktop\摸摸岛桌宠.lnk","$programs\摸摸岛桌宠.lnk")){
        Test-Path -LiteralPath $path -ErrorAction SilentlyContinue
    }
    $stat -join ','
}
$before=Get-UserState
Start-PetTest $exe "/S /LOCALONLY /D=$target"
$main=Join-Path $target 'MomoIsland.exe'
$un=Join-Path $target 'Uninstall.exe'
$guide=Join-Path $target '使用说明.txt'
if(!(Test-Path -LiteralPath $un) -or !(Test-Path -LiteralPath $guide)){throw 'Missing installer output'}
if((Get-FileHash -LiteralPath $main).Hash -ne (Get-FileHash -LiteralPath $app).Hash){throw 'Application differs from local build'}
if((Get-FileHash -LiteralPath $guide).Hash -ne (Get-FileHash -LiteralPath (Join-Path $root 'setup\guide.txt')).Hash){throw 'Guide mismatch'}
Write-Output 'OK: install into fresh path with Chinese characters and spaces, guide and runtime match'
Start-PetTest $main '--check'
Write-Output 'OK: installed runtime, hidden layered HWND, real assets, left press, belly pose, puppy, exit'
Start-PetTest $exe "/S /LOCALONLY /D=$target"
if((Get-FileHash -LiteralPath $main).Hash -ne (Get-FileHash -LiteralPath $app).Hash){throw 'Reinstall mismatch'}
Write-Output 'OK: reinstall'
Start-PetTest $un '/S'
$watch=[Diagnostics.Stopwatch]::StartNew()
while((Test-Path -LiteralPath $target) -and $watch.Elapsed.TotalSeconds -lt 15){Start-Sleep -Milliseconds 150}
if(Test-Path -LiteralPath $target){Get-ChildItem -LiteralPath $target | Select-Object Name;throw 'Leftover files after uninstall'}
if((Get-UserState) -ne $before){throw 'Unexpected change to desktop or registry state'}
Write-Output 'OK: uninstalled without residue in the test folder. Shortcut and product registration presence unchanged.'
Get-FileHash -LiteralPath $exe -Algorithm SHA256 | Select-Object -ExpandProperty Hash
