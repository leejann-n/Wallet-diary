@echo off
cd /d "%~dp0"
echo Starting wallet ledger server...
python server.py
echo.
echo Exit code: %errorlevel%
echo (The window stays open so you can read any error above.)
pause
