param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('start', 'reset', 'stop', 'status')]
    [string]$Action,
    [ValidateRange(1024, 65535)]
    [int]$Port = 8501
)

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.fintrack-run'
$state = Join-Path $runtime "$Port.json"
$url = "http://127.0.0.1:$Port"
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'

function Get-FinTrackProcess {
    if (-not (Test-Path -LiteralPath $state)) { return }
    $record = Get-Content -Raw -LiteralPath $state | ConvertFrom-Json
    $process = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
    if ($process -and $process.StartTime.ToUniversalTime().Ticks.ToString() -eq $record.started) {
        return $process
    }
}

function Stop-FinTrack {
    $process = Get-FinTrackProcess
    if ($process) {
        # Windows virtual environments can launch a child Python process.
        taskkill.exe /PID $process.Id /T /F | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Could not stop FinTrack.' }
        if (-not $process.WaitForExit(5000)) { throw 'FinTrack did not exit in time.' }
    }
    if (Test-Path -LiteralPath $state) { Remove-Item -LiteralPath $state }
}

function Start-FinTrack {
    if (Get-FinTrackProcess) { "FinTrack is already running at $url"; return }
    if (-not (Test-Path -LiteralPath $python)) { throw 'Set up .venv first (see README.md).' }
    $probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $Port)
    try { $probe.Start() } catch { throw "Port $Port is unavailable. No process was stopped." } finally { $probe.Stop() }
    $stdout = Join-Path $runtime "$Port.stdout.log"
    $stderr = Join-Path $runtime "$Port.stderr.log"
    $process = Start-Process -FilePath $python -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru `
        -ArgumentList '-m', 'streamlit', 'run', 'app.py', '--server.headless=true', '--server.address=127.0.0.1', "--server.port=$Port" `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    @{pid = $process.Id; started = $process.StartTime.ToUniversalTime().Ticks.ToString()} |
        ConvertTo-Json | Set-Content -LiteralPath $state -Encoding UTF8
    $deadline = (Get-Date).AddSeconds(20)
    do {
        if ($process.HasExited) { break }
        try {
            $health = Invoke-WebRequest -UseBasicParsing -Uri "$url/_stcore/health" -TimeoutSec 2
            if ($health.Content -eq 'ok') { "FinTrack is running at $url"; return }
        } catch { Start-Sleep -Milliseconds 200 }
    } while ((Get-Date) -lt $deadline)
    Stop-FinTrack
    throw "FinTrack did not become ready. Check $stderr"
}

New-Item -Path $runtime -ItemType Directory -Force | Out-Null
$lock = [IO.File]::Open((Join-Path $runtime "$Port.lock"), 'OpenOrCreate', 'ReadWrite', 'None')
try {
    switch ($Action) {
        'start' { Start-FinTrack }
        'reset' { Stop-FinTrack; Start-FinTrack }
        'stop' { Stop-FinTrack; 'FinTrack is stopped.' }
        'status' {
            if (Get-FinTrackProcess) { "FinTrack process is running at $url" }
            else { 'FinTrack is stopped.' }
        }
    }
} finally { $lock.Dispose() }
