param([string]$Root = (Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference='Stop'
$excel=$null; $workbook=$null
$results=@()
try {
  $excel=New-Object -ComObject Excel.Application
  $excel.Visible=$false
  $excel.DisplayAlerts=$false
  $excel.EnableEvents=$false
  $excel.AutomationSecurity=3
  $workbook=$excel.Workbooks.Open((Join-Path $Root '.local-exam-reference/synthetic.xlsx'),0,$false)
  $spec=Get-Content -Encoding UTF8 (Join-Path $Root 'lib/excel/monthly-exam-template.json') | ConvertFrom-Json
  foreach($sheetSpec in $spec.sheets) {
    $sheet=$workbook.Worksheets.Item($sheetSpec.name)
    $grade=if($sheetSpec.name -match '^G(\d+)') {[int]$Matches[1]} else {throw 'Unknown grade'}
    $groups=if($grade -le 9) {@(@('AY','K','M'),@('AZ','N','P'),@('BA','Q','Q'),@('BB','R','T'),@('BC','U','W'),@('BD','X','Z'),@('BE','AA','AC'),@('BF','AD','AF'),@('BG','AG','AI'),@('BH','AJ','AL'),@('BI','AM','AO'),@('BJ','AP','AR'),@('BK','AV','AX'),@('BL','AS','AU'))} elseif($grade -eq 12) {@(@('AR','K','M'),@('AS','N','P'),@('AT','Q','S'),@('AU','T','V'),@('AV','W','Y'),@('AW','Z','AB'),@('AX','AC','AE'),@('AY','AF','AH'),@('AZ','AI','AK'),@('BA','AL','AN'),@('BB','AO','AQ'))} else {@(@('AU','K','M'),@('AV','N','P'),@('AW','Q','S'),@('AX','T','V'),@('AY','W','Y'),@('AZ','Z','AB'),@('BA','AC','AE'),@('BB','AF','AH'),@('BC','AI','AK'),@('BD','AL','AN'),@('BE','AR','AT'),@('BF','AO','AQ'))}
    $blocks=@($sheetSpec.blocks[0],$sheetSpec.blocks[[math]::Floor($sheetSpec.blocks.Count/2)],$sheetSpec.blocks[-1]) | Sort-Object start -Unique
    $checks=@()
    foreach($block in $blocks) {
      $r=[int]$block.firstInput
      foreach($group in $groups) {
        $dest=$group[0];$first=$group[1];$last=$group[2]
        if($sheet.Range("${dest}${r}").Value2 -ne '') {throw "Expected blank $($sheet.Name)!${dest}${r}"}
        $sheet.Range("${first}${r}:${last}${r}").Value2=0
        $checks+=@{address="${dest}${r}";expected=0}
        $next=$r+1
        $sheet.Range("${first}${next}:${last}${next}").Value2=0
        $sheet.Range("${first}${next}").Value2=2.5
        $expected=2.5
        if($first -ne $last) {$sheet.Range("${last}${next}").Value2=3.5;$expected=6}
        $checks+=@{address="${dest}${next}";expected=$expected}
        $blank=$r+2
        $checks+=@{address="${dest}${blank}";expected=''}
        $lastRow=[int]$block.lastInput
        $sheet.Range("${first}${lastRow}:${last}${lastRow}").Value2=0
        $sheet.Range("${first}${lastRow}").Value2=4
        $checks+=@{address="${dest}${lastRow}";expected=4}
      }
    }
    $excel.CalculateFull()
    foreach($check in $checks) { $actual=$sheet.Range($check.address).Value2; if($actual -ne $check.expected) {throw "Calculation mismatch $($sheet.Name)!$($check.address): $actual / $($check.expected)"} }
    $results+=@{sheet=$sheet.Name;checks=$checks.Count;rooms=$blocks.Count;passed=$true}
  }
  $workbook.SaveAs((Join-Path $Root '.local-exam-reference/synthetic-calculated.xlsx'),51)
  $workbook.Close($false);$workbook=$null
  $results | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 (Join-Path $Root '.local-exam-reference/excel-calculation-results.json')
  Write-Output ($results | ConvertTo-Json -Compress)
} finally {
  if($workbook) {$workbook.Close($false)}
  if($excel) {$excel.Quit();[System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($excel)|Out-Null}
  [GC]::Collect();[GC]::WaitForPendingFinalizers()
}

