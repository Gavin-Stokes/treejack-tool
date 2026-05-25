@echo off
SET PATH=C:\Program Files\nodejs;%PATH%
echo Node: && node --version
echo npm: && npm --version

echo.
echo === Installing server dependencies ===
cd /d "%~dp0server"
npm install
if errorlevel 1 goto error

echo.
echo === Seeding database ===
npm run seed

echo.
echo === Installing client dependencies ===
cd /d "%~dp0client"
npm install
if errorlevel 1 goto error

echo.
echo =============================================
echo  All done! To start the app:
echo.
echo  Build for production:
echo    cd client ^&^& npm run build
echo    cd ..\server ^&^& npm start
echo    Then open http://localhost:3001
echo.
echo  OR for development (2 terminals):
echo    Terminal 1: cd server ^&^& npm run dev
echo    Terminal 2: cd client ^&^& npm run dev
echo    Then open http://localhost:5173
echo =============================================
goto end

:error
echo.
echo ERROR: npm install failed. See output above.
exit /b 1

:end
