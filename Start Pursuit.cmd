@echo off
setlocal
cd /d "%~dp0"
if not exist "private\build\out\index.html" (
  echo Build the private dashboard first using npm run build:private
  pause
  exit /b 1
)
set "ENABLE_EMAIL=no"
echo Pursuit UAT - local only, email delivery disabled.
if exist ".venv\pursuit\Scripts\python.exe" (
  ".venv\pursuit\Scripts\python.exe" scripts\desktop.py
) else (
  python scripts\desktop.py
)
if errorlevel 1 pause
