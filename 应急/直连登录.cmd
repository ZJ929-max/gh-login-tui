@echo off
rem Direct login: skips the wizard, needs gh only.
setlocal
chcp 65001 >nul
title gh direct login
where gh >nul 2>nul
if errorlevel 1 goto nogh
echo.
echo   Direct mode: uses gh's own prompts, no Node needed.
echo.
gh auth login --hostname github.com --git-protocol https --web
echo.
echo --- current status ---
gh auth status --hostname github.com
echo.
pause
goto end
:nogh
echo.
echo   gh is not installed.
echo   Install it first:  winget install --id GitHub.cli -e
echo   Or download from https://cli.github.com
echo.
pause
:end
endlocal
