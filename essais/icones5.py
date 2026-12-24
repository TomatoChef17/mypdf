"""La ligne qui rend leur icône aux PDF, collée dans « Exécuter » avec toutes les protections allumées. Mêmes arguments que edge.py."""
from pathlib import Path
exec(compile(Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split('@partie("Installation des essais")')[0], "icones.py", "exec"))
from PIL import Image

PDF_EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe,11"
def cle(): return classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice").get("ProgId")
def ecrire_icone(v):
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{cle()}\DefaultIcon") as k: winreg.SetValueEx(k, "", 0, winreg.REG_SZ, v)
def prevenir(): ctypes.windll.shell32.SHChangeNotify(0x08000000, 0x1000, None, None); time.sleep(4)
def executer(ligne):
    subprocess.run(["clip.exe"], input=ligne.encode("utf-16-le")); touche(0x5B, ord("R")); time.sleep(1.5); touche(CTRL, ord("V")); time.sleep(.6); touche(ENTREE)
def icone():
    """Rouge au milieu : l'icône PDF est là ; blanc : elle n'y est pas."""
    g = [b for h, _, _ in fenetres("", "Progman|WorkerW") for t, nom, b in elements(h) if t == "ligne" and nom.startswith("Dossier mixte")]
    if not g: return "introuvable"
    a, b, c, d = g[0]; im = ImageGrab.grab().crop((a, b, c, d - 20)).convert("RGB"); px = list(im.getdata()); r = sum(p[0] > 180 and p[1] < 70 and p[2] < 90 for p in px)
    return f"icône PDF ({r})" if r > 60 else f"pas d'icône PDF ({r})"
def remettre(): 
    ecrire_icone(",0"); prevenir()
    return icone()


# Sans cela, cette machine jamais configurée ressort son écran de bienvenue dès que le bureau redémarre.
with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Policies\Microsoft\Windows\OOBE") as k: winreg.SetValueEx(k, "DisablePrivacyExperience", 0, winreg.REG_DWORD, 1)
LIGNE = r"""cmd /c for /f %a in ('reg query HKCU\Software\Classes\.pdf\OpenWithProgids^|find "MSEdge"') do reg add HKCU\Software\Classes\%a\DefaultIcon /ve /f /d "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe,11"&taskkill /f /im explorer.exe&start explorer"""
def ps(texte, s=240): return subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-c", "$env:PSModulePath = \"$env:windir\\System32\\WindowsPowerShell\\v1.0\\Modules\"; " + texte], capture_output=True, text=True, timeout=s).stdout.strip()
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
    fermer(r"^(?!.*Edge$)My PDF"); bureau_vu("depart"); dire("  ", cle(), icone())


@partie("La ligne")
def _():
    dire("  longueur :", len(LIGNE), "| avant :", icone(), ""); executer(LIGNE)
    for i in range(1, 15):
        time.sleep(1)
        if i in (1, 2, 3, 5, 8, 14): photo(f"ligne-{i}"); dire(f"    {i} s : barre des tâches {bool(fenetres('', 'Shell_TrayWnd'))}, {icone()}, dossiers ouverts {[t for _, t, c in fenetres('', 'CabinetWClass')]}, bienvenue {[t for _, t, c in fenetres('(?i)privacy|setup|experience')]}")
    verifier("pas" not in icone(), "l'icône PDF est là"); noires = [t for _, t, c in fenetres("", "CASCADIA|ConsoleWindowClass") if "GitHub" not in t]; verifier(not noires, f"aucune fenêtre noire ne reste ouverte {noires}")
    if SEVERE: time.sleep(20); dire("  alertes après :", alertes())


@partie("Et ensuite")
def _():
    os.startfile(str(whatsapp)); r = ouvert(whatsapp.stem, 20); photo("rouvert"); dire("  un PDF s'ouvre toujours :", bool(r)); fermer(r"^(?!.*Edge$)My PDF"); bureau_vu("fin"); dire("  ", icone(), classes(rf"Software\Classes\{cle()}\DefaultIcon"))
if SEVERE: controle(0)
dire("\nfini")
