@echo off
cd /d "%~dp0"
echo Installing required packages (first time only)...
python -m pip install -r requirements.txt
echo.
echo Done. If you see errors above, copy them and ask for help.
pause
