@echo off
rem Checks a finished site. Drop its folder on this file or run: Check.cmd "C:\site" --pages --git
if "%~1"=="" (
  echo Drop the folder of a finished site on this file.
  pause
  exit /b 2
)
call "%~dp0..\..\app\scripts\run.cmd" cli.mjs "%~f1" %2 %3 %4 %5 %6 %7 %8 %9
set "RESULT=%ERRORLEVEL%"
if "%~2"=="" pause
exit /b %RESULT%
