@echo off
REM Install Incident Copilot backend into the active .venv (run after activate.bat).
setlocal EnableExtensions
pushd "%~dp0" || (
  echo ERROR: Could not open script folder: "%~dp0"
  exit /b 1
)
cd ..
if not exist "requirements.txt" (
  echo ERROR: requirements.txt not found in: %CD%
  echo Run this from backend after: git checkout chapter-1
  popd
  exit /b 1
)
python -m pip install -U pip setuptools wheel
if errorlevel 1 goto :fail
python -m pip install -r requirements.txt
if errorlevel 1 goto :fail
python -m pip install -e . --no-deps
if errorlevel 1 goto :fail
echo.
echo Installed. Start API:
echo   set PYTHONPATH=src
echo   set UVICORN_RELOAD=1
echo   set UVICORN_HOST=127.0.0.1
echo   python -m serve
popd
endlocal
exit /b 0

:fail
echo.
echo Install failed. Try manually from backend folder:
echo   python -m pip install -U pip setuptools wheel
echo   python -m pip install -r requirements.txt
echo   python -m pip install -e . --no-deps
popd
endlocal
exit /b 1