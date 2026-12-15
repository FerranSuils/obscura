@echo off
rem Nordic Browser by Nordic Byte: start the CDP server with the control panel
rem and open it in the default browser. Close this window to stop the server.
cd /d "%~dp0"
title Nordic Browser
echo Control panel: http://127.0.0.1:9222/panel
echo Close this window to stop the server.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process http://127.0.0.1:9222/panel"
obscura.exe serve --panel %*
echo.
echo Nordic Browser stopped.
pause
