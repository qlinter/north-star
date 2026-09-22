@echo off
setlocal DisableDelayedExpansion
title Northstar Stop
where node >nul 2>nul
if errorlevel 1 (
  echo [Northstar] Node.js is required to verify and stop the managed process.
  pause
  exit /b 1
)
node "%~dp0scripts\launcher.mjs" stop
if errorlevel 1 (
  echo.
  echo [Northstar] Could not stop safely. See the message above.
  pause
  exit /b 1
)
endlocal
