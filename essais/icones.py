"""Les PDF ouverts par My PDF gardent-ils une icône ? Installe l'appli avec Edge, ou avec Chrome si le message d'envoi contient [chrome],
colle dans « Exécuter » la ligne qui répare, et regarde le bureau. Mêmes arguments que edge.py."""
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
AVEC_CHROME = "[chrome]" in os.environ.get("MESSAGE", "")
# « Exécuter » coupe tout ce qui dépasse 259 caractères.
LIGNE = r'''cmd /c for /f %a in ('reg query HKCU\Software\Classes /s /v FileExtensions /f .pdf^|find "\"') do reg add %a\DefaultIcon /ve /f /d "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe,11"&taskkill /f /im explorer.exe&start explorer'''
# Même chose avec l'icône de My PDF, téléchargée sur le bureau : la ligne la range à l'abri, puis l'inscrit.
# « Exécuter » remplace les %VARIABLES% avant de couper à 259 caractères ; écrites !VARIABLES!, c'est cmd qui s'en charge, après.
LIGNE_LOGO = r'''cmd /v /c move /y "!USERPROFILE!\Desktop\MyPDF.ico" "!APPDATA!"&&for /f %a in ('reg query HKCU\Software\Classes /s /v FileExtensions /f .pdf^|find "\"') do reg add %a\DefaultIcon /ve /f /d "!APPDATA!\MyPDF.ico"&taskkill /f /im explorer.exe&start explorer'''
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


def installer_chrome():
    chrome = next(p for v in ("ProgramFiles", "ProgramFiles(x86)") if (p := Path(os.environ[v]) / r"Google\Chrome\Application\chrome.exe").exists())
    with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Policies\Google\Chrome") as k: winreg.SetValueEx(k, "ApplicationLocaleValue", 0, winreg.REG_SZ, "fr")
    dire("  Chrome", ps(f"(Get-Item '{chrome}').VersionInfo.ProductVersion"))
    subprocess.Popen([str(chrome), "--lang=fr", "--no-first-run", "--no-default-browser-check", "--start-maximized", ADRESSE])
    attendre(lambda: fenetres("My PDF", "Chrome_WidgetWin"), 40); b = trouver("^Installer$", "bouton", 40, "My PDF"); time.sleep(1); photo("chrome-page"); clic(*milieu(b))
    for i in range(4):
        time.sleep(2.5); photo(f"chrome-{i}")
        l = [(t, e) for h, t, _ in fenetres("", "Chrome_WidgetWin") for e in elements(h) if e[0] == "bouton" and re.search("^(Installer|Suivant|Continuer|Terminé|Next|Install|OK)$", e[1]) and e[2] != b[2]]
        dire(f"  étape {i} :", fenetres("", "Chrome_WidgetWin"), l)
        if not l: break
        clic(*milieu(l[0][1]))


@partie("Installation et choix")
def _():
    if AVEC_CHROME: installer_chrome()
    else: installer(ADRESSE, "My PDF"); fermer("Application install")
    time.sleep(3); os.startfile(str(bureau)); time.sleep(4); l = attendre(question, 8); photo("windows-demande"); dire("  question :", [t for _, t, _ in l or []][:16])
    mypdf, toujours = (milieu(next(e for e in l if re.search(m, e[1]))) for m in ("^My PDF", "^(Always|Toujours)$")) if l else ((828, 450), (858, 822))
    clic(*mypdf); time.sleep(1); clic(*toujours); time.sleep(5); photo("autorisation"); e = trouver("(?i)^(Mémoriser|Ne plus|Toujours).+", None, 5, classe="Chrome_WidgetWin"); dire("  le navigateur demande :", e)
    if e: clic(e[2][0] + 14, milieu(e)[1]); time.sleep(.6)
    else: inventaire("", "Chrome_WidgetWin", 30)
    o = trouver("^(Ouvrir|Autoriser)$", "bouton", 4)
    if o: clic(*milieu(o)); time.sleep(4)
    photo("ouvert"); fermer(r"^(?!.*(Edge|Chrome)$)My PDF"); bureau_vu("depart"); dire("  ", cle(), icone())
    dire("  .pdf :", classes(r"Software\Classes\.pdf\OpenWithProgids"), classes(r"Software\Classes\.pdf")); arbre(rf"Software\Classes\{cle()}")
    for q in (r"reg query HKCU\Software\Classes /s /v FileExtensions /f .pdf", r"reg query HKCU\Software\Classes /s /v FileExtensions"): dire("  >", q, "\n" + subprocess.run(q, capture_output=True, text=True).stdout)


