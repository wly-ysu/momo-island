param([switch]$Rebuild)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$build=Join-Path $root 'build'
$binary=Join-Path $build 'petchecks.exe'
if($Rebuild -or !(Test-Path -LiteralPath $binary)){
    & "$PSScriptRoot/build.ps1" -Target QA
}else{
    $when=(Get-Item -LiteralPath $binary).LastWriteTimeUtc
    $inputs=Get-ChildItem -File -Recurse -Path "$root/src","$root/data","$root/../web/public","$root/tools/pack.cjs","$root/tools/spec.cjs"
    if($inputs | Where-Object { $_.LastWriteTimeUtc -gt $when } | Select-Object -First 1){
        & "$PSScriptRoot/build.ps1" -Target QA
    }
}
Push-Location -LiteralPath $build
try {
    & $binary
    if($LASTEXITCODE -ne 0){throw "petchecks exited with $LASTEXITCODE"}
} finally {
    Pop-Location
}
