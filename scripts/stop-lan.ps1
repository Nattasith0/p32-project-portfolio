$ErrorActionPreference = 'Stop'
$p32File = Join-Path $env:LOCALAPPDATA 'P32-LAN\managed-session.json'
if (-not (Test-Path -LiteralPath $p32File)) { Write-Output 'No background LAN session. For foreground sessions use Ctrl+C.'; exit 0 }
$p32State = Get-Content -Raw -LiteralPath $p32File | ConvertFrom-Json
$p32Root = Split-Path -Parent $PSScriptRoot
if ($p32State.Root -ne $p32Root) { throw 'LAN session belongs to another project.' }
$p32Process = Get-Process -Id $p32State.Pid -ErrorAction SilentlyContinue
if ($p32Process) {
    $p32Command = (Get-CimInstance Win32_Process -Filter "ProcessId=$($p32State.Pid)").CommandLine
    if ($p32Process.ProcessName -ne 'node' -or $p32Process.StartTime.ToUniversalTime().Ticks -ne ([datetime]$p32State.Started).ToUniversalTime().Ticks -or -not $p32Command.Contains((Join-Path $p32Root 'scripts\lan-dev.cjs'))) { throw 'Process identity changed. Refusing to stop it.' }
    & taskkill.exe /PID $p32State.Pid /T /F | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Unable to stop LAN process.' }
}
Remove-Item -LiteralPath $p32File
Write-Output 'P32 background LAN session stopped. Firewall rule unchanged.'