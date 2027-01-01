@echo off
REM FDE Foundation — start Vite frontend (delegates to PowerShell).
setlocal EnableExtensions
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-frontend.ps1" %*
exit /b %ERRORLEVEL%