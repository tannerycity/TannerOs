@echo off
rem Tanner LIVE: manda las camaras del DVR a YouTube. Doble clic para empezar.
cd /d "%~dp0"
node transmite.mjs %*
pause
