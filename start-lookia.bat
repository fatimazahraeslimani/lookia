@echo off
REM LOOKIA - lance le backend, la file d'attente, le planificateur et le frontend.
REM Prerequis : MySQL de XAMPP demarre (port 3307).
REM Publication Instagram/TikTok en local : lancez aussi start-tunnel.bat (tunnel HTTPS gratuit).

set "PHP=%LOCALAPPDATA%\Microsoft\WinGet\Packages\PHP.PHP.8.3_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe"
set "PATH=C:\Program Files\nodejs;%PATH%"
set "ROOT=%~dp0"

REM Lien public/storage -> storage/app/public (jonction Windows ; sans lui, les images ne s'affichent pas)
if not exist "%ROOT%backend\public\storage\" (
  pushd "%ROOT%backend" & "%PHP%" artisan storage:link & popd
)

start "LOOKIA API"       /D "%ROOT%backend"  "%PHP%" artisan serve
start "LOOKIA Queue"     /D "%ROOT%backend"  "%PHP%" artisan queue:work --timeout=600
start "LOOKIA Scheduler" /D "%ROOT%backend"  "%PHP%" artisan schedule:work
start "LOOKIA Frontend"  /D "%ROOT%frontend" cmd /k npm run dev

timeout /t 6 >nul
start http://localhost:5173
