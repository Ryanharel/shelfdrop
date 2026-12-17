$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting ShelfDrop AI on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Set-Location "$Root\backend"
& "$Root\backend\.venv\Scripts\uvicorn.exe" app.main:app --host 127.0.0.1 --port 8000
