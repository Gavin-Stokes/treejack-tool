@echo off
SET PATH=C:\Program Files\nodejs;%PATH%
cd /d "%~dp0server"
echo Cleaning old node_modules and database...
rmdir /s /q node_modules 2>nul
del /f /q treejack.db 2>nul
echo Installing server dependencies...
npm install
if errorlevel 1 (
  echo.
  echo Install failed - see errors above
  pause
  exit /b 1
)
echo.
echo === Seeding database ===
npm run seed
echo.
echo Done! You can now run start-server.bat
pause
