@echo off
setlocal enabledelayedexpansion

rem Stops whatever process is listening on the UI port (default 5173).
rem Use this after start-ui-hidden.vbs, which has no window to close.

set PORT=5173
set FOUND=0

for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":%PORT% " ^| findstr LISTENING') do (
  echo Stopping process %%p on port %PORT%...
  taskkill /PID %%p /F >nul 2>&1
  set FOUND=1
)

if "%FOUND%"=="0" (
  echo Nothing is listening on port %PORT%.
)

pause
