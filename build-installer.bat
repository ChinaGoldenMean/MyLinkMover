@echo off
chcp 65001 >nul 2>&1
title LinkMover Installer Build

echo ============================================
echo   LinkMover NSIS Installer Build Script
echo ============================================
echo.

cd /d E:\ai\MyLinkMover

:: Add full MinGW-w64 binutils (gcc/as/dlltool/ld) to PATH
set "MINGW_BIN=C:\Users\litiewang\AppData\Local\Microsoft\WinGet\Packages\BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\mingw64\bin"
set "PATH=%MINGW_BIN%;%PATH%"

set "TAURI_ROOT=%LOCALAPPDATA%\tauri"
set "NSIS_DIR=%TAURI_ROOT%\NSIS"
set "NSIS_ZIP=%TEMP%\nsis-3.11.zip"
set "NSIS_URL=https://github.com/tauri-apps/binary-releases/releases/download/nsis-3.11/nsis-3.11.zip"
set "NSIS_SHA1=EF7FF767E5CBD9EDD22ADD3A32C9B8F4500BB10D"
set "TAURI_UTILS_URL=https://github.com/tauri-apps/nsis-tauri-utils/releases/download/nsis_tauri_utils-v0.5.3/nsis_tauri_utils.dll"
set "TAURI_UTILS_SHA1=75197FEE3C6A814FE035788D1C34EAD39349B860"

echo [1/3] Preparing local NSIS toolchain...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $required=@('makensis.exe','Bin/makensis.exe','Stubs/lzma-x86-unicode','Stubs/lzma_solid-x86-unicode','Plugins/x86-unicode/additional/nsis_tauri_utils.dll','Include/MUI2.nsh','Include/FileFunc.nsh','Include/x64.nsh','Include/nsDialogs.nsh','Include/WinMessages.nsh','Include/Win/COM.nsh','Include/Win/Propkey.nsh','Include/Win/RestartManager.nsh'); $missing=@($required | Where-Object { -not (Test-Path (Join-Path $env:NSIS_DIR $_)) }); $plugin=Join-Path $env:NSIS_DIR 'Plugins/x86-unicode/additional/nsis_tauri_utils.dll'; $pluginHashOk=(Test-Path $plugin) -and ((Get-FileHash $plugin -Algorithm SHA1).Hash -eq $env:TAURI_UTILS_SHA1); if (($missing.Count -gt 0) -or (-not $pluginHashOk)) { Write-Host 'NSIS cache is incomplete. Preparing cache...'; if (Test-Path $env:NSIS_DIR) { Remove-Item $env:NSIS_DIR -Recurse -Force }; $wc=New-Object System.Net.WebClient; if (((Get-Item $env:NSIS_ZIP -ErrorAction SilentlyContinue) -eq $null) -or ((Get-FileHash $env:NSIS_ZIP -Algorithm SHA1).Hash -ne $env:NSIS_SHA1)) { $wc.DownloadFile($env:NSIS_URL,$env:NSIS_ZIP) }; if ((Get-FileHash $env:NSIS_ZIP -Algorithm SHA1).Hash -ne $env:NSIS_SHA1) { throw 'NSIS zip SHA1 mismatch' }; New-Item -ItemType Directory -Path $env:TAURI_ROOT -Force | Out-Null; Expand-Archive -Path $env:NSIS_ZIP -DestinationPath $env:TAURI_ROOT -Force; Rename-Item (Join-Path $env:TAURI_ROOT 'nsis-3.11') 'NSIS'; $pluginDir=Join-Path $env:NSIS_DIR 'Plugins/x86-unicode/additional'; New-Item -ItemType Directory -Path $pluginDir -Force | Out-Null; $plugin=Join-Path $pluginDir 'nsis_tauri_utils.dll'; $wc.DownloadFile($env:TAURI_UTILS_URL,$plugin); if ((Get-FileHash $plugin -Algorithm SHA1).Hash -ne $env:TAURI_UTILS_SHA1) { throw 'nsis_tauri_utils.dll SHA1 mismatch' } } else { Write-Host 'NSIS cache is ready.' }"
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Failed to prepare NSIS toolchain!
    pause
    exit /b 1
)

echo.
echo [2/3] Building NSIS installer with Tauri...
call npx tauri build
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Tauri installer build failed!
    pause
    exit /b 1
)

echo.
echo [3/3] Verifying installer output...
set "OUT_DIR=E:\ai\MyLinkMover\src-tauri\target\release\bundle\nsis"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$i=Get-ChildItem -Path $env:OUT_DIR -Filter '*-setup.exe' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if ($i -eq $null) { Write-Host '[ERROR] No *-setup.exe found in:'; Write-Host $env:OUT_DIR; exit 1 }; $h=Get-FileHash $i.FullName -Algorithm SHA1; Write-Host ('Installer : ' + $i.FullName); Write-Host ('Size(MB)  : ' + [Math]::Round($i.Length/1MB,2)); Write-Host ('Version   : ' + $i.VersionInfo.ProductVersion); Write-Host ('SHA1      : ' + $h.Hash)"
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Installer verification failed!
    pause
    exit /b 1
)

echo.
echo ============================================
echo   Installer build SUCCESS!
echo ============================================
echo.

explorer "%OUT_DIR%"

pause
