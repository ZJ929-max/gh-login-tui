@echo off
rem Diagnostics: works without Node, PowerShell or network.
setlocal
chcp 65001 >nul
title gh-login-tui diagnostics
set "ROOT=%~dp0.."
set "OUT=%TEMP%\gh-login-tui-diag.txt"
(
  echo ===== gh-login-tui diagnostics =====
  echo time: %DATE% %TIME%
  echo.
  echo --- windows ---
  ver
  echo arch: %PROCESSOR_ARCHITECTURE%
  chcp
  echo.
  echo --- node ---
  where node
  node -v
  echo.
  echo --- gh ---
  where gh
  gh --version
  echo.
  echo --- git ---
  where git
  git --version
  echo.
  echo --- powershell ---
  where powershell
  echo.
  echo --- winget ---
  where winget
  echo.
  echo --- files ---
  if exist "%ROOT%\bin\gh-login-tui.mjs" (echo BIN_OK) else (echo BIN_MISSING)
  if exist "%ROOT%\tools\bootstrap.ps1" (echo BOOTSTRAP_OK) else (echo BOOTSTRAP_MISSING)
  echo.
  echo --- temp writable ---
  echo test > "%TEMP%\gh-login-tui-write-test.tmp" 2>nul && (echo TEMP_OK) || (echo TEMP_FAIL)
  del "%TEMP%\gh-login-tui-write-test.tmp" >nul 2>nul
) > "%OUT%" 2>&1
type "%OUT%"
echo.
echo Saved to: %OUT%
echo Send this file (or the text above) when asking for help.
pause
