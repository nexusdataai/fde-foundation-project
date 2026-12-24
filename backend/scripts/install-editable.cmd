@echo off
REM Install Incident Copilot backend into the active .venv (run after activate.bat).
setlocal
cd /d "%~dp0.."
python -m pip install -U pip setuptools wheel
if errorlevel 1 exit /b 1
python -m pip install -r requirements.txt
if errorlevel 1 exit /b 1
python -m pip install -e . --no-deps
if errorlevel 1 exit /b 1
echo.
echo Installed. Start API:
echo   set PYTHONPATH=src
echo   set UVICORN_RELOAD=1
echo   set UVICORN_HOST=127.0.0.1
echo   python -m serve
endlocal