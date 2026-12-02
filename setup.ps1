# AI Sports Highlight Generator — Automated Setup Script (Windows PowerShell)
# Run from the project root: .\setup.ps1

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "  AI Sports Highlight Generator - Project Setup" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check Node.js & npm
Write-Host "[1/5] Checking Node.js and npm..." -ForegroundColor Yellow
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js is not installed. Download LTS from https://nodejs.org/ and re-run."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Error "npm is not installed. Reinstall Node.js LTS from https://nodejs.org/."
}
Write-Host "  Node: $(node --version) | npm: $(npm --version)" -ForegroundColor Green

# 2. Check Python (optional for standalone ai-engine)
Write-Host "[2/5] Checking Python (optional AI Engine)..." -ForegroundColor Yellow
$hasPython = $false
if (Get-Command python -ErrorAction SilentlyContinue) {
    $hasPython = $true
    Write-Host "  Python: $(python --version)" -ForegroundColor Green
} else {
    Write-Host "  Python not found on PATH (web app still runs without it; install Python 3.11+ for ai-engine)." -ForegroundColor DarkYellow
}

# 3. Install Backend dependencies & initialize SQLite DB
Write-Host "[3/5] Setting up Backend (Node.js + Express + SQLite)..." -ForegroundColor Yellow
Push-Location (Join-Path $ProjectRoot "backend")
try {
    if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
        Copy-Item ".env.example" ".env"
        Write-Host "  Created backend\.env from .env.example" -ForegroundColor Green
    }
    npm install
    node -e "const { dbReady } = require('./database/db'); dbReady.then(() => { console.log('  SQLite DB initialized successfully.'); process.exit(0); });"
} finally {
    Pop-Location
}

# 4. Install Frontend dependencies
Write-Host "[4/5] Setting up Frontend (React + Vite)..." -ForegroundColor Yellow
Push-Location (Join-Path $ProjectRoot "frontend")
try {
    npm install
} finally {
    Pop-Location
}

# 5. Install Python AI Engine dependencies (if Python is available)
Write-Host "[5/5] Setting up Python AI Engine..." -ForegroundColor Yellow
if ($hasPython) {
    Push-Location (Join-Path $ProjectRoot "ai-engine")
    try {
        python -m pip install -r requirements.txt
    } catch {
        Write-Host "  Standard pip install failed; retrying with --break-system-packages..." -ForegroundColor DarkYellow
        python -m pip install -r requirements.txt --break-system-packages
    } finally {
        Pop-Location
    }
} else {
    Write-Host "  Skipped ai-engine pip install (Python not found)." -ForegroundColor DarkYellow
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  Setup Complete!" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
Write-Host "To run the project, open 2 terminals:"
Write-Host "  Terminal 1 (Backend):  cd backend && npm run dev"
Write-Host "  Terminal 2 (Frontend): cd frontend && npm run dev"
Write-Host ""
Write-Host "Then open http://localhost:3000 in your browser." -ForegroundColor Cyan
