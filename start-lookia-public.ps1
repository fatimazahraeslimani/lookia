# LOOKIA - mise en ligne publique gratuite (Cloudflare Quick Tunnel, sans compte ni carte).
# Lance (si besoin) MySQL XAMPP, l'API Laravel, la file d'attente, le planificateur, compile React,
# le sert avec « vite preview » (port 4173, qui relaie /api et /storage vers Laravel) et ouvre UN tunnel
# HTTPS vers ce seul port. MySQL, .env et le serveur de dev ne sont jamais exposés.
# L'adresse publique s'affiche à la fin et est copiée dans LOOKIA-URL-PUBLIQUE.txt.
# Relancer ce script = nouvelle adresse. Fermer la fenêtre (ou Ctrl+C) = l'application n'est plus en ligne.

$ErrorActionPreference = 'Stop'
$Root     = $PSScriptRoot
$Backend  = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'
$Php      = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages\PHP.PHP.8.3_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe'
$env:PATH = "C:\Program Files\nodejs;C:\Program Files (x86)\cloudflared;$env:PATH"

function Test-Port([int]$Port) {
    [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}
function Wait-Port([int]$Port, [int]$Seconds, [string]$Name) {
    for ($i = 0; $i -lt $Seconds; $i++) { if (Test-Port $Port) { return } ; Start-Sleep 1 }
    throw "$Name ne répond pas sur le port $Port."
}
function Test-Artisan([string]$Arg) {
    [bool](Get-CimInstance Win32_Process -Filter "Name='php.exe'" | Where-Object { $_.CommandLine -like "*artisan $Arg*" })
}
function Step([string]$Msg) { Write-Host "-> $Msg" -ForegroundColor Cyan }

if (-not (Test-Path $Php)) { throw "PHP 8.3 introuvable : $Php" }
if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    Step 'Installation de cloudflared (gratuit)...'
    winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements --silent | Out-Null
}

# 1. MySQL (XAMPP, port 3307 - reste local, jamais tunnelisé)
if (-not (Test-Port 3307)) {
    Step 'Démarrage de MySQL (XAMPP)...'
    Start-Process -FilePath 'C:\xampp\mysql_start.bat' -WorkingDirectory 'C:\xampp' -WindowStyle Minimized
    Wait-Port 3307 40 'MySQL'
}
Step 'MySQL OK (port 3307, local uniquement)'

# 2. Lien public/storage (images)
if (-not (Test-Path (Join-Path $Backend 'public\storage'))) {
    Push-Location $Backend; & $Php artisan storage:link; Pop-Location
}

# 3. Services Laravel (uniquement ceux qui ne tournent pas déjà ; rappelé chaque minute par la surveillance)
function Start-Services {
    if (-not (Test-Port 3307)) {
        Start-Process -FilePath 'C:\xampp\mysql_start.bat' -WorkingDirectory 'C:\xampp' -WindowStyle Minimized
        Wait-Port 3307 40 'MySQL'
    }
    if (-not (Test-Port 8000)) {
        Step 'Démarrage de l''API Laravel...'
        Start-Process -FilePath $Php -ArgumentList 'artisan', 'serve' -WorkingDirectory $Backend -WindowStyle Minimized
        Wait-Port 8000 30 'API Laravel'
    }
    if (-not (Test-Artisan 'queue:work')) {
        Start-Process -FilePath $Php -ArgumentList 'artisan', 'queue:work', '--timeout=600' -WorkingDirectory $Backend -WindowStyle Minimized
    }
    if (-not (Test-Artisan 'schedule:work')) {
        Start-Process -FilePath $Php -ArgumentList 'artisan', 'schedule:work' -WorkingDirectory $Backend -WindowStyle Minimized
    }
}
Start-Services
Step 'API, file d''attente et planificateur OK'

# 4. Frontend compilé (production) servi sur le port 4173
Step 'Compilation de l''application React...'
Push-Location $Frontend
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'La compilation React a échoué.' }
} finally { Pop-Location }
if (Test-Port 4173) {
    # Un ancien « vite preview » sert peut-être une version précédente : on le remplace
    Get-NetTCPConnection -LocalPort 4173 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
    Start-Sleep 1
}
function Start-Preview {
    if (-not (Test-Port 4173)) {
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npm run preview' -WorkingDirectory $Frontend -WindowStyle Minimized
        Wait-Port 4173 30 'vite preview'
    }
}
Start-Preview
Step 'Application servie localement sur http://127.0.0.1:4173'

# 5. Tunnel Cloudflare, surveillé en continu.
#    Chaque minute : services locaux relancés s'ils se sont arrêtés, et test de l'adresse publique.
#    Si le tunnel s'arrête ou si l'adresse ne répond plus 3 fois de suite (adresse expirée côté Cloudflare),
#    il est relancé automatiquement : la nouvelle adresse est écrite dans LOOKIA-URL-PUBLIQUE.txt.
$UrlFile = Join-Path $Root 'LOOKIA-URL-PUBLIQUE.txt'
$LogFile = Join-Path $Root 'backend\storage\logs\lookia-public.log'
function Log([string]$Msg) {
    $line = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $Msg
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
    Write-Host $line
}
function Test-Public([string]$Url) {
    try { (Invoke-WebRequest -Uri "$Url/api/health" -UseBasicParsing -TimeoutSec 20).StatusCode -eq 200 } catch { $false }
}
function Stop-Tunnel {
    # Le tunnel de LOOKIA uniquement (commande artisan et son cloudflared vers le port 4173)
    Get-CimInstance Win32_Process | Where-Object {
        ($_.Name -eq 'php.exe' -and $_.CommandLine -like '*artisan lookia:tunnel*') -or
        ($_.Name -eq 'cloudflared.exe' -and $_.CommandLine -like '*127.0.0.1:4173*')
    } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

Set-Location $Backend
Stop-Tunnel  # un tunnel resté d'un lancement précédent a une adresse qui n'est plus valable
while ($true) {
    Step 'Ouverture du tunnel public Cloudflare...'
    $started = Get-Date
    $tunnel = Start-Process -FilePath $Php -ArgumentList 'artisan', 'lookia:tunnel', '--app' -WorkingDirectory $Backend -NoNewWindow -PassThru
    $url = $null; $fails = 0
    while (-not $tunnel.HasExited) {
        Start-Sleep 60
        try { Start-Services; Start-Preview } catch { Log "Service local indisponible : $($_.Exception.Message)" }
        if (-not $url -and (Test-Path $UrlFile) -and (Get-Item $UrlFile).LastWriteTime -ge $started) {
            $url = (Get-Content $UrlFile -TotalCount 1).Trim()
            Log "En ligne : $url"
        }
        if (-not $url) { continue }
        if (Test-Public $url) { $fails = 0 } else { $fails++ ; Log "Adresse publique sans réponse ($fails/3)" }
        if ($fails -ge 3) { Log 'Tunnel relancé : adresse expirée ou injoignable.'; Stop-Tunnel; break }
    }
    Stop-Tunnel
    Log 'Tunnel arrêté, nouvelle tentative dans 10 s (nouvelle adresse).'
    Start-Sleep 10
}
