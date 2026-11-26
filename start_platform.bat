@echo off
setlocal
cd /d "%~dp0"

echo ============================================================
echo   Project Cyclops - WoZ & Controlled Evaluation Platform
echo   University of Fribourg | UCD HS26 | VCNL
echo ============================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
    echo Starting local server with Python at http://127.0.0.1:8080 ...
    start "" "http://127.0.0.1:8080"
    python serve.py
    goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
    echo Starting local server with py -3 at http://127.0.0.1:8080 ...
    start "" "http://127.0.0.1:8080"
    py -3 serve.py
    goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
    echo Python not found. Falling back to static npx serve (direct browser API mode)...
    start "" "http://localhost:8080"
    npx --yes serve -l 8080
    goto :eof
)

echo [ERROR] Neither Python 3 nor Node.js (npx) was found on PATH.
echo Please install Python 3 (recommended for the Gemini TTS proxy) and re-run.
pause
