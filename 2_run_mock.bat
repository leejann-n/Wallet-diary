@echo off
cd /d "%~dp0"
echo Python used:
where python
python --version
echo.
echo Starting mock app...
python mock_app.py
echo.
echo Exit code: %errorlevel%
echo (The window stays open so you can read any error above.)
pause
