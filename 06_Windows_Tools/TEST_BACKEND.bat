@echo off
setlocal
cd /d "%~dp0..\02_Backend"
if not exist .venv\Scripts\python.exe (
  echo Run SETUP_BACKEND.bat first.
  pause
  exit /b 1
)
.venv\Scripts\python.exe -m pytest -q
pause
