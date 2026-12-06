@echo off
REM LOOKIA - mise en ligne publique (Cloudflare Quick Tunnel gratuit, sans compte).
REM Double-cliquez : tout demarre, l'adresse HTTPS publique s'affiche (et dans LOOKIA-URL-PUBLIQUE.txt).
REM Laissez cette fenetre ouverte. Fermez-la pour mettre LOOKIA hors ligne ; relancez pour une nouvelle adresse.
title LOOKIA - en ligne
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-lookia-public.ps1"
pause
