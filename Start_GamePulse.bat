@echo off
setlocal EnableDelayedExpansion
color 0b

:: Force the script to operate in the correct backend directory regardless of where it's launched from
cd /d "C:\Users\Hamza\Desktop\GamePulse\gamepulse"

echo ===================================================
echo     ___                   ____       __          
echo    / _ \___ ___ _  ___   / __ \__ __/ /__ ___    
echo   / // / _ `/  ' \/ -_) / /_/ / // / / _ `(_-^<   
echo  /____/\_,_/_/_/_/\__/ / .___/\_,_/_/\_, /___/   
echo                       /_/           /___/        
echo ===================================================
echo.
echo Initializing GamePulse Platform Ecosystem...
echo.

echo [1/4] Checking dependencies...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Failed to install NPM packages.
    pause
    exit /b %ERRORLEVEL%
)

echo [2/4] Syncing Database Schema and Indexes...
call npx prisma generate
call npx prisma db push --accept-data-loss
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Database sync failed.
    pause
    exit /b %ERRORLEVEL%
)

echo [3/4] Starting Background Intelligence Workers...
start "GamePulse - Workers" cmd /c "node scripts/workers.js"

echo [4/4] Launching Next.js UI & REST API...
echo System is fully operational. Opening browser...
echo.

:: Give the server a few seconds to boot up before opening the browser asynchronously
start "" cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:3000"

call npm run dev
