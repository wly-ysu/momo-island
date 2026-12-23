param([ValidateSet('Preview','App','QA','Setup','All')][string]$Target = 'All', [switch]$ReuseAssets)
$ErrorActionPreference='Stop'
$dir=Split-Path -Parent $PSScriptRoot
$build=Join-Path $dir 'build'
$dest=Join-Path $dir 'out'
function Invoke-BuildTool([string]$program,[string[]]$arguments){
    & $program @arguments
    if($LASTEXITCODE -ne 0){throw "Build step $program failed with exit $LASTEXITCODE"}
}
function Get-ToolFolder([string]$glob) {
    $p=Get-ChildItem -Path $glob -Directory | Sort-Object Name -Descending | Select-Object -First 1
    if(-not $p){throw "Missing tools at $glob"}
    $p.FullName
}
New-Item -ItemType Directory -Force -Path $build,$dest | Out-Null
$oldPath=$env:PATH
$oldInclude=$env:INCLUDE
$oldLib=$env:LIB
Push-Location -LiteralPath $build
try {
    $vc=Get-ToolFolder 'C:\Program Files\Microsoft Visual Studio\*\*\VC\Tools\MSVC\*'
    $kit='C:\Program Files (x86)\Windows Kits\10'
    $inc=Get-ToolFolder "$kit\Include\10.*"
    $sdk=Split-Path $inc -Leaf
    $compiler="$vc\bin\Hostx64\x64"
    $bin="$kit\bin\$sdk\x64"
    $env:PATH="$compiler;$bin;"+$env:Path
    $env:INCLUDE="$vc\include;$inc\ucrt;$inc\shared;$inc\um;$inc\winrt;$build"
    $env:LIB="$vc\lib\x64;$kit\Lib\$sdk\ucrt\x64;$kit\Lib\$sdk\um\x64"
    if((-not $ReuseAssets) -or !(Test-Path 'data.rc')){ Invoke-BuildTool 'node' @('..\tools\pack.cjs') }
    if((-not $ReuseAssets) -or !(Test-Path 'pet.res') -or ((Get-Item '..\src\pet.rc').LastWriteTime -gt (Get-Item 'pet.res').LastWriteTime) -or ((Get-Item 'data.rc').LastWriteTime -gt (Get-Item 'pet.res').LastWriteTime)){
        Invoke-BuildTool "$bin\rc.exe" @('/nologo','/fo','pet.res','..\src\pet.rc')
    }
    function Build-Pet([string]$source,[string]$name,[string]$subsystem){
        $argsList=@('/nologo','/std:c++17','/permissive-','/utf-8','/O2','/MT','/EHsc','/W4','/wd4244','/wd4267','/wd4459','/Zc:__cplusplus','/DUNICODE','/D_UNICODE','/guard:cf','/I..\src','/I.',"/Fe$name.exe","..\src\$source.cpp",'pet.res','/link',"/SUBSYSTEM:$subsystem",'/DYNAMICBASE','/HIGHENTROPYVA','/NXCOMPAT','/OPT:REF','/OPT:ICF','/MANIFEST:EMBED','/MANIFESTINPUT:..\src\app.manifest','user32.lib','gdi32.lib','shell32.lib','shlwapi.lib','winmm.lib','ole32.lib','windowscodecs.lib','gdiplus.lib','comctl32.lib','advapi32.lib','shcore.lib')
        Invoke-BuildTool "$compiler\cl.exe" $argsList
    }
    if($Target -in @('Preview','All') -or ($Target -eq 'Setup' -and !(Test-Path 'sidebar.bmp'))){
        Build-Pet 'preview' 'preview' 'CONSOLE'
        Invoke-BuildTool '.\preview.exe' @('--artwork')
    }
    if($Target -in @('App','Setup','All')){Build-Pet 'main' 'MomoIsland' 'WINDOWS'}
    if($Target -in @('QA','All')){Build-Pet 'tests' 'petchecks' 'CONSOLE'}
    if($Target -in @('Setup','All')){
        $nsis=(Get-Command 'makensis.exe' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
        if(-not $nsis){$nsis=(Get-ChildItem -Path "$HOME\AppData\Local\electron-builder\Cache\nsis-*\nsis-*\makensis.exe" | Select-Object -First 1).FullName}
        if(-not $nsis){throw 'NSIS 3 is required.'}
        Invoke-BuildTool $nsis @('/V2','/INPUTCHARSET','UTF8','..\setup\island.nsi')
        Get-Item -Path "$dest\*.exe" | Select-Object Name,Length
    }
}finally{
    $env:PATH=$oldPath
    $env:INCLUDE=$oldInclude
    $env:LIB=$oldLib
    Pop-Location
}
