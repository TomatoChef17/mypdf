# Passe des fichiers à Microsoft Defender dans l'état d'un PC normal : protection en temps réel, nuage, aucune exclusion.
# Les machines de GitHub sont livrées avec tout cela coupé ; un contrôle fait sans ce réglage ne prouve rien.
param([string[]]$Fichiers)
$p = Get-MpPreference
foreach ($x in $p.ExclusionPath) { Remove-MpPreference -ExclusionPath $x }
for ($i = 0; $i -lt 3; $i++) { try { Update-MpSignature -ErrorAction Stop; break } catch { "mise à jour : $_"; Start-Sleep 20 } }
for ($i = 0; $i -lt 30; $i++) {
  # Les fichiers ne sont pas envoyés à Microsoft : seulement leur empreinte.
  try { Set-MpPreference -MAPSReporting Advanced -SubmitSamplesConsent NeverSend -DisableRealtimeMonitoring $false -DisableIOAVProtection $false -DisableBehaviorMonitoring $false -ErrorAction Stop } catch { }
  Start-Sleep 5
  $e = Get-MpComputerStatus -ErrorAction SilentlyContinue
  if ($e.RealTimeProtectionEnabled -and $e.IoavProtectionEnabled) { break }
}
$p = Get-MpPreference
"Defender : temps réel $($e.RealTimeProtectionEnabled), signatures $($e.AntivirusSignatureVersion) du $($e.AntivirusSignatureLastUpdated), nuage $($p.MAPSReporting), exclusions [$($p.ExclusionPath -join ' ')]"
$mp = (Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe" -ErrorAction SilentlyContinue | Sort-Object FullName | Select-Object -Last 1).FullName
if (!$mp) { $mp = "$env:ProgramFiles\Windows Defender\MpCmdRun.exe" }
& $mp -ValidateMapsConnection | Select-Object -Last 1

function Passe($f) {
  $n = Split-Path $f -Leaf; $d = "C:\controle\" + [guid]::NewGuid().ToString("N").Substring(0, 6); New-Item $d -ItemType Directory -Force | Out-Null; $c = "$d\$n"
  try {
    Copy-Item -LiteralPath $f $c -ErrorAction Stop
    # Comme s'il venait d'être téléchargé.
    Set-Content -LiteralPath $c -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3`r`nReferrerUrl=https://github.com/`r`nHostUrl=https://raw.githubusercontent.com/" -ErrorAction Stop
  } catch { }
  if (Test-Path -LiteralPath $c) { & $mp -Scan -ScanType 3 -File $d -DisableRemediation | Out-Null; $code = $LASTEXITCODE }
  Start-Sleep 5
  $t = Get-MpThreatDetection -ErrorAction SilentlyContinue | Where-Object { "$($_.Resources)" -match [regex]::Escape($d) } | ForEach-Object { $i = $_.ThreatID; (Get-MpThreat | Where-Object ThreatID -eq $i).ThreatName } | Select-Object -Unique
  $la = Test-Path -LiteralPath $c
  $r = if ($t -or !$la -or $code) { "BLOQUÉ [$t] code $code" } else { "rien à signaler" }
  "{0,-34} {1}  {2}" -f $n, (Get-FileHash -LiteralPath $f -ErrorAction SilentlyContinue).Hash.Substring(0, 12), $r | Write-Host
  return ($r -eq "rien à signaler")
}

# Témoin : le faux virus d'essai de tous les antivirus. S'il passe, le contrôle ne vaut rien.
New-Item C:\controle -ItemType Directory -Force | Out-Null
$vu = $false
try { [IO.File]::WriteAllText("C:\controle\temoin.txt", ('X5O!P%@AP[4\PZX54(P^)7CC)7}$' + 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*')); Start-Sleep 4; $null = [IO.File]::ReadAllText("C:\controle\temoin.txt") } catch { $vu = $true }
"témoin " + $(if ($vu) { "arrêté : l'antivirus travaille" } else { "PASSÉ : contrôle sans valeur" })
$bon = $vu
foreach ($f in $Fichiers) { if (!(Passe $f)) { $bon = $false } }
exit $(if ($bon) { 0 } else { 1 })
