# ChatApp - local runner (Windows PowerShell)
# Usage: right-click > "Run with PowerShell", or:
#        powershell -ExecutionPolicy Bypass -File start.ps1

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host ""
Write-Host "ChatApp - local runner (Windows)" -ForegroundColor Cyan
Write-Host "---------------------------------" -ForegroundColor Cyan
Write-Host ""

if (-not (Test-Path "server\node_modules")) {
    Write-Host "Installing server dependencies..."
    Push-Location server
    npm install
    Pop-Location
}

if (-not (Test-Path "client\node_modules")) {
    Write-Host "Installing client dependencies..."
    Push-Location client
    npm install
    Pop-Location
}

Write-Host "Starting backend  -> http://localhost:5000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot\server'; npm run dev"

Start-Sleep -Seconds 2

Write-Host "Starting frontend -> http://localhost:5173"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot\client'; npm run dev"

Write-Host ""
Write-Host "Both servers started in new windows."
Write-Host "Open http://localhost:5173 in your browser." -ForegroundColor Green
Write-Host "Close the two new windows (or press Ctrl+C in each) to stop the servers."
Write-Host ""
