# ทดสอบบน Windows จริง (รันใน GitHub Actions ก่อนปล่อยรุ่นทุกครั้ง)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Add-Type -Path (Join-Path $root 'pos\PosPull.cs') -IgnoreWarnings -ReferencedAssemblies System, System.Core, System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes, WindowsBase
Write-Host 'ok  compile'
function Assert($c, $m) { if (-not $c) { throw "FAIL $m" }; Write-Host "ok  $m" }
$b = New-Object System.Drawing.Bitmap (Join-Path $root 'test\fixtures\report-fake.png')
$s = [PosSales.Reader]::Read($b); $b.Dispose()
Assert ($s.Net -eq 12345 -and $s.Goods -eq 12500 -and $s.Discount -eq 155 -and $s.Date -eq [datetime]::new(2027, 1, 15)) 'read report'
$b = New-Object System.Drawing.Bitmap (Join-Path $root 'test\fixtures\report-mismatch.png'); $stopped = $false
try { [void][PosSales.Reader]::Read($b) } catch { $stopped = $true }; $b.Dispose()
Assert $stopped 'reject mismatched report'
foreach ($f in Get-ChildItem (Join-Path $root 'test\fixtures\reports') -Filter *.png) {
    $b = New-Object System.Drawing.Bitmap $f.FullName; $s = [PosSales.Reader]::Read($b); $b.Dispose(); $p = $f.BaseName.Split('_'); $inv = [cultureinfo]::InvariantCulture
    Assert ($s.Net.ToString('0.00', $inv) -eq $p[1] -and $s.Date.ToString('yyyyMMdd', $inv) -eq $p[2]) "read $($f.BaseName)"
}
# ขั้นตอนกด พัก และทำต่อ กับ POS จำลอง
$csc = Join-Path ([Runtime.InteropServices.RuntimeEnvironment]::GetRuntimeDirectory()) 'csc.exe'; $exe = Join-Path $env:TEMP 'seven-bot-test.exe'
& $csc /nologo /define:TEST /out:$exe /r:System.Windows.Forms.dll /r:System.Drawing.dll (Join-Path $root 'pos\PosPull.cs') (Join-Path $root 'test\BotTest.cs')
if ($LASTEXITCODE) { throw 'FAIL compile bot test' }
& $exe (Join-Path $root 'test\fixtures'); Assert ($LASTEXITCODE -eq 0) 'bot steps, pause and resume'
# หน้าต่างบันทึกของ Windows ตัวจริง ทั้งแบบใหม่และแบบเก่า เปิดจากอีกโปรแกรมหนึ่ง
foreach ($new in 'true', 'false') {
    $save = Join-Path $env:TEMP "seven-save-$new-ทดสอบ.csv"; Remove-Item $save -ErrorAction SilentlyContinue
    $code = "Add-Type -AssemblyName System.Windows.Forms; `$f = New-Object Windows.Forms.Form; `$f.Text = 'seven'; `$f.Add_Shown({ `$t = New-Object Windows.Forms.Timer; `$t.Interval = 4000; `$t.Add_Tick({ `$t.Stop(); `$d = New-Object Windows.Forms.SaveFileDialog; `$d.AutoUpgradeEnabled = `$$new; `$d.Filter = 'CSV|*.csv'; `$d.FileName = '01'; `$r = `$d.ShowDialog(`$f); [IO.File]::WriteAllText('$save.log', `$r.ToString() + ' ' + `$d.FileName); if (`$r -eq 'OK') { [IO.File]::WriteAllText(`$d.FileName, 'saved'); [void][Windows.Forms.MessageBox]::Show('done') }; `$f.Close() }.GetNewClosure()); `$t.Start() }); [void]`$f.ShowDialog()"
    $p = Start-Process powershell.exe -PassThru -ArgumentList '-NoProfile', '-STA', '-EncodedCommand', ([Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($code)))
    try {
        $fd = $null; for ($i = 0; $i -lt 60 -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 500; $p.Refresh(); if ($p.MainWindowTitle -eq 'seven') { $fd = New-Object PosSales.FileDialog $p.Id; break } }
        Assert ($null -ne $fd) "save dialog ($new): window"
        for ($i = 0; $i -lt 60 -and -not $fd.Ready(); $i++) { Start-Sleep -Milliseconds 250 }
        Assert ($fd.Ready()) "save dialog ($new): found"; Start-Sleep -Milliseconds 400
        Assert ($fd.Fill($save)) "save dialog ($new): file name"
        $done = $fd.Save(); if (-not $done) { Write-Host $fd.Describe() }; Assert $done "save dialog ($new): button, way $($fd.Way)"
        for ($i = 0; $i -lt 40 -and -not (Test-Path -LiteralPath $save); $i++) { Start-Sleep -Milliseconds 250 }
        if (Test-Path -LiteralPath "$save.log") { Write-Host "save dialog result: $(Get-Content -LiteralPath "$save.log" -Encoding UTF8) wanted $save" } else { Write-Host "save dialog result: none, exited $($p.HasExited)" }
        Assert (Test-Path -LiteralPath $save) "save dialog ($new): saved"; Start-Sleep -Milliseconds 700
        $fd.Dismiss(); Assert ($p.WaitForExit(10000)) "save dialog ($new): message closed"
    } finally { if (-not $p.HasExited) { $p.Kill() } }
}
$out = Join-Path $env:TEMP 'seven-test'
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$lines = @(& powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File (Join-Path $root 'pos\pos-pull.ps1') -Day '2027-01-15' -Out $out)
$last = $lines[-1] | ConvertFrom-Json
Assert ($last.t -eq 'err' -and $last.kind -eq 'notready') 'no POS open: stops safely'
exit 0
