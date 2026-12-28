@echo off
cd /d "%~dp0"
echo Iniciando Distribuidora El Turco Retail 2027 en http://127.0.0.1:3000 ...
start "" "http://127.0.0.1:3000"
call npm.cmd start
pause
