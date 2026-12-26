# Offline OCR fixtures only. No UI automation.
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
