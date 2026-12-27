@echo off
setlocal
cd /d "%~dp0"

set "PORT=8000"
set "URL=http://localhost:%PORT%/index.html"

rem 1) Check that Python is available.
python --version >nul 2>&1
if errorlevel 1 (
  echo [electrician-sim] Python was not found. Install Python 3 and add it to PATH, then run this file again.
  pause
  exit /b 1
)

rem 2) If a local server is already listening on the port, just open the page.
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul 2>&1
if not errorlevel 1 (
  echo Local server is already running on port %PORT%. Opening %URL% ...
  start "" "%URL%"
  exit /b 0
)

rem 3) Start the static server (python -m http.server) in a minimized window; close that window to stop it.
echo Starting local server: python -m http.server %PORT%
start "electrician-sim server" /min /D "%~dp0" cmd /k "python -m http.server %PORT%"

rem 4) Wait until the server accepts connections (up to ~10 seconds), then open the default browser.
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 50;$i++){ try { $c=New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1',%PORT%); $c.Close(); $ok=$true; break } catch { Start-Sleep -Milliseconds 200 } }; if($ok){exit 0}else{exit 1}" >nul 2>&1
if errorlevel 1 (
  echo [electrician-sim] The local server did not start in time. See the "electrician-sim server" window for details.
  pause
  exit /b 1
)

start "" "%URL%"
exit /b 0
