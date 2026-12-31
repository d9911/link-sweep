@echo off
rem Checks a finished site in the terminal: link-sweep "C:\site" --pages
"%~dp0runtime\node.exe" "%~dp0app\cli.mjs" %*
