@echo off
rem gh login wizard - the only launcher you need
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title GitHub login wizard

rem 1) a working node?
where node >nul 2>nul
if not errorlevel 1 (
  node -v >nul 2>nul
  if not errorlevel 1 goto run_node
)
if exist "%ProgramFiles%\nodejs\node.exe" goto run_pf
if exist "%LOCALAPPDATA%\gh-login-tui\node\node.exe" goto run_portable

echo.
echo   Node.js 18+ is not installed.
echo   I can download a portable copy (about 30 MB, no admin, nothing added to the system).
echo.
set "ANS="
set /p "ANS=Download it now? [y/N] "
if /i "%ANS%"=="y" goto download
goto manual

:download
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\bootstrap.ps1" %*
if errorlevel 1 goto manual
goto end

:manual
echo.
echo   No portable Node. Two ways forward:
echo     1) Install Node 18+ from https://nodejs.org/zh-cn/download, then run this file again.
echo     2) Need gh login right now? Run:  应急\直连登录.cmd   (needs gh only, no Node)
echo   Still stuck? Run 应急\诊断.cmd and send the output.
echo.
pause
goto end

:run_node
node "%~dp0bin\gh-login-tui.mjs" %*
if errorlevel 1 pause
goto end

:run_pf
"%ProgramFiles%\nodejs\node.exe" "%~dp0bin\gh-login-tui.mjs" %*
if errorlevel 1 pause
goto end

:run_portable
"%LOCALAPPDATA%\gh-login-tui\node\node.exe" "%~dp0bin\gh-login-tui.mjs" %*
if errorlevel 1 pause
goto end

:end
endlocal
