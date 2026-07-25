@echo off
setlocal

rem Double-click this file to start the Socket.IO Tester UI and open it in your browser.
rem Closing this console window (or Ctrl+C) stops the server.

cd /d "%~dp0"
set UI_PORT=5173

if not exist "node_modules" (
  echo Installing dependencies, first run only...
  call npm install
  if errorlevel 1 (
    echo npm install failed. See the error above.
    pause
    exit /b 1
  )
)

start "" "http://localhost:%UI_PORT%"
node server.js

pause
