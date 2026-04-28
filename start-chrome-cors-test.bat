@echo off
setlocal

set "CHROME_EXE="

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  set "CHROME_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
)

if not defined CHROME_EXE if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  set "CHROME_EXE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
)

if not defined CHROME_EXE if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
  set "CHROME_EXE=%LocalAppData%\Google\Chrome\Application\chrome.exe"
)

if not defined CHROME_EXE (
  echo Chrome was not found. Please install Chrome or update this script with your chrome.exe path.
  pause
  exit /b 1
)

set "PROFILE_DIR=%~dp0.chrome-cors-profile"
set "PAGE=%~dp0index.html"

start "" "%CHROME_EXE%" ^
  --disable-web-security ^
  --disable-site-isolation-trials ^
  --user-data-dir="%PROFILE_DIR%" ^
  "%PAGE%"

endlocal
