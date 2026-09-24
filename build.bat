@echo off
chcp 65001 >nul 2>&1
title LinkMover Build

echo ============================================
echo   LinkMover Build Script
echo ============================================
echo.

cd /d E:\ai\LinkMover

echo [1/2] Building frontend (npm run build)...
call npm run build
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Frontend build failed!
    pause
    exit /b 1
)

echo.
echo [2/2] Building backend (tauri build --no-bundle)...
call npx tauri build --no-bundle
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Backend build failed!
    pause
    exit /b 1
)

echo.
echo ============================================
echo   Build SUCCESS!
echo   Output: src-tauri\target\release\linkmover.exe
echo ============================================
echo.

:: Open the output folder in Explorer
explorer "E:\ai\LinkMover\src-tauri\target\release"

pause
