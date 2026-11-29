
$ErrorActionPreference = "Stop"

$ProjectRoot = $PSScriptRoot
$BackendVenv = Join-Path $ProjectRoot "backend\.venv\Scripts\python.exe"
$FrontendFolder = Join-Path $ProjectRoot "frontend"

if (!(Test-Path $BackendVenv)) {
    Write-Host "Backend environment not found. Please install backend dependencies first." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

if (!(Test-Path (Join-Path $FrontendFolder "node_modules"))) {
    Write-Host "Frontend dependencies not found. Please run npm ci inside the frontend folder first." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

Write-Host "Starting NEXT PATH AI..." -ForegroundColor Cyan

$Backend = Start-Process -FilePath $BackendVenv `
    -ArgumentList "-m uvicorn backend.main:app --host 127.0.0.1 --port 8000" `
    -WorkingDirectory $ProjectRoot -PassThru

Start-Sleep -Seconds 3

$Frontend = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run dev -- --host 127.0.0.1" `
    -WorkingDirectory $FrontendFolder -PassThru

Start-Sleep -Seconds 4
Start-Process "http://localhost:5173"

Write-Host ""
Write-Host "NEXT PATH AI is starting." -ForegroundColor Green
Write-Host "Backend PID: $($Backend.Id)"
Write-Host "Frontend PID: $($Frontend.Id)"
Write-Host "Keep this launcher window open. Close it to stop tracking the services; use stop.ps1 to stop them."


