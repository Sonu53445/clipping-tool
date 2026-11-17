@echo off
title Shortify AI Video Platform Launcher
echo =====================================================================
echo                 SHORTIFY AI VIDEO PLATFORM LAUNCHER
echo =====================================================================

echo [1/2] Starting Shortify Backend (FastAPI on Port 8000)...
start "Shortify Backend Engine" /min "%~dp0.venv\Scripts\python.exe" -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload

echo [2/2] Starting Shortify Frontend (Vite on Port 3000)...
start "Shortify Web App" /min /D "%~dp0frontend" cmd /c "npm run dev -- --host 0.0.0.0 --port 3000"

echo Waiting 3 seconds for servers to warm up...
timeout /t 3 /nobreak >nul

echo Opening browser at http://localhost:3000 ...
start http://localhost:3000

echo =====================================================================
echo Shortify is running!
echo Desktop Browser: http://localhost:3000
echo You can leave this launcher open or minimize it.
echo To stop Shortify, close the two minimized windows in your taskbar.
echo =====================================================================
pause
