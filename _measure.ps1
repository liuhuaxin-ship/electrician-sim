[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path $chrome)) { $chrome = 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe' }
$profile = Join-Path $env:TEMP ('elec-chrome-measure-' + [guid]::NewGuid().ToString('N').Substring(0,8))
$dumpFile = Join-Path $env:TEMP 'elec-measure-dump.html'
$jsonFile = Join-Path $env:TEMP 'elec-measure.json'
$url = 'http://127.0.0.1:8765/_measure.html?t=' + [guid]::NewGuid().ToString('N')
& $chrome --headless=new --disable-gpu --no-first-run --no-default-browser-check --user-data-dir="$profile" --virtual-time-budget=8000 --dump-dom $url 2>$null | Out-File -FilePath $dumpFile -Encoding utf8
Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*$profile*" } | Stop-Process -Force -ErrorAction SilentlyContinue
$raw = Get-Content -Raw -Encoding UTF8 $dumpFile
$m = [regex]::Match($raw, '<pre id="out">([\s\S]*?)</pre>')
if (-not $m.Success) { Write-Output ('NO-OUT len=' + $raw.Length); exit 0 }
$decoded = [System.Net.WebUtility]::HtmlDecode($m.Groups[1].Value)
[System.IO.File]::WriteAllText($jsonFile, $decoded, [System.Text.UTF8Encoding]::new($false))
$obj = $decoded | ConvertFrom-Json
if (-not $obj.ok) { Write-Output ('ERROR: ' + $obj.error); exit 0 }
$m2 = $obj.metrics
Write-Output ("routes=" + $m2.routeCount + " fallback=" + $m2.fallback + " sharedEdges=" + $m2.sharedEdgeCount + " throughShell=" + $m2.throughShell + " onEdge=" + $m2.onEdge + " diag=" + $m2.diagonal + " crossings=" + $m2.crossings + " totalLen=" + $m2.totalLen + " manhattan=" + $m2.manSum + " detour=" + $m2.detour)
Write-Output '--- shared edges ---'
foreach ($s in $m2.sharedEdges) { $ws = $s.wires -join ','; Write-Output ("  " + $s.edge + " <- " + $ws) }
Write-Output '--- worst wires ---'
foreach ($w in $m2.worst) { $th = $w.through -join ','; $oe = $w.onEdge -join ','; Write-Output ("  " + $w.id + " " + $w.from + " -> " + $w.to + " len=" + $w.len + " man=" + $w.man + " ratio=" + $w.ratio + " through=[" + $th + "] onEdge=[" + $oe + "] fb=" + $w.fallback) }
Write-Output '--- crossings (first 24) ---'
foreach ($c in ($m2.crossList | Select-Object -First 24)) { Write-Output ("  " + $c.a + " x " + $c.b + " @(" + $c.x + "," + $c.y + ") [" + $c.fromA + "->" + $c.toA + " x " + $c.fromB + "->" + $c.toB + "]") }