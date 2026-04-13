@echo off
rem Finds Node.js and runs it inside app\ with the given arguments.
setlocal
if not defined NODE_EXE set "NODE_EXE=node"
where "%NODE_EXE%" >nul 2>nul
if errorlevel 1 if not exist "%NODE_EXE%" (
  echo Node.js 22.9 or later is required: https://nodejs.org
  exit /b 1
)
cd /d "%~dp0.."
"%NODE_EXE%" %*
