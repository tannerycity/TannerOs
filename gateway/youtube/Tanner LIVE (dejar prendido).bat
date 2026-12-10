@echo off
rem Tanner LIVE: la laptop del parque. Dejala prendida; se transmite desde Tanner LIVE.
cd /d "%~dp0"
node agente.mjs
pause
