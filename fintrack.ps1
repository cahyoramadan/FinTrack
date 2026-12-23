param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('start', 'stop', 'status', 'reset')]
    [string]$Action,
    [ValidateRange(1024, 65535)]
    [int]$Port = 8501
)

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.fintrack-run'
$statePath = Join-Path $runtime "$Port.json"
$url = "http://127.0.0.1:$Port"
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'

function Get-FinTrackProcess {
    if (-not (Test-Path -LiteralPath $statePath)) { return }
    try { $record = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json }
    catch { return }
    $process = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
    if ($process -and $process.StartTime.ToUniversalTime().Ticks.ToString() -eq $record.started) {
        return $process
    }
}

function Stop-FinTrack {
    $process = Get-FinTrackProcess
    if ($process) {
        taskkill.exe /PID $process.Id /T /F | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Could not stop the recorded FinTrack server.' }
    }
    if (Test-Path -LiteralPath $statePath) { Remove-Item -LiteralPath $statePath -Force }
}

function Start-FinTrack {
    if (Get-FinTrackProcess) {
        $record = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
        "FinTrack is already running. Open $($record.url)"
        return
    }
    if (-not (Test-Path -LiteralPath $python)) { throw 'Create .venv and install backend/requirements.txt first (see README.md).' }
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'frontend\dist\index.html'))) { throw 'Build frontend first: npm --prefix frontend run build' }
    $probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Any, $Port)
    try { $probe.Start() }
    catch { throw "Port $Port is already in use. No process was stopped." }
    finally { $probe.Stop() }

    $stdout = Join-Path $runtime "$Port.stdout.log"
    $stderr = Join-Path $runtime "$Port.stderr.log"
    $process = Start-Process -FilePath $python -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru `
        -ArgumentList @('-m', 'backend.app', '--port', "$Port") `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    $deadline = (Get-Date).AddSeconds(25)
    $appUrl = $null
    do {
        if ($process.HasExited) { break }
        try {
            $health = Invoke-WebRequest -UseBasicParsing -Uri "$url/health" -TimeoutSec 2
            if ($health.StatusCode -eq 200) {
                $line = Get-Content -LiteralPath $stdout | Where-Object { $_ -like 'Buka http://*' } | Select-Object -Last 1
                if ($line) { $appUrl = $line.Substring(5).Trim(); break }
            }
        } catch { Start-Sleep -Milliseconds 250 }
    } while ((Get-Date) -lt $deadline)
    if (-not $appUrl) {
        if (-not $process.HasExited) {
            taskkill.exe /PID $process.Id /T /F | Out-Null
        }
        throw "FinTrack did not become ready. Check $stderr"
    }
    @{ pid = $process.Id; started = $process.StartTime.ToUniversalTime().Ticks.ToString(); url = $appUrl } |
        ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
    "FinTrack is running. Open $appUrl"
}

New-Item -Path $runtime -ItemType Directory -Force | Out-Null
$lockPath = Join-Path $runtime "$Port.lock"
$lock = [IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None')
try {
    switch ($Action) {
        'start' { Start-FinTrack }
        'stop' { Stop-FinTrack; 'FinTrack is stopped.' }
        'reset' { Stop-FinTrack; Start-FinTrack }
        'status' {
            if (Get-FinTrackProcess) {
                $record = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
                "FinTrack is running. Open $($record.url)"
            } else { 'FinTrack is stopped.' }
        }
    }
} finally { $lock.Dispose() }
