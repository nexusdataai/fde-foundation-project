@echo off
REM FDE Foundation — start backend API (delegates to PowerShell).
setlocal EnableExtensions
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-backend.ps1" %*
exit /b %ERRORLEVEL%