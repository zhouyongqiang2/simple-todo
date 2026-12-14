@echo off
chcp 65001 >nul
title Todo List Server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js not found. Please install it first: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

set OPEN_BROWSER=1
node server.js

echo.
echo Server stopped. Press any key to close this window.
pause >nul