@echo off
setlocal DisableDelayedExpansion
title Northstar Launcher
where node >nul 2>nul
if errorlevel 1 (
  echo [Northstar] Node.js 24.14 or newer within 24.x is required.
  echo Install Node.js, then reopen this launcher.
  pause
  exit /b 1
)
node "%~dp0scripts\launcher.mjs" start
if errorlevel 1 (
  echo.
  echo [Northstar] Could not start. See the message above and .local\launcher logs.
  pause
  exit /b 1
)
endlocal
