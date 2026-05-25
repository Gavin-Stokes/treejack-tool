@echo off
SET PATH=C:\Program Files\nodejs;%PATH%
cd /d "%~dp0client"
echo Working in: %CD%
echo.
echo Installing client dependencies...
call npm install
echo.
echo Exit code: %ERRORLEVEL%
echo.
echo Done - press any key to close
pause
