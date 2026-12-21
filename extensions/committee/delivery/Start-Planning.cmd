@echo off
setlocal
pushd "%~dp0"
if not exist "PowerBI\Finance.pbip" goto missing
if not exist "DMX.xlsx" goto missing
start "Planning - Excel sync" /min "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -File "%~dp0Planning-sync.ps1"
popd
exit /b 0
:missing
echo Extract the entire ZIP before opening Planning.
pause
popd
exit /b 1

