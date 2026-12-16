@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0.."
set "STZH_NODE=E:\node_js\node.exe"
if not exist "%STZH_NODE%" set "STZH_NODE=node"
echo %date% %time% %~f0 > "%~dp0..\output\stage4\windows-runtime\stop-entry.log"
echo 正在停止本项目服务，完成后会核验端口与PID退出。
"%STZH_NODE%" "%~dp0stage4-windows-runtime.cjs" stop
if errorlevel 1 echo 停止未完成，请查看上方提示及output\stage4\windows-runtime\stop-result.json。
pause
