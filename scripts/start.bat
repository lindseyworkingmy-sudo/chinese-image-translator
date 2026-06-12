@echo off
REM Chinese Image Translator - Quick Start (Windows)

echo.
echo ╔═══════════════════════════════════════════════════╗
echo ║     Chinese Image Translator v2.0                 ║
echo ║     Setup ^& Start                                 ║
echo ╚═══════════════════════════════════════════════════╝
echo.

REM Check Node.js
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ❌ Node.js is not installed!
    echo.
    echo Please install Node.js first:
    echo   1. Go to https://nodejs.org
    echo   2. Download the LTS version
    echo   3. Install and restart your terminal
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VERSION=%%i
echo ✅ Node.js %NODE_VERSION% found

REM Check .env file
cd /d "%~dp0.."

if not exist .env (
    echo.
    echo ⚠️  .env file not found. Creating from template...
    copy .env.example .env >nul
    echo.
    echo 📝 Please edit .env and add your API key:
    echo    - GEMINI_API_KEY (FREE!)
    echo    - Get yours at: https://aistudio.google.com/apikey
    echo.
    echo    Then run this script again.
    echo.
    pause
    exit /b 1
)

echo ✅ .env file found

REM Install dependencies
if not exist node_modules (
    echo.
    echo 📦 Installing dependencies...
    call npm install --production
    echo ✅ Dependencies installed
)

REM Start server
echo.
echo 🚀 Starting server...
echo.
node server.js
pause
