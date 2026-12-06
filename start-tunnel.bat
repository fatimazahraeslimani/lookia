@echo off
REM LOOKIA - tunnel HTTPS Cloudflare gratuit (sans compte) pour publier sur Instagram / TikTok en local.
REM N'expose QUE les images publiques (lecture seule). Laissez la fenetre ouverte ; Ctrl+C pour arreter.
REM Pour les retours OAuth (connexion Instagram/TikTok), lancez : start-tunnel.bat --full
REM Prerequis (une seule fois) : winget install --id Cloudflare.cloudflared

set "PHP=%LOCALAPPDATA%\Microsoft\WinGet\Packages\PHP.PHP.8.3_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe"
cd /d "%~dp0backend"
"%PHP%" artisan lookia:tunnel %*
pause
