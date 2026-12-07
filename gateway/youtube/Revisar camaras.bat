@echo off
rem Tanner LIVE: revisa que el DVR entrega las camaras (no transmite).
cd /d "%~dp0"
node transmite.mjs --revisar
pause
