@echo off
cd /d "%~dp0.."
node "%~dp0stage4-windows-runtime.cjs" backup
pause
