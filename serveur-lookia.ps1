# LOOKIA - ce PC sert de serveur : demarre Docker et LOOKIA, puis ouvre une adresse HTTPS publique (Cloudflare Quick Tunnel).
# Seul le port de l'application est expose : base de donnees, Grafana et Jenkins restent sur ce PC.
# L'adresse est ecrite dans LOOKIA-URL-PUBLIQUE.txt et change a chaque lancement.
# Le PC ne se met pas en veille tant que la fenetre est ouverte (fermer l'ecran d'un portable peut quand meme l'endormir).

Set-Location $PSScriptRoot
$UrlFile = Join-Path $PSScriptRoot 'LOOKIA-URL-PUBLIQUE.txt'
$Log     = Join-Path $env:TEMP 'lookia-tunnel.log'
$Backend = 'lookia-backend-1'
function Step($m) { Write-Host "-> $m" -ForegroundColor Cyan }
function Fail($m) { Write-Host $m -ForegroundColor Red; exit 1 }
function Test-Url($u) { try { (Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 15).StatusCode -eq 200 } catch { $false } }
function Test-Login($mail, $pass) {
    try {
        $body = @{ email = $mail; password = $pass } | ConvertTo-Json
        $r = Invoke-RestMethod "$Local/api/auth/login" -Method Post -Body $body -ContentType 'application/json' -Headers @{ Accept = 'application/json' }
        Invoke-RestMethod "$Local/api/auth/logout" -Method Post -Headers @{ Accept = 'application/json'; Authorization = "Bearer $($r.token)" } | Out-Null
        $true
    } catch { $false }
}

$port = '8080'
if (Test-Path .env) { Get-Content .env | ForEach-Object { if ($_ -match '^FRONTEND_PORT=(\d+)') { $port = $Matches[1] } } }
$Local = "http://localhost:$port"

$cf = @("${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $cf) { Fail 'cloudflared manque. Installez-le : winget install --id Cloudflare.cloudflared' }

# 1. Docker
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Step 'Demarrage de Docker Desktop...'
    Start-Process "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
    for ($i = 0; $i -lt 60; $i++) { Start-Sleep 5; docker info *> $null; if ($LASTEXITCODE -eq 0) { break } }
    if ($LASTEXITCODE -ne 0) { Fail 'Docker ne repond pas.' }
}

# 2. LOOKIA
Step 'Demarrage de LOOKIA...'
cmd /c "docker compose up -d mysql backend queue scheduler frontend 2>&1" | Out-Null
for ($i = 0; $i -lt 60 -and -not (Test-Url "$Local/api/health"); $i++) { Start-Sleep 3 }
if (-not (Test-Url "$Local/api/health")) { Fail "LOOKIA ne repond pas sur $Local." }

# 3. Jamais en ligne avec un mot de passe ecrit dans le README public
if (Test-Login 'admin@lookia.ma' 'Admin12345') { Fail 'Le compte admin@lookia.ma a encore son mot de passe par defaut. Changez-le (Mon profil), puis relancez.' }
if (Test-Login 'demo@lookia.ma' 'Demo12345') { Fail 'Les comptes de demonstration ont encore leur mot de passe public. Changez-le (Mon profil), puis relancez.' }

# 4. Pas de mise en veille pendant que la fenetre est ouverte (aucun reglage Windows n'est modifie)
Add-Type -Namespace Lookia -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
[void][Lookia.Power]::SetThreadExecutionState([uint32]2147483649)

# 5. Tunnel, rouvert tout seul s'il s'arrete ou ne repond plus
$tunnel = $null
try {
    while ($true) {
        Step 'Ouverture de l''adresse publique...'
        Remove-Item $Log -ErrorAction SilentlyContinue
        $tunnel = Start-Process $cf -ArgumentList "tunnel --no-autoupdate --url $Local --logfile `"$Log`"" -WindowStyle Hidden -PassThru
        $url = $null
        for ($i = 0; $i -lt 60 -and -not $url -and -not $tunnel.HasExited; $i++) {
            Start-Sleep 1
            $m = Select-String -Path $Log -Pattern 'https://[a-z0-9]+(-[a-z0-9]+)+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($m) { $url = $m.Matches[0].Value }
        }
        if ($url) {
            $start = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds(); $fails = 0; $tick = 0; $shown = $false
            while (-not $tunnel.HasExited -and $fails -lt 5) {
                # LOOKIA suit l'adresse publique tant que ce battement continue (App\Services\Tunnel)
                $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
                $json = @{ url = $url; full = $true; app = $true; started_at = $start; heartbeat = $now } | ConvertTo-Json -Compress
                $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
                docker exec $Backend sh -c "echo $b64 | base64 -d > storage/app/tunnel.tmp && mv storage/app/tunnel.tmp storage/app/tunnel.json" *> $null
                if ($tick % 6 -eq 0) {
                    if (Test-Url "$url/api/health") {
                        $fails = 0
                        if (-not $shown) {
                            $shown = $true
                            [IO.File]::WriteAllText($UrlFile, "$url`r`n")
                            Write-Host "`n  LOOKIA est en ligne : $url`n" -ForegroundColor Green
                            Write-Host '  Adresse copiee dans LOOKIA-URL-PUBLIQUE.txt. Laissez cette fenetre ouverte.'
                        }
                    } else { $fails++ }
                }
                $tick++
                Start-Sleep 10
            }
        }
        if (-not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
        Step 'Adresse perdue : nouvelle tentative dans 10 s (elle va changer).'
        Start-Sleep 10
    }
} finally {
    if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
    docker exec $Backend rm -f storage/app/tunnel.json *> $null
    Remove-Item $UrlFile -ErrorAction SilentlyContinue
    [void][Lookia.Power]::SetThreadExecutionState([uint32]2147483648)
}
