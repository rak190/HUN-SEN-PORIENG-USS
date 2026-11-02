param([string]$Root = (Split-Path $PSScriptRoot -Parent))
$ErrorActionPreference='Stop'
$secQaRoot=Join-Path $Root 'temp/sec-qa'
New-Item -ItemType Directory -Force -Path $secQaRoot | Out-Null
$spec=Get-Content -Encoding UTF8 (Join-Path $Root 'lib/excel/sec-template.json') | ConvertFrom-Json
[IO.File]::WriteAllBytes((Join-Path $secQaRoot 'template.xlsx'),[Convert]::FromBase64String($spec.xlsxBase64))
$excel=$null;$workbook=$null
try {
  $excel=New-Object -ComObject Excel.Application
  $excel.Visible=$false;$excel.DisplayAlerts=$false;$excel.EnableEvents=$false;$excel.AskToUpdateLinks=$false;$excel.AutomationSecurity=3
  $workbook=$excel.Workbooks.Open((Join-Path $secQaRoot 'synthetic.xlsx'),0,$false)
  if($workbook.Worksheets.Count -ne 1){throw 'Unexpected SEC worksheet count'}
  $sheet=$workbook.Worksheets.Item(1)
  if($sheet.Name -ne 'Sheet1' -or $sheet.Shapes.Count -ne 4){throw 'SEC shapes/sheet lost'}
  if($sheet.PageSetup.Orientation -ne 1){throw 'Portrait layout lost'}
  $excel.CalculateFull()
  if($workbook.RepairMode){throw 'Excel repaired the workbook'}
  if($sheet.UsedRange.SpecialCells(-4123).Count -ne 28){throw 'SEC formula positions/count changed'}
  foreach($check in @(@('F25',52),@('G25',26),@('D32',''),@('E32',''),@('K29',''),@('K14',0))){$actual=$sheet.Range($check[0]).Value2;$expectsBlank=$check[1] -is [string];if(($expectsBlank -and [string]$actual -ne '') -or (!$expectsBlank -and $actual -ne $check[1])){throw "SEC calculation failed at $($check[0])"}}
  $sheet.ExportAsFixedFormat(0,(Join-Path $secQaRoot 'synthetic.pdf'))
  $sheet.Range('B15').ClearContents();$excel.CalculateFull()
  if($sheet.Range('F15').Value2 -ne '' -or $sheet.Range('F25').Value2 -ne ''){throw 'Missing input became a verified total'}
  $sheet.Range('B15').Value2=0;$sheet.Range('C15').Value2=0;$excel.CalculateFull()
  if($sheet.Range('F25').Value2 -ne 0 -or $sheet.Range('G25').Value2 -ne 0){throw 'Genuine zero did not recalculate'}
  # Confirm corrected indigenous formulas include the formerly omitted first row.
  $sheet.Range('D28:D31').Value2=0;$sheet.Range('E28:E31').Value2=0;$sheet.Range('D28').Value2=2;$sheet.Range('E28').Value2=1;$excel.CalculateFull()
  if($sheet.Range('D32').Value2 -ne 2 -or $sheet.Range('E32').Value2 -ne 1){throw 'Indigenous first row excluded'}
  $sheet.Range('D30').ClearContents();$excel.CalculateFull()
  if($sheet.Range('D32').Value2 -ne ''){throw 'Incomplete indigenous total became numeric'}
  $workbook.Close($false);$workbook=$null
  $workbook=$excel.Workbooks.Open((Join-Path $secQaRoot 'template.xlsx'),0,$true)
  $workbook.Worksheets.Item(1).ExportAsFixedFormat(0,(Join-Path $secQaRoot 'template.pdf'))
  $workbook.Close($false);$workbook=$null
  Write-Output 'PASS: Excel opened synthetic SEC without repair; 28 formulas, four shapes, portrait, blank/zero recalculation and indigenous first-row totals verified.'
} finally {
  if($workbook){$workbook.Close($false)}
  if($excel){$excel.Quit();[Runtime.InteropServices.Marshal]::FinalReleaseComObject($excel)|Out-Null}
  [GC]::Collect();[GC]::WaitForPendingFinalizers()
}
