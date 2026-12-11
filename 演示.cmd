@echo off
rem Demo mode: no gh, no network.
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title GitHub login wizard (demo)
where node >nul 2>nul
if errorlevel 1 goto try_portable
node -v >nul 2>nul
if errorlevel 1 goto try_portable
goto run_node
:try_portable
if exist "%LOCALAPPDATA%\gh-login-tui\node\node.exe" goto run_portable
goto nonode
:run_node
node "%~dp0bin\gh-login-tui.mjs" --demo %*
if errorlevel 1 pause
goto end
:run_portable
"%LOCALAPPDATA%\gh-login-tui\node\node.exe" "%~dp0bin\gh-login-tui.mjs" --demo %*
if errorlevel 1 pause
goto end
:nonode
echo.
echo   Node.js is not installed.
echo   Run 启动.cmd first (it can download a portable Node), then try the demo again.
echo.
pause
:end
endlocal
