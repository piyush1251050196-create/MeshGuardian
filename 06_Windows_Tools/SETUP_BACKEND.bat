@echo off
setlocal
cd /d "%~dp0..\02_Backend"
where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher "py" was not found. Install Python 3.11+ and enable Add to PATH.
  pause
  exit /b 1
)
if not exist .venv (
  py -3 -m venv .venv
  if errorlevel 1 goto failed
)
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt
if not exist .env copy .env.example .env
if not exist secrets mkdir secrets
echo.
echo Setup complete. Edit 02_Backend\.env before connecting Firebase or serial hardware.
pause
exit /b 0
:failed
echo Backend setup failed.
pause
exit /b 1
