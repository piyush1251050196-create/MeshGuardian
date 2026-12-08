@echo off
cd /d "%~dp0"
if not exist .venv (
  echo Virtual environment not found. Follow README.md installation steps first.
  pause
  exit /b 1
)
call .venv\Scripts\activate.bat
python app.py
pause
