// The Windows helper: one double-clickable .cmd with PowerShell embedded after a marker.
// It installs yt-dlp/ffmpeg/deno if needed, then polls the website for YouTube work.
const PS = String.raw`
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Server = '__SERVER__'
$Key = '__KEY__'
$H = @{ 'x-helper-key' = $Key }
$work = Join-Path $env:LOCALAPPDATA 'YotoStudioHelper'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$utf8 = New-Object Text.UTF8Encoding $false

function Say($m, $c = 'Gray') { Write-Host ('[{0}] {1}' -f (Get-Date -Format 'HH:mm:ss'), $m) -ForegroundColor $c }
function RefreshPath { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
function Need($cmd, $id) {
  if (Get-Command $cmd -ErrorAction SilentlyContinue) { return $true }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { Say "winget is missing - please install '$id' manually" 'Red'; return $false }
  Say "Installing $id (one time only, Windows may ask for permission) ..." 'Cyan'
  winget install --id $id -e --accept-source-agreements --accept-package-agreements | Out-Null
  RefreshPath
  return [bool](Get-Command $cmd -ErrorAction SilentlyContinue)
}
function Api($method, $path, $body) {
  $u = $Server + $path
  if ($null -ne $body) {
    $j = $body | ConvertTo-Json -Depth 6 -Compress
    return Invoke-RestMethod -Method $method -Uri $u -Headers $H -ContentType 'application/json; charset=utf-8' -Body ($utf8.GetBytes($j)) -TimeoutSec 60
  }
  return Invoke-RestMethod -Method $method -Uri $u -Headers $H -TimeoutSec 60
}

Clear-Host
Write-Host ''
Write-Host '  Yoto Studio - YouTube helper' -ForegroundColor Yellow
Write-Host '  Keep this window open while the website shows YouTube tracks in progress.' -ForegroundColor Yellow
Write-Host '  It keeps the computer awake by itself. Close it any time; nothing is lost.' -ForegroundColor Yellow
Write-Host ''
try {
  Add-Type -Namespace YotoHelper -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
  [YotoHelper.Power]::SetThreadExecutionState([uint32]2147483649) | Out-Null
} catch {}

$ok = (Need 'ffmpeg' 'Gyan.FFmpeg') -and (Need 'deno' 'DenoLand.Deno') -and (Need 'yt-dlp' 'yt-dlp.yt-dlp')
if (-not $ok) { Say 'Some tools could not be installed. Close this window, open the helper again.' 'Red'; return }
if (Get-Command winget -ErrorAction SilentlyContinue) { winget upgrade --id yt-dlp.yt-dlp -e --accept-source-agreements --accept-package-agreements | Out-Null }
Say 'Ready. Connected to the website - waiting for work.' 'Green'

$idle = 0
while ($true) {
  try { $w = Api 'GET' '/api/helper/work' $null }
  catch {
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { Say 'This helper belongs to an old login. Download a fresh copy from the website.' 'Red'; return }
    Say 'Cannot reach the website right now - retrying in 15 seconds' 'Yellow'; Start-Sleep 15; continue
  }
  $t = $w.task
  if (-not $t) {
    if ($idle -eq 0) { Say 'Nothing to do right now. Waiting...' }
    $idle++
    Start-Sleep 5
    continue
  }
  $idle = 0
  if ($t.type -eq 'list') {
    Say ('Reading the list of videos: ' + $t.url) 'Cyan'
    $out = Join-Path $work 'list.tsv'
    Remove-Item $out -ErrorAction SilentlyContinue
    $a = @('--flat-playlist', '--ignore-errors', '--no-warnings', '--playlist-end', [string]$t.limit,
           '--print-to-file', "%(id)s` + "`t" + String.raw`%(duration)s` + "`t" + String.raw`%(title)s` + "`t" + String.raw`%(playlist_title)s", $out, $t.url)
    & yt-dlp @a 2>&1 | Out-Null
    $entries = @(); $label = ''
    if (Test-Path $out) {
      foreach ($l in [IO.File]::ReadAllLines($out, $utf8)) {
        $c = $l.Split("` + "`t" + String.raw`")
        if ($c.Count -lt 3) { continue }
        $d = 0; [double]::TryParse($c[1], [ref]$d) | Out-Null
        $entries += @{ id = $c[0]; duration = [int]$d; title = $c[2] }
        if (-not $label -and $c.Count -ge 4 -and $c[3] -and $c[3] -ne 'NA') { $label = $c[3] }
      }
    }
    if ($entries.Count -eq 0) { Api 'POST' '/api/helper/failed' @{ sourceId = $t.sourceId; error = 'YouTube did not return any videos for this link' } | Out-Null; Say '  nothing found' 'Red'; continue }
    Api 'POST' '/api/helper/expand' @{ sourceId = $t.sourceId; label = $label; entries = $entries } | Out-Null
    Say ('  found ' + $entries.Count + ' videos - review them on the website') 'Green'
    continue
  }
  if ($t.type -eq 'download') {
    Say ('Downloading: ' + $t.url) 'Cyan'
    Get-ChildItem $work -Filter 'dl_*' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    $tpl = Join-Path $work 'dl_%(id)s.%(ext)s'
    $err = & yt-dlp -x --audio-format mp3 --audio-quality 5 --no-playlist --no-progress --no-warnings --sleep-requests 1 -o $tpl $t.url 2>&1 | Where-Object { "$_" -match 'ERROR' } | Select-Object -First 1
    $f = Get-ChildItem $work -Filter 'dl_*.mp3' -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $f) { Api 'POST' '/api/helper/failed' @{ itemId = $t.itemId; error = ('' + $err) } | Out-Null; Say ('  failed: ' + $err) 'Red'; continue }
    try {
      $r = Api 'GET' ('/api/helper/upload-url?item=' + $t.itemId) $null
      Invoke-WebRequest -UseBasicParsing -Method Put -Uri $r.uploadUrl -InFile $f.FullName -ContentType 'audio/mpeg' -TimeoutSec 900 | Out-Null
      Api 'POST' '/api/helper/uploaded' @{ itemId = $t.itemId; bytes = $f.Length } | Out-Null
      Say ('  uploaded (' + [math]::Round($f.Length / 1MB, 1) + ' MB)') 'Green'
    } catch {
      Api 'POST' '/api/helper/failed' @{ itemId = $t.itemId; error = ('upload failed: ' + $_.Exception.Message) } | Out-Null
      Say ('  upload failed: ' + $_.Exception.Message) 'Red'
    }
    Remove-Item $f.FullName -Force -ErrorAction SilentlyContinue
  }
}
`;

export function helperCmd(server: string, key: string): string {
  const head = [
    "@echo off",
    "title Yoto Studio Helper",
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText('%~f0'); $i=$s.IndexOf('#'+'PSBEGIN'); Invoke-Expression $s.Substring($i)"`,
    "echo.",
    "pause",
    "exit /b",
    "#PSBEGIN",
  ].join("\r\n");
  const body = PS.replace("__SERVER__", server.replace(/'/g, "")).replace("__KEY__", key.replace(/'/g, ""));
  return (head + "\r\n" + body.trim() + "\r\n").replace(/\r?\n/g, "\r\n");
}
