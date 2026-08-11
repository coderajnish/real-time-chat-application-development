@echo off
setlocal
cd /d "%~dp0"

echo.
echo ChatApp - local runner (Windows)
echo ---------------------------------
echo.

if not exist "server\node_modules" (
    echo Installing server dependencies...
    pushd server
    call npm install
    popd
)

if not exist "client\node_modules" (
    echo Installing client dependencies...
    pushd client
    call npm install
    popd
)

echo Starting backend  -^> http://localhost:5000
start "ChatApp Server" cmd /k "cd /d ""%~dp0server"" && npm run dev"

timeout /t 2 /nobreak >nul

echo Starting frontend -^> http://localhost:5173
start "ChatApp Client" cmd /k "cd /d ""%~dp0client"" && npm run dev"

echo.
echo Both servers started in new windows.
echo Open http://localhost:5173 in your browser.
echo Close the two new windows (or press Ctrl+C in each) to stop the servers.
echo.
pause
