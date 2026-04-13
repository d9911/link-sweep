@echo off
rem Starts the application and opens it in the browser.
call "%~dp0..\..\app\scripts\run.cmd" server.mjs --open
if errorlevel 1 pause
