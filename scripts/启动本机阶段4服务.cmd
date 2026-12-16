@echo off
cd /d "%~dp0.."
node "%~dp0stage4-windows-runtime.cjs" start
if errorlevel 1 pause
