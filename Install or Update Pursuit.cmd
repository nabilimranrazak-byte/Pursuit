@echo off
setlocal
cd /d "%~dp0"
echo Preparing Pursuit for Windows. Requires Node 22 and Python 3.11.
if not exist ".venv\pursuit\Scripts\python.exe" python -m venv .venv\pursuit
if errorlevel 1 goto fail
".venv\pursuit\Scripts\python.exe" -m pip install -r backend\requirements.txt
if errorlevel 1 goto fail
call npm ci
if errorlevel 1 goto fail
call npm run build:private
if errorlevel 1 goto fail
echo Installed. Existing private workspace retained.
call "Start Pursuit.cmd"
exit /b
:fail
echo Installation stopped. See the message above. The private database was not reset.
pause
exit /b 1
