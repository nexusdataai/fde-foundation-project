@echo off
REM From repo root: forwards to backend\scripts\install-editable.cmd (venv should be backend\.venv).
setlocal EnableExtensions
set "REPO=%~dp0"
set "REPO=%REPO:~0,-1%"
if not exist "%REPO%\backend\scripts\install-editable.cmd" (
  echo ERROR: Run from fde-foundation-project root after git checkout chapter-N.
  echo Expected: %REPO%\backend\scripts\install-editable.cmd
  exit /b 1
)
echo Using backend folder: %REPO%\backend
echo Tip: create the venv in backend, not repo root:
echo   cd backend
echo   py -3.12 -m venv .venv
echo   .\.venv\Scripts\activate.bat
echo.
call "%REPO%\backend\scripts\install-editable.cmd"
exit /b %ERRORLEVEL%