@echo off
setlocal
cd /d "%~dp0..\01_Frontend"
where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher not found. Install Python 3.11+.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:8080 in your browser.
py -m http.server 8080
pause
