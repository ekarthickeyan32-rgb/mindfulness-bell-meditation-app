# Automated Android APK Build Script for Mindfulness Bell (ZenBell)
$ErrorActionPreference = "Stop"

$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $SCRIPT_DIR

$JAVA_DIR = "C:\Program Files\Android\Android Studio\jbr"
$env:JAVA_HOME = $JAVA_DIR
$JAVAC = Join-Path $JAVA_DIR "bin\javac.exe"
$KEYTOOL = Join-Path $JAVA_DIR "bin\keytool.exe"
$JAR_CMD = Join-Path $JAVA_DIR "bin\jar.exe"

$SDK_DIR = "C:\Users\karthickeyan e\AppData\Local\Android\Sdk"
$BUILD_TOOLS = Join-Path $SDK_DIR "build-tools\34.0.0"
$AAPT2 = Join-Path $BUILD_TOOLS "aapt2.exe"
$D8_JAR = Join-Path $BUILD_TOOLS "lib\d8.jar"
$ZIPALIGN = Join-Path $BUILD_TOOLS "zipalign.exe"
$APKSIGNER_JAR = Join-Path $BUILD_TOOLS "lib\apksigner.jar"
$ANDROID_JAR = Join-Path $SDK_DIR "platforms\android-34\android.jar"
$JAVA_EXE = Join-Path $JAVA_DIR "bin\java.exe"

Write-Host ">>> [1/7] Preparing Build Directories..." -ForegroundColor Cyan
$BUILD_DIR = Join-Path $SCRIPT_DIR "build"
if (Test-Path $BUILD_DIR) { Remove-Item -Recurse -Force $BUILD_DIR }
New-Item -ItemType Directory -Path "$BUILD_DIR\compiled_res" | Out-Null
New-Item -ItemType Directory -Path "$BUILD_DIR\gen" | Out-Null
New-Item -ItemType Directory -Path "$BUILD_DIR\classes" | Out-Null
New-Item -ItemType Directory -Path "$BUILD_DIR\assets" | Out-Null

Write-Host ">>> [2/7] Bundling Self-Contained Web Assets..." -ForegroundColor Cyan
node bundle_assets.js

Write-Host ">>> [3/7] Compiling Android Resources with AAPT2..." -ForegroundColor Cyan
& $AAPT2 compile --dir res -o "$BUILD_DIR\compiled_res\res.zip"
& $AAPT2 link -I $ANDROID_JAR --manifest AndroidManifest.xml -o "$BUILD_DIR\base.apk" --java "$BUILD_DIR\gen" -A "$BUILD_DIR\assets" "$BUILD_DIR\compiled_res\res.zip"

Write-Host ">>> [4/7] Compiling Java Source Files..." -ForegroundColor Cyan
$javaFiles = Get-ChildItem -Recurse -Filter "*.java" "$SCRIPT_DIR\src", "$BUILD_DIR\gen" | Select-Object -ExpandProperty FullName
& $JAVAC -cp $ANDROID_JAR -d "$BUILD_DIR\classes" -source 8 -target 8 $javaFiles

Write-Host ">>> [5/7] Converting Bytecode to Dalvik Executable (D8)..." -ForegroundColor Cyan
$classFiles = Get-ChildItem -Recurse -Filter "*.class" "$BUILD_DIR\classes" | Select-Object -ExpandProperty FullName
& $JAVA_EXE -cp $D8_JAR com.android.tools.r8.D8 --output "$BUILD_DIR" --lib "$ANDROID_JAR" $classFiles

Write-Host ">>> [6/7] Packaging DEX into APK..." -ForegroundColor Cyan
Push-Location $BUILD_DIR
& $JAR_CMD uf "base.apk" "classes.dex"
Pop-Location

Write-Host ">>> [7/7] Zipalign and Signing APK..." -ForegroundColor Cyan
& $ZIPALIGN -f -p 4 "$BUILD_DIR\base.apk" "$BUILD_DIR\aligned.apk"

$KEYSTORE = "$BUILD_DIR\debug.keystore"
if (-not (Test-Path $KEYSTORE)) {
    & $KEYTOOL -genkeypair -keystore $KEYSTORE -storepass android -keypass android -alias androiddebugkey -dname "CN=ZenBell,O=App,C=US" -keyalg RSA -keysize 2048 -validity 10000
}

$FINAL_APK = "..\MindfulnessBell.apk"
& $JAVA_EXE -jar $APKSIGNER_JAR sign --ks $KEYSTORE --ks-pass pass:android --out $FINAL_APK "$BUILD_DIR\aligned.apk"

Write-Host "==========================================================" -ForegroundColor Green
Write-Host " SUCCESS! APK Generated: $FINAL_APK" -ForegroundColor Green
$apkItem = Get-Item $FINAL_APK
Write-Host " File Size: $([Math]::Round($apkItem.Length / 1KB, 2)) KB" -ForegroundColor Green
Write-Host " Full Path: $($apkItem.FullName)" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
