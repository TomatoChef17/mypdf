"""Quand Edge installe My PDF sans créer de paquet Windows, il écrit « ,0 » à la place de l'icône des PDF : ils deviennent des pages blanches.
Colle dans « Exécuter » la ligne qui répare, relance le bureau et regarde l'icône. Mêmes arguments que edge.py."""
from pathlib import Path
exec(compile(Path(__file__).with_name("edge.py").read_text(encoding="utf-8").split("# --- Comme une personne")[0], "edge.py", "exec"))


def milieu(e): return (e[2][0] + e[2][2]) / 2, (e[2][1] + e[2][3]) / 2
def arbre(cle, retrait="      "):
    """Tout ce que Windows a noté sous une clé."""
    for nom, v in classes(cle).items(): dire(f"{retrait}{nom or '(défaut)'} = {str(v)[:230]!r}")
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, cle) as k:
            i = 0
            while True:
                try: s = winreg.EnumKey(k, i); i += 1
                except OSError: break
                dire(f"{retrait}[{s}]"); arbre(cle + "\\" + s, retrait + "    ")
    except OSError: pass
def installer(adresse, titre):
    subprocess.Popen([str(EDGE), "--lang=fr", "--no-first-run", "--start-maximized", adresse])
    attendre(lambda: fenetres(titre, "Chrome_WidgetWin"), 40); b = trouver("^Installer$", "bouton", 30, titre); time.sleep(1); clic(*milieu(b)); time.sleep(2)
    e = attendre(lambda: next((e for h, _, _ in fenetres("^Installer", "Chrome_WidgetWin") for e in elements(h) if e[0] == "bouton" and e[1] == "Installer"), None), 10); clic(*milieu(e))
    attendre(lambda: fenetres("Application install", "Chrome_WidgetWin"), 20); time.sleep(2)
def fermer(titre):
    for h, _, _ in fenetres(titre, "Chrome_WidgetWin"): u32.PostMessageW(h, 0x10, 0, 0)
    time.sleep(1)
def bureau_vu(nom):
    subprocess.run(["powershell", "-NoProfile", "-c", "(New-Object -ComObject Shell.Application).MinimizeAll()"]); time.sleep(2.5); photo(nom)
def cle(): return classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice").get("ProgId")
def executer(ligne):
    subprocess.run(["clip.exe"], input=ligne.encode("utf-16-le")); touche(0x5B, ord("R")); time.sleep(1.5); touche(CTRL, ord("V")); time.sleep(.6); touche(ENTREE)
def icone():
    """Rouge au milieu : l'icône PDF est là ; blanc : elle n'y est pas."""
    g = [b for h, _, _ in fenetres("", "Progman|WorkerW") for t, nom, b in elements(h) if t == "ligne" and nom.startswith("Dossier mixte")]
    if not g: return "introuvable"
    a, b, c, d = g[0]; im = ImageGrab.grab().crop((a, b, c, d - 20)).convert("RGB"); px = list(im.getdata()); r = sum(p[0] > 180 and p[1] < 70 and p[2] < 90 for p in px)
    return f"icône PDF ({r})" if r > 60 else f"pas d'icône PDF ({r})"


# Sans cela, cette machine jamais configurée ressort son écran de bienvenue dès que le bureau redémarre.
with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Policies\Microsoft\Windows\OOBE") as k: winreg.SetValueEx(k, "DisablePrivacyExperience", 0, winreg.REG_DWORD, 1)
# « Exécuter » coupe tout ce qui dépasse 259 caractères.
LIGNE = r'''cmd /c for /f %a in ('reg query HKCU\Software\Classes\.pdf\OpenWithProgids^|find "MSEdge."') do reg add HKCU\Software\Classes\%a\DefaultIcon /ve /f /d "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe,11"'''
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
    dire("  longueur :", len(LIGNE), "| avant :", icone()); executer(LIGNE); time.sleep(3); photo("ligne"); dire("  écrit :", classes(rf"Software\Classes\{cle()}\DefaultIcon"))
    subprocess.run(["taskkill", "/f", "/im", "explorer.exe"], capture_output=True); time.sleep(1); subprocess.Popen(["explorer.exe"]); time.sleep(10); photo("bureau-relance")
    verifier("pas" not in icone(), "l'icône PDF est là"); time.sleep(10); dire("  alertes :", alertes())


@partie("Et ensuite")
def _():
    os.startfile(str(whatsapp)); r = ouvert(whatsapp.stem, 20); photo("rouvert"); dire("  un PDF s'ouvre toujours :", bool(r)); fermer(r"^(?!.*Edge$)My PDF"); bureau_vu("fin"); dire("  ", icone(), classes(rf"Software\Classes\{cle()}\DefaultIcon"))
if SEVERE: controle(0)
dire("\nfini")
