# Shortify — Windows 11 One-Click Launcher
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "        Shortify — Local AI Video Clipping" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Checking environment..." -ForegroundColor Yellow

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
Set-Location $scriptDir

# 1. Check Python virtual environment
if (-not (Test-Path "$scriptDir\.venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Yellow
    python -m venv .venv
    & "$scriptDir\.venv\Scripts\pip" install -r requirements.txt
}

# 2. Start FastAPI Backend on port 8000
Write-Host "Starting Shortify Backend Engine on http://127.0.0.1:8000 ..." -ForegroundColor Green
$backendProc = Start-Process "$scriptDir\.venv\Scripts\uvicorn.exe" -ArgumentList "backend.main:app --host 127.0.0.1 --port 8000" -PassThru

# 3. Check if frontend node_modules exist, then start Vite frontend on port 3000
Set-Location "$scriptDir\frontend"
if (-not (Test-Path "node_modules")) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Yellow
    npm install
}

Write-Host "Starting Shortify UI on http://localhost:3000 ..." -ForegroundColor Green
Start-Process "http://localhost:3000"
& npx vite --port 3000

# Cleanup on exit
Stop-Process -Id $backendProc.Id -ErrorAction SilentlyContinue
