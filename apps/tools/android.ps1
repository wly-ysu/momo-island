param([switch]$ReuseAssets,[string]$Sdk=$env:ANDROID_HOME,[string]$Jdk=$env:JAVA_HOME)
$ErrorActionPreference='Stop'
$base=Split-Path $PSScriptRoot -Parent
if(!$Jdk){throw "Set JAVA_HOME to JDK 21"}
if($Sdk -and (Test-Path "$Sdk/build-tools")){
    $bt=(Get-ChildItem -Directory "$Sdk/build-tools/*"|Sort-Object { [version]$_.Name } -Descending|Select-Object -First 1).FullName
    $platform=(Get-ChildItem -Directory "$Sdk/platforms/android-*" | Where-Object {$_.Name -match '^android-\d+$'} |Sort-Object { [int]$_.Name.Substring(8) } -Descending|Select-Object -First 1).FullName
    $jar="$platform/android.jar"
    $lib="$bt/lib"
}else{
    throw "Set ANDROID_HOME to an Android SDK with build tools"
}
$work=Join-Path $base 'build/apk'
$output=Join-Path $base 'out'
$private=Join-Path $base '.android-local'
$apk="$output/MomoIsland-Android-1.0.0.apk"
$java="$Jdk/bin/java.exe"
$cert="$private/momo.p12"
$secret="$private/access.dat"
foreach($item in @($java,"$bt/aapt2.exe","$bt/zipalign.exe","$lib/d8.jar","$lib/apksigner.jar",$jar)){
    if(!(Test-Path -LiteralPath $item)){throw "Missing Android build dependency $item"}
}
function Invoke-PetBuild([string]$tool,[string[]]$params){
    & $tool @params
    if($LASTEXITCODE -ne 0){throw "Build step failed, $tool exited with $LASTEXITCODE"}
}
Push-Location $base
try{
    if(!$ReuseAssets -or !(Test-Path "build/android/www/index.html")){Invoke-PetBuild 'node' @('tools/wall.cjs')}
    if(!$ReuseAssets -or !(Test-Path "build/android/native/rigs.json")){Invoke-PetBuild 'node' @('tools/mesh.cjs')}
    foreach($d in @('gen','classes','dex','res/mipmap-nodpi','res/drawable-nodpi')){
        New-Item -ItemType Directory -Force -Path "$work/$d"|Out-Null
    }
    New-Item -ItemType Directory -Force -Path $private,$output | Out-Null
    Copy-Item -Path 'android/res/*' -Destination "$work/res" -Recurse -Force
    Copy-Item -LiteralPath 'build/android/icon.png' -Destination "$work/res/mipmap-nodpi/paw.png"
    Copy-Item -LiteralPath 'build/lively/thumbnail.jpg' -Destination "$work/res/drawable-nodpi/preview.jpg"
    Invoke-PetBuild "$bt/aapt2.exe" @('compile','--dir',"$work/res",'-o',"$work/compiled.zip")
    Invoke-PetBuild "$bt/aapt2.exe" @('link','-I',$jar,'--manifest',"$base/android/AndroidManifest.xml",'--java',"$work/gen",'-o',"$work/resources.ap_","$work/compiled.zip")
    $sources=Get-ChildItem -Path 'android/src/*.java',"$work/gen/*" -Filter '*.java' -Recurse -File|Select-Object -ExpandProperty FullName
    Invoke-PetBuild "$Jdk/bin/javac.exe" (@('-J-Duser.language=en','-Xlint:-options','-encoding','UTF-8','--release','8','-classpath',$jar,'-d',"$work/classes")+$sources)
    Invoke-PetBuild "$Jdk/bin/jar.exe" @('cf',"$work/app.jar",'-C',"$work/classes",'.')
    Invoke-PetBuild $java @('-cp',"$lib/d8.jar",'com.android.tools.r8.D8','--release','--min-api','26','--lib',$jar,'--output',"$work/dex","$work/app.jar")
    Invoke-PetBuild 'node' @('tools/apk.cjs')
    Invoke-PetBuild "$bt/zipalign.exe" @('-f','4',"$work/app.raw.apk","$work/app.aligned.apk")
    # Keep the app-specific signing materials local, outside every distribution folder.
    if(!(Test-Path -LiteralPath $secret)){
        if(Test-Path -LiteralPath $cert){throw 'Missing local signing secret. Existing app certificate retained.'}
        $random=[Security.Cryptography.RandomNumberGenerator]::GetBytes(42)
        $protected=ConvertTo-SecureString ([Convert]::ToBase64String($random)) -AsPlainText -Force
        $protected|ConvertFrom-SecureString|Set-Content -LiteralPath $secret -Encoding ascii
    }
    $safe=Get-Content -LiteralPath $secret|ConvertTo-SecureString
    $env:MOMO_APK_PASS=[System.Net.NetworkCredential]::new('',$safe).Password
    if(!(Test-Path -LiteralPath $cert)){
        Invoke-PetBuild "$Jdk/bin/keytool.exe" @('-genkeypair','-keystore',$cert,'-storetype','PKCS12','-storepass:env','MOMO_APK_PASS','-alias','momo-island','-keyalg','RSA','-keysize','3072','-validity','11000','-dname','CN=Momo Island, O=Momo Island')
    }
    Invoke-PetBuild $java @('-jar',"$lib/apksigner.jar",'sign','--ks',$cert,'--ks-pass','env:MOMO_APK_PASS','--ks-key-alias','momo-island','--v4-signing-enabled','false','--out',$apk,"$work/app.aligned.apk")
    Invoke-PetBuild $java @('-jar',"$lib/apksigner.jar",'verify','--verbose',$apk)
    Invoke-PetBuild "$bt/zipalign.exe" @('-c','4',$apk)
    Get-Item -LiteralPath $apk|Select-Object Name,Length
}finally{$env:MOMO_APK_PASS=$null;Pop-Location}
