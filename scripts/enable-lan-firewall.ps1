param([Parameter(Mandatory=$true)][string]$LanAddress)
$ErrorActionPreference = 'Stop'
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Run this script from PowerShell as Administrator.'
}
if ($LanAddress -notmatch '^(10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)$' -or
    -not (Get-NetIPAddress -AddressFamily IPv4 | Where-Object IPAddress -eq $LanAddress)) {
    throw 'Expected a private IPv4 address assigned to this computer.'
}
$p32Node = (Get-Command node.exe).Source
$p32Name = 'P32-LAN-Web-5173'
if (Get-NetFirewallRule -Name $p32Name -ErrorAction SilentlyContinue) {
    Set-NetFirewallRule -Name $p32Name -Enabled True -Direction Inbound -Action Allow -Profile Any -Protocol TCP -LocalPort 5173 -LocalAddress $LanAddress -RemoteAddress LocalSubnet -Program $p32Node | Out-Null
} else {
    New-NetFirewallRule -Name $p32Name -DisplayName 'P32 LAN web testing (local subnet only)' -Direction Inbound -Action Allow -Enabled True -Profile Any -Protocol TCP -LocalPort 5173 -LocalAddress $LanAddress -RemoteAddress LocalSubnet -Program $p32Node | Out-Null
}
Write-Output "Allowed TCP 5173 on $LanAddress for local-subnet clients only."