@partie("La ligne")
def _():
    dire("  longueur :", len(LIGNE), "| avant :", icone()); executer(LIGNE)
    for i in range(1, 11):
        time.sleep(1)
        if i in (1, 2, 3, 5, 10): dire(f"    {i} s :", icone(), "| barre des tâches", bool(fenetres("", "Shell_TrayWnd")), "| fenêtres noires", [t for _, t, c in fenetres("", "CASCADIA|ConsoleWindowClass") if "GitHub" not in t])
        if i in (1, 3, 10): photo(f"ligne-{i}")
    verifier(icone().startswith("icône PDF"), "l'icône PDF est là"); dire("  écrit :", classes(rf"Software\Classes\{cle()}\DefaultIcon")); time.sleep(10); dire("  alertes :", alertes())


def logo():
    """Le marque-page jaune du logo se voit-il sur l'icône du PDF ?"""
    g = [b for h, _, _ in fenetres("", "Progman|WorkerW") for t, nom, b in elements(h) if t == "ligne" and nom.startswith("Dossier mixte")]
    if not g: return "introuvable"
    a, b, c, d = g[0]; px = list(ImageGrab.grab().crop((a, b, c, d - 20)).convert("RGB").getdata()); j = sum(p[0] > 225 and p[1] > 185 and p[2] < 110 for p in px)
    return f"logo ({j})" if j > 5 else f"pas de logo ({j})"


@partie("La ligne du logo")
def _():
    f = MOI / "Desktop" / "MyPDF.ico"; shutil.copyfile(Path(__file__).with_name("MyPDF.ico"), f); open(f"{f}:Zone.Identifier", "w").write("[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://claude.ai/\r\n"); time.sleep(3)
    bureau_vu("logo-avant"); dire("  longueur :", len(LIGNE_LOGO), "| avant :", logo()); executer(LIGNE_LOGO)
    for i in range(1, 11):
        time.sleep(1)
        if i in (1, 2, 3, 5, 10): dire(f"    {i} s :", logo(), "| barre des tâches", bool(fenetres("", "Shell_TrayWnd")), "| fenêtres noires", [t for _, t, c in fenetres("", "CASCADIA|ConsoleWindowClass") if "GitHub" not in t])
    photo("logo-apres"); verifier(logo().startswith("logo"), "le logo est sur les PDF"); dire("  écrit :", classes(rf"Software\Classes\{cle()}\DefaultIcon"), "| rangé :", (Path(os.environ["APPDATA"]) / "MyPDF.ico").exists(), "| encore sur le bureau :", f.exists())
    for touche_, nom in ((0x31, "tres-grandes"), (0x32, "grandes"), (0x34, "petites"), (0x33, "moyennes")): clic(1500, 900); touche(CTRL, 0x10, touche_); time.sleep(2); photo(f"logo-{nom}")
    executer(LIGNE_LOGO); time.sleep(5); dire("  collée une deuxième fois :", logo(), classes(rf"Software\Classes\{cle()}\DefaultIcon")); dire("  alertes :", alertes())


@partie("Et ensuite")
def _():
    os.startfile(str(whatsapp)); r = ouvert(whatsapp.stem, 20); photo("rouvert"); dire("  ", logo()); dire("  un PDF s'ouvre toujours :", bool(r)); fermer(r"^(?!.*(Edge|Chrome)$)My PDF"); bureau_vu("fin"); dire("  ", icone(), classes(rf"Software\Classes\{cle()}\DefaultIcon"))
if SEVERE: controle(0)
dire("\nfini")
