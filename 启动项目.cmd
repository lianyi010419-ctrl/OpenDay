@echo off
setlocal
cd /d "%~dp0"
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||a===22&&b>=14?0:1)"
if errorlevel 1 (
  echo Please install Node.js 22.14+ or 24 LTS.
  pause
  exit /b 1
)
if not exist "node_modules\express\package.json" goto setup
if not exist "teamflow\web\dist\index.html" goto setup
if not exist "boardroom\dist\index.html" goto setup
goto run
:setup
call npm.cmd run setup
if errorlevel 1 (
  echo Setup failed. Check your npm registry and network.
  pause
  exit /b 1
)
:run
if /i "%~1"=="--check" (
  node --test
  exit /b
)
echo Keep this window open. Press Ctrl+C to stop.
node server.js --open
pause
