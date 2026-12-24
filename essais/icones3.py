"""La ligne qui rend leur icône aux PDF, collée dans « Exécuter » avec toutes les protections allumées. Mêmes arguments que edge.py."""
from pathlib import Path
exec(compile(Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split('@partie("Installation des essais")')[0], "icones.py", "exec"))

LIGNE = r"""cmd /c for /f %a in ('reg query HKCU\Software\Classes\.pdf\OpenWithProgids^|find "MSEdge."') do reg add HKCU\Software\Classes\%a\DefaultIcon /ve /f /d "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe,11"&ie4uinit -show"""
def ps(texte, s=240): return subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-c", "$env:PSModulePath = \"$env:windir\\System32\\WindowsPowerShell\\v1.0\\Modules\"; " + texte], capture_output=True, text=True, timeout=s).stdout.strip()
def etat(quand):
    k = classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice").get("ProgId"); dire(f"  {quand} :", k, classes(rf"Software\Classes\{k}\DefaultIcon"))
def alertes(): return ps("Get-MpThreatDetection | ForEach-Object { $i = $_.ThreatID; (Get-MpThreat | Where-Object ThreatID -eq $i).ThreatName + ' : ' + ($_.Resources -join ' ') }")


@partie("Antivirus")
def _():
    dire("  ", ps(r"""
        foreach ($x in (Get-MpPreference).ExclusionPath) { Remove-MpPreference -ExclusionPath $x }
        for ($i = 0; $i -lt 20; $i++) {
          try { Set-MpPreference -MAPSReporting Advanced -SubmitSamplesConsent NeverSend -DisableRealtimeMonitoring $false -DisableIOAVProtection $false -DisableBehaviorMonitoring $false -DisableScriptScanning $false -ErrorAction Stop } catch { }
          Start-Sleep 5; $e = Get-MpComputerStatus; if ($e.RealTimeProtectionEnabled -and $e.BehaviorMonitorEnabled) { break }
        }
        "temps réel $($e.RealTimeProtectionEnabled), comportement $($e.BehaviorMonitorEnabled), signatures du $($e.AntivirusSignatureLastUpdated), nuage $((Get-MpPreference).MAPSReporting)"
        try { Invoke-WebRequest https://secure.eicar.org/eicar.com.txt -OutFile "$env:TEMP\temoin.txt" -UseBasicParsing; Start-Sleep 4; $null = Get-Content "$env:TEMP\temoin.txt" -ErrorAction Stop; 'témoin PASSÉ' } catch { "témoin arrêté : $($_.Exception.Message)" }"""))


@partie("Installation et choix")
def _():
    installer(ADRESSE, "My PDF"); fermer("Application install"); time.sleep(2)
    os.startfile(str(bureau)); time.sleep(4); l = attendre(question, 8)
    mypdf, toujours = (milieu(next(e for e in l if re.search(m, e[1]))) for m in ("^My PDF", "^(Always|Toujours)$")) if l else ((828, 450), (858, 822))
    clic(*mypdf); time.sleep(1); clic(*toujours); time.sleep(5); e = trouver("^Mémoriser mon choix", None, 5)
    if e: clic(e[2][0] + 14, milieu(e)[1]); time.sleep(.6); clic(*milieu(trouver("^Ouvrir$", "bouton", 5))); time.sleep(4)
    time.sleep(12); etat("après le choix"); bureau_vu("avant")


@partie("La ligne à coller")
def _():
    dire("  longueur :", len(LIGNE), "| alertes avant :", alertes()); subprocess.run(["clip.exe"], input=LIGNE.encode("utf-16-le"))
    touche(0x5B, ord("R")); time.sleep(2); touche(CTRL, ord("V")); time.sleep(.8); photo("executer"); touche(ENTREE); time.sleep(1.5); photo("juste-apres"); time.sleep(4); photo("apres"); etat("après la ligne")
    time.sleep(20); dire("  alertes après :", alertes())


@partie("Après un redémarrage")
def _():
    subprocess.run(["taskkill", "/f", "/im", "msedge.exe"], capture_output=True); time.sleep(2); os.startfile(str(whatsapp)); verifier(bool(ouvert(whatsapp.stem, 30)), "le double-clic marche toujours"); etat("Edge relancé")
    fermer(r"^(?!.*Edge$)My PDF"); subprocess.run(["taskkill", "/f", "/im", "explorer.exe"], capture_output=True); time.sleep(3)
    if not fenetres("", "Shell_TrayWnd"): subprocess.Popen(["explorer.exe"])
    time.sleep(12); bureau_vu("explorateur-relance"); etat("bureau relancé")
if SEVERE: controle(0)
dire("\nfini")
