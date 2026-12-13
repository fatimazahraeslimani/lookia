@echo off
REM LOOKIA - ce PC sert de serveur (Docker + tunnel HTTPS Cloudflare gratuit, sans compte).
REM Laissez la fenetre ouverte. La fermer = LOOKIA n'est plus en ligne.
title LOOKIA - serveur
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serveur-lookia.ps1"
pause
