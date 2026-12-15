@echo off
rem Obscura by Nordic Byte: start the CDP server with the control panel and
rem open it in the default browser. Close this window to stop the server.
cd /d "%~dp0"
title Obscura by Nordic Byte
echo Obscura by Nordic Byte
echo Control panel: http://127.0.0.1:9222/panel
echo Close this window to stop the server.
echo.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process http://127.0.0.1:9222/panel"
obscura.exe serve --panel %*
echo.
echo Obscura stopped.
pause
