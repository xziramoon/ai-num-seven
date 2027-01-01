# เรียกโดยแอปไอ้หนุ่มเซเว่น: ดึงยอดของวันที่ที่ระบุจาก Sea & Hill แล้วพิมพ์ผลเป็น JSON ทีละบรรทัด
param([Parameter(Mandatory = $true)][ValidatePattern('^\d{4}-\d{2}-\d{2}$')][string]$Day, [Parameter(Mandatory = $true)][string]$Out, [ValidatePattern('^\d{4}-\d{2}-\d{2}$')][string]$From = $Day, [switch]$Csv, [switch]$Login, [switch]$North, [string]$Cut = '', [switch]$BaseSales, [switch]$BaseTake)
$ErrorActionPreference = 'Stop'
try {
    Add-Type -Path (Join-Path $PSScriptRoot 'PosPull.cs') -IgnoreWarnings -ReferencedAssemblies System, System.Core, System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes, WindowsBase
    exit [PosSales.Pull]::Run($From, $Day, $Out, [bool]$Csv, [bool]$Login, [bool]$North, $Cut, [bool]$BaseSales, [bool]$BaseTake)
} catch {
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
    [Console]::WriteLine((@{ t = 'err'; kind = 'stop'; msg = "เปิดตัวดึงยอดไม่ได้: $($_.Exception.Message)"; image = '' } | ConvertTo-Json -Compress))
    exit 2
}
