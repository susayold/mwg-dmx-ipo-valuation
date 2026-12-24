# Windows PowerShell 5.1, Windows desktop Excel and Power BI Desktop.
# Only bind to the process launched with this exact local project path.
param([switch]$AttachOnly)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$pbip=(Resolve-Path -LiteralPath "$root\PowerBI\Finance.pbip").Path
$book=(Resolve-Path -LiteralPath "$root\DMX.xlsx").Path
$log="$root\Planning-sync.log"
$map=Get-Content -LiteralPath "$root\mapping.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$inv=[Globalization.CultureInfo]::InvariantCulture
function Write-Status([string]$message) {
 $line=(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')+'  '+$message
 Write-Host $line
 Add-Content -LiteralPath $log -Value $line -Encoding UTF8
}
function Find-Report {
 $matchesFound=@(Get-CimInstance Win32_Process -Filter "Name='PBIDesktop.exe'" | Where-Object {
   $_.CommandLine -match ('(?i)(?:^|\s)"?'+[regex]::Escape($pbip)+'"?(?:\s|$)')
 })
 if($matchesFound.Count -gt 1){throw 'Multiple instances of this report. Close duplicates.'}
 if($matchesFound.Count){return $matchesFound[0]}
}
function Convert-Row([object[]]$fields){
 $cells=foreach($v in $fields){
  if($v -is [string]) {
   if($v -match '[\r\n]' -or $v.Contains('#(') -or $v.StartsWith('#')){throw 'Invalid label in Excel.'}
   '"'+$v.Replace('"','""')+'"'
  } elseif($v -is [double] -or $v -is [int]){
   if([double]$v -lt -2000000000){throw 'Excel error value. Check formulas.'}
   ([double]$v).ToString('0.#################',$inv)
  } else {throw "Unexpected or blank Excel value in $case."}
 }
 return '{'+($cells -join ', ')+'}'
}
function Read-SavedPlan([string]$file){
 $app=$null;$wb=$null
 try {
  $app=New-Object -ComObject Excel.Application
  $app.Visible=$false;$app.DisplayAlerts=$false;$app.EnableEvents=$false
  $app.AutomationSecurity=3;$app.AskToUpdateLinks=$false
  $wb=$app.Workbooks.Open($file,0,$true)
  $app.Calculation=-4135
  $app.CalculateFullRebuild()
  if($wb.Sheets.Item('InputAudit').Range('E3').Value2 -ne 'OK'){throw 'InputAudit HOLD. Correct the highlighted input ranges. The previous BI snapshot remains visible.'}
  $rows=@{}
  foreach($cfg in $map.PSObject.Properties){
   $tab=$cfg.Name
   $s=$wb.Worksheets.Item($cfg.Value.sheet)
   $d=$s.UsedRange.Value2
   $bucket=[Collections.Generic.List[string]]::new()
   foreach($r in $cfg.Value.cells){
    $vals=foreach($addr in $r[1..($r.Count-1)]){
     if($addr -notmatch '^([A-Z]+)([0-9]+)$'){throw 'Bad map'}
     $idx=0
     foreach($letter in $Matches[1].ToCharArray()){$idx=$idx*26+[int]$letter-64}
     $v=$d[[int]$Matches[2],$idx]
     if($v -isnot [double] -or [double]::IsNaN($v)){throw "Check $tab $addr"}
     $v
    }
    $bucket.Add((Convert-Row (@($r[0])+@($vals))))
   }
   $rows[$tab]=$bucket
  }
  return @{Rows=$rows;Saved='Plan'}
 } finally {
  if($wb){$wb.Close($false)}
  if($app){$app.Quit()}
 }
}
function Update-Report($snapshot){
 $svc=Get-CimInstance Win32_Process -Filter "Name='msmdsrv.exe' AND ParentProcessId=$reportId"
 if(!$svc -or $svc.ProcessId -ne $engineId){throw 'Power BI engine changed. Reopen through Start-Planning.'}
 $server=New-Object Microsoft.AnalysisServices.Tabular.Server
 try{
  $server.Connect("Data Source=localhost:$port")
  if($server.Databases.Count -ne 1){throw 'Waiting for the model to load.'}
  $model=$server.Databases[0].Model
  if($model.Tables.Count -ne $snapshot.Rows.Count){throw 'Not the expected Planning model.'}
  foreach($name in $snapshot.Rows.Keys){
   $table=$model.Tables[$name]
   $part=$table.Partitions[0]
   $m=$part.Source.Expression
   $pos=$m.IndexOf('], {')
   if(!$m.TrimStart().StartsWith('#table(type table [') -or $pos -lt 0 -or $table.Partitions.Count -ne 1){throw "Unexpected partition in $name"}
   $next=$m.Substring(0,$pos+4)+[Environment]::NewLine+($snapshot.Rows[$name] -join (','+[Environment]::NewLine))+[Environment]::NewLine+'})'
   if(($m -replace '\s','') -cne ($next -replace '\s','')){
    $part.Source.Expression=$next
    $table.RequestRefresh([Microsoft.AnalysisServices.Tabular.RefreshType]::Full)
   }
  }
  Write-Status 'Applying workbook changes'
  [void]$model.SaveChanges()
 } finally {if($server.Connected){$server.Disconnect()};$server.Dispose()}
}
function Get-SavedBytes {
 $stream=[IO.File]::Open($book,[IO.FileMode]::Open,[IO.FileAccess]::Read,([IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete))
 try {
  $buf=[IO.MemoryStream]::new()
  $stream.CopyTo($buf)
  return ,$buf.ToArray()
 }finally{$stream.Dispose();if($buf){$buf.Dispose()}}
}
function Get-Digest([byte[]]$bytes){
 $algo=[Security.Cryptography.SHA256]::Create()
 try{return [BitConverter]::ToString($algo.ComputeHash($bytes)).Replace('-','')}finally{$algo.Dispose()}
}
$key=([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($pbip.ToUpperInvariant())))).Replace('-','')
$guard=[Threading.Mutex]::new($false,'Local\PlanningSync'+$key)
try{$owned=$guard.WaitOne(0)}catch [Threading.AbandonedMutexException]{$owned=$true}
if(!$owned){Write-Host 'Planning sync is already running.';exit 0}
try{
 Write-Status 'Starting Planning. Waiting for this project in Power BI Desktop.'
 $report=Find-Report
 if(!$report -and !$AttachOnly){
  $exe=(Get-Command PBIDesktopStore.exe -ErrorAction SilentlyContinue).Source
  if(!$exe){$exe="$env:ProgramFiles\Microsoft Power BI Desktop\bin\PBIDesktop.exe"}
  if(!(Test-Path -LiteralPath $exe)){throw 'Power BI Desktop not found.'}
  Start-Process -FilePath $exe -ArgumentList ('"'+$pbip+'"')
 }
 for($i=0;$i -lt 90 -and !$report;$i++){Start-Sleep 2;$report=Find-Report}
 if(!$report){throw 'Open the extracted report using Start-Planning.'}
 $reportId=$report.ProcessId
 $proc=Get-Process -Id $reportId
 $actualExe=$report.ExecutablePath
 for($a=0;$a -lt 30 -and !$actualExe;$a++){
  Start-Sleep -Seconds 1
  $report=Find-Report
  if($report -and $report.ProcessId -eq $reportId){$actualExe=$report.ExecutablePath}
 }
 if(!$actualExe){throw 'Power BI did not supply its installation path. Wait for Desktop to load and restart Planning.'}
 $dir=Split-Path -LiteralPath $actualExe
 if(!($dir.StartsWith("$env:ProgramFiles\",[StringComparison]::OrdinalIgnoreCase))){throw 'Power BI must be installed in Program Files.'}
 foreach($name in 'Microsoft.PowerBI.Amo.Core','Microsoft.PowerBI.Tabular'){
  [void][reflection.assembly]::LoadFrom("$dir\$name.dll")
 }
 for($i=0;$i -lt 120 -and !$proc.HasExited;$i++){
  $svc=Get-CimInstance Win32_Process -Filter "Name='msmdsrv.exe' AND ParentProcessId=$reportId"
  if($svc){
   $engineId=$svc.ProcessId
   $port=(Get-NetTCPConnection -OwningProcess $engineId -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).LocalPort
   if($port){break}
  }
  Start-Sleep 2
 }
 if(!$port){throw 'No Power BI engine found.'}
 Write-Status "Attached to Planning process $reportId. Watching saved workbook."
 $last='';$failures=0;$lastBad=''
 while(!$proc.HasExited){
  $sha=''
  try{
   $sha=Get-Digest (Get-SavedBytes)
   if($last -ne $sha -and ($lastBad -ne $sha -or $failures -lt 4)){
    if($lastBad -ne $sha){$failures=0}
    Start-Sleep -Milliseconds 900
    $copy=Join-Path $root ('.vn-'+[guid]::NewGuid().ToString('N')+'.xlsx')
    try{
     [IO.File]::WriteAllBytes($copy,(Get-SavedBytes))
     if((Get-Digest ([IO.File]::ReadAllBytes($copy))) -ne $sha){continue}
     Write-Status "Reading Excel $($sha.Substring(0,12))"
     $snapshot=Read-SavedPlan $copy
    }finally{
     [GC]::Collect();[GC]::WaitForPendingFinalizers()
     if(Test-Path -LiteralPath $copy){Remove-Item -LiteralPath $copy -Force}
    }
    if($proc.HasExited){break}
    if((Get-Digest (Get-SavedBytes)) -ne $sha){continue}
    Update-Report $snapshot
    $last=$sha;$failures=0;$lastBad=''
    Write-Status "SYNC OK | $($snapshot.Saved) | $($sha.Substring(0,12)) | model updated"
   }
  }catch{
   if($_.Exception.Message -notlike 'Waiting for the model*'){$failures++};$lastBad=$sha
   Write-Status ("No update | "+$_.Exception.Message+" | line "+$_.InvocationInfo.ScriptLineNumber)
   if($failures -eq 4){Write-Status 'Check the workbook, then save again or restart the launcher.'}
   Start-Sleep 5
  }
  Start-Sleep 2
 }
 Write-Status 'Power BI closed. Watcher stopped.'
}catch{Write-Status ("STOP | "+$_.Exception.Message);throw}
finally{$guard.ReleaseMutex();$guard.Dispose()}


