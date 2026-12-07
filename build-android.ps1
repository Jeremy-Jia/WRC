param(
    [Parameter(Mandatory)] [string]$PlatformJar,
    [Parameter(Mandatory)] [string]$BuildTools,
    [string]$OutputApk = 'Wildline-Rally.apk'
)

$ErrorActionPreference = 'Stop'
$PlatformJar = (Resolve-Path -LiteralPath $PlatformJar).Path
$BuildTools = (Resolve-Path -LiteralPath $BuildTools).Path
$OutputApk = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputApk)
$javaBin = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin' }
$javac = if ($javaBin) { Join-Path $javaBin 'javac.exe' } else { 'javac' }
$jar = if ($javaBin) { Join-Path $javaBin 'jar.exe' } else { 'jar' }
$keytool = if ($javaBin) { Join-Path $javaBin 'keytool.exe' } else { 'keytool' }

function Invoke-BuildStep {
    param([string]$Executable, [string[]]$ArgumentList)
    & $Executable @ArgumentList
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with status $LASTEXITCODE" }
}

Push-Location $PSScriptRoot
try {
    $staging = (New-Item -ItemType Directory -Force 'build-android').FullName
    $classes = (New-Item -ItemType Directory -Force (Join-Path $staging 'classes')).FullName
    $dex = (New-Item -ItemType Directory -Force (Join-Path $staging 'dex')).FullName
    $web = Join-Path $staging 'assets'
    $resourceZip = Join-Path $staging 'resources.zip'
    $packed = Join-Path $staging 'unsigned.apk'
    $aligned = Join-Path $staging 'aligned.apk'
    $keystore = Join-Path $staging 'development.jks'
    Invoke-BuildStep node @('build-web.mjs', $web)
    Invoke-BuildStep (Join-Path $BuildTools 'aapt2.exe') @('compile', '--dir', 'android/res', '-o', $resourceZip)
    Invoke-BuildStep (Join-Path $BuildTools 'aapt2.exe') @('link', '-o', $packed, '-I', $PlatformJar, '--manifest', 'android/AndroidManifest.xml', $resourceZip)
    Invoke-BuildStep $javac @('--release','8','-encoding','UTF-8','-cp',$PlatformJar,'-d',$classes,'android/RallyActivity.java')
    $classFiles = @(Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class' | ForEach-Object FullName)
    Invoke-BuildStep (Join-Path $BuildTools 'd8.bat') (@('--min-api','26','--lib',$PlatformJar,'--output',$dex) + $classFiles)
    Invoke-BuildStep $jar @('uf', $packed, '-C', $staging, 'assets', '-C', $dex, 'classes.dex')
    Invoke-BuildStep (Join-Path $BuildTools 'zipalign.exe') @('-f', '4', $packed, $aligned)
    if (-not (Test-Path -LiteralPath $keystore)) {
        Invoke-BuildStep $keytool @('-genkeypair','-keystore',$keystore,'-storepass','android','-keypass','android',
            '-alias','wildline','-keyalg','RSA','-keysize','2048','-validity','3650','-dname','CN=Wildline Rally Development')
    }
    Invoke-BuildStep (Join-Path $BuildTools 'apksigner.bat') @('sign','--v4-signing-enabled','false','--ks',$keystore,'--ks-pass','pass:android','--out',$OutputApk,$aligned)
    Invoke-BuildStep (Join-Path $BuildTools 'apksigner.bat') @('verify','--verbose',$OutputApk)
} finally {
    Pop-Location
}
