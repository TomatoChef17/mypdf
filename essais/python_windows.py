"""La version Python sur un vrai Windows, dans la situation d'Othman : l'ancienne My PDF installée par Chrome, le Python de python.org,
« My PDF.zip » téléchargé sur le Bureau, et la ligne collée dans PowerShell. Mêmes arguments que edge.py."""
from pathlib import Path
exec(compile(Path(__file__).with_name("edge.py").read_text(encoding="utf-8").split("# --- Comme une personne")[0].replace("SEVERE = ", "SEVERE_VOULU = ").replace("if SEVERE:", "if False:"), "edge.py", "exec"))
exec(compile("def milieu" + Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split("def milieu", 1)[1].split("# Sans cela")[0], "icones.py", "exec"))
exec(compile("def ps(" + Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split("def ps(", 1)[1].split("@partie(\"Antivirus\")")[0], "icones.py", "exec"))
exec(compile("def installer_chrome" + Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split("def installer_chrome", 1)[1].split("@partie(\"Installation et choix\")")[0], "icones.py", "exec"))
exec(compile("def logo" + Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split("def logo", 1)[1].split("@partie(\"La ligne du logo\")")[0], "icones.py", "exec"))
import json, urllib.request

with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Policies\Microsoft\Windows\OOBE") as k: winreg.SetValueEx(k, "DisablePrivacyExperience", 0, winreg.REG_DWORD, 1)
SEVERE = SEVERE_VOULU
CHEZ, DONNEES, PY = LOCAL / r"Programs\My PDF", LOCAL / "My PDF", LOCAL / r"Programs\Python\Python313\python.exe"
LIGNE = r'& "$env:LOCALAPPDATA\Programs\Python\Python313\python.exe" (Get-ChildItem "$HOME\Desktop","$HOME\Downloads" -Filter "My PDF*.zip" | Sort-Object LastWriteTime | Select-Object -Last 1).FullName'
ZIP = MOI / "Desktop" / "My PDF.zip"
NOTRE = r"(^| - )My PDF$"
def nos(titre=NOTRE):
    """Les fenêtres de la nouvelle My PDF, reconnues à leur navigateur à part."""
    l = []
    for h, t, c in fenetres(titre, "Chrome_WidgetWin_1"):
        pid = wintypes.DWORD(); u32.GetWindowThreadProcessId(h, ctypes.byref(pid))
        if pid.value in navigateurs(): l.append((h, t, c))
    return l
_nav = {}
def navigateurs():
    if time.time() - _nav.get("t", 0) > 2: _nav.update(t=time.time(), l=[int(x) for x in ps("Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' or Name='msedge.exe'\" | Where-Object { $_.CommandLine -match 'My PDF.Fenetre( Edge)?' -and $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.ProcessId }").split()])
    return _nav["l"]
def pythons(): return ps("Get-CimInstance Win32_Process -Filter \"Name='pythonw.exe'\" | ForEach-Object { $_.ProcessId.ToString() + ' ' + $_.CommandLine }").splitlines()
def affiche(nom, s=25): return attendre(lambda: nos("^" + re.escape(nom) + " - My PDF$"), s)
def historique():
    try: return {d["nom"]: d for d in json.loads((DONNEES / "historique.json").read_text("utf-8"))}
    except Exception as e: return {"?": str(e)}
def fermer_nos():
    for h, _, _ in nos(): u32.PostMessageW(h, 0x10, 0, 0)
def bouton(motif, genre="bouton", s=8):
    e = attendre(lambda: next((e for h, _, _ in nos() for e in elements(h) if re.search(motif, e[1]) and (not genre or e[0] in genre.split("|"))), None), s, .4)
    if not e: raise RuntimeError("introuvable : " + motif)
    clic(*milieu(e)); return e
def demarrer(f): u32.SendInput(1, ctypes.create_string_buffer(40), 40); os.startfile(str(f))
def double_clic(nom):
    """À la souris, sur l'icône du bureau."""
    ps("(New-Object -ComObject Shell.Application).MinimizeAll()"); time.sleep(2)
    e = attendre(lambda: next((x for h, _, _ in fenetres("", "Progman|WorkerW") for x in elements(h) if x[0] == "ligne" and x[1].startswith(nom)), None), 8)
    x, y = milieu(e); clic(x, y - 10); time.sleep(1); u32.mouse_event(2, 0, 0, 0, 0); u32.mouse_event(4, 0, 0, 0, 0); time.sleep(.08); u32.mouse_event(2, 0, 0, 0, 0); u32.mouse_event(4, 0, 0, 0, 0)
def devant():
    h = u32.GetForegroundWindow(); return next((t for x, t, _ in fenetres() if x == h), h)
def incidents():
    f = DONNEES / "incidents.txt"
    if f.exists(): dire("  INCIDENTS :\n" + f.read_text("utf-8")[-3500:])
    return f.exists()


def cles(cle):
    r = []
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, cle) as k:
            while True: r.append(winreg.EnumKey(k, len(r)))
    except OSError: return r


@partie("Python, l'ancienne My PDF")
def _():
    f = Path(os.environ["TEMP"]) / "python-3.13.exe"; urllib.request.urlretrieve("https://www.python.org/ftp/python/3.13.9/python-3.13.9-amd64.exe", f)
    r = subprocess.run([str(f), "/quiet", "InstallAllUsers=0", "PrependPath=0", "Include_launcher=0", "Include_test=0", "Include_tcltk=0", "Include_pip=0", f"TargetDir={PY.parent}"]); dire("  python.org :", r.returncode, PY.exists())
    if not PY.exists(): PY.parent.parent.mkdir(parents=True, exist_ok=True); subprocess.run(["cmd", "/c", "mklink", "/J", str(PY.parent), sys.base_exec_prefix], capture_output=True)
    dire("  ", ps(f"$s = Get-AuthenticodeSignature -LiteralPath '{PY.with_name('pythonw.exe')}'; \"$($s.Status) $($s.SignerCertificate.Subject)\""))
    if "[sans chrome]" not in os.environ.get("MESSAGE", ""):
        installer_chrome(); time.sleep(3); os.startfile(str(bureau)); time.sleep(4); l = attendre(question, 8)
        for m in ("^My PDF", "^(Always|Toujours)$"): e = next((e for e in l or [] if re.search(m, e[1])), None); e and clic(*milieu(e)); time.sleep(1)
        e = trouver("(?i)^Mémoriser.+", None, 8, classe="Chrome_WidgetWin")
        if e: clic(e[2][0] + 14, milieu(e)[1]); time.sleep(.6); cliquer("^Ouvrir$", "bouton", 5); time.sleep(3)
        photo("ancienne"); dire("  par défaut :", classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice").get("ProgId"))
        for h, x, _ in fenetres("^My PDF$", "Chrome_WidgetWin_1"): u32.PostMessageW(h, 0x10, 0, 0)
        dire("  Chrome, resté ouvert :", fenetres("", "Chrome_WidgetWin_1"))
        dire("  inscrite :", [(k, classes(rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{k}")) for k in cles(r"Software\Microsoft\Windows\CurrentVersion\Uninstall")])
        dire("  raccourcis :", [p.name for p in (MOI / "Desktop").glob("*.lnk")])
if SEVERE:
    dire("\nContrôle intelligent des applications"); controle(1); t = temoin(); dire("  témoin :", t); verifier(t.startswith("refusé"), "Windows refuse un programme inconnu")


exec(compile("@partie(\"Antivirus\")" + Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split("@partie(\"Antivirus\")", 1)[1].split("def installer_chrome")[0], "icones.py", "exec"))


@partie("Installation")
def _():
    shutil.copyfile(Path(__file__).with_name("My-PDF.zip"), ZIP); open(f"{ZIP}:Zone.Identifier", "w").write("[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://claude.ai/\r\n")
    t = time.time(); subprocess.Popen(["powershell", "-NoLogo", "-NoProfile", "-NoExit", "-Command", LIGNE], creationflags=subprocess.CREATE_NEW_CONSOLE)
    r = attendre(lambda: nos("^My PDF$"), 60, .5); dire(f"  fenêtre au bout de {time.time() - t:.1f} s :", r); photo("fenetre"); verifier(bool(r), "My PDF s'ouvre après l'installation"); time.sleep(4); photo("accueil")
    dire("  devant :", u32.GetForegroundWindow(), r); dire("  à l'écran :", [x[1] for h, _, _ in r or [] for x in elements(h)][:60]); dire("  processus :", pythons())
    for h, t, c in fenetres("", "Chrome_WidgetWin"): dire("    ", h, t, c, [(g, n) for g, n, _ in elements(h) if g in ("bouton", "case")][:12])
    e = attendre(lambda: next((e for h, _, _ in fenetres("", "Chrome_WidgetWin") for e in elements(h) if e[0] == "bouton" and re.search("^(Supprimer|Désinstaller|Remove|Uninstall)$", e[1])), None), 12, .5); dire("  Chrome demande :", e); photo("chrome-demande")
    if e:
        u32.WindowFromPoint.argtypes = [wintypes.POINT]; q = next(h for h, _, _ in fenetres("", "Chrome_WidgetWin") if e in elements(h)); d = u32.GetAncestor(u32.WindowFromPoint(wintypes.POINT(*map(int, milieu(e)))), 2); dire("  par-dessus :", q, d); verifier(q == d, "la question de Chrome est bien visible")
    if e: clic(*milieu(e)); time.sleep(6); photo("ancienne-partie")
    verifier(not any("--uninstall-app-id" in str(classes(rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{k}")) for k in cles(r"Software\Microsoft\Windows\CurrentVersion\Uninstall")), "l'ancien My PDF est parti"); dire("  reste :", [(k, classes(rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{k}").get("UninstallString")) for k in cles(r"Software\Microsoft\Windows\CurrentVersion\Uninstall")]); time.sleep(4)
    u32.SetForegroundWindow(nos()[0][0]); time.sleep(1.5); bouton("^Régler$"); time.sleep(1); bouton("^Ouvrir les réglages$"); time.sleep(8); photo("reglages"); dire("  devant :", devant()); verifier(bool(re.search("Settings|Paramètres", str(devant()))), "les réglages de Windows passent devant"); dire("  réglages :", [x[1] for h, _, _ in fenetres("", "ApplicationFrameWindow") for x in elements(h)][:40]); subprocess.run(["taskkill", "/f", "/im", "SystemSettings.exe"], capture_output=True); time.sleep(1)
    dire("  raccourcis :", [p.name for p in (MOI / "Desktop").glob("*.lnk")], [p.name for p in (Path(os.environ["APPDATA"]) / r"Microsoft\Windows\Start Menu\Programs").rglob("*.lnk") if "PDF" in p.name]); photo("console"); incidents()


@partie("Premier double-clic")
def _():
    fermer_nos(); time.sleep(4); dire("  processus :", pythons()); double_clic("Dossier mixte"); time.sleep(4); photo("windows-demande"); l = attendre(question, 8); dire("  question de Windows :", [(g, t) for g, t, _ in l or []][:24])
    mypdf, toujours = (milieu(next(e for e in l if re.search(m, e[1]))) for m in ("^My PDF", "^(Always|Toujours)$")) if l else ((828, 450), (858, 822))
    clic(*mypdf); time.sleep(1); photo("my-pdf-choisi"); t = time.time(); clic(*toujours); r = affiche(bureau.stem, 25); dire(f"  {time.time() - t:.1f} s", r); time.sleep(2); photo("premier-pdf"); verifier(bool(r), "« Toujours » ouvre le PDF du Bureau dans My PDF")
    dire("  choix :", classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice")); dire("  devant :", r and u32.GetForegroundWindow() == r[0][0])


@partie("Double-clics")
def _():
    for f in (whatsapp, outlook, ancien, recu, gros):
        t = time.time(); demarrer(str(f)); r = affiche(f.stem, 15); dire(f"  {f.stem} : {time.time() - t:.1f} s", r, "devant" if r and u32.GetForegroundWindow() == r[0][0] else "PAS DEVANT"); verifier(bool(r), f"{f.stem} s'ouvre d'un double-clic"); time.sleep(1)
    photo("onglets"); dire("  fenêtres :", nos()); verifier(len(nos()) == 1, "tout dans la même fenêtre"); incidents()


def rect(h): r = wintypes.RECT(); u32.GetWindowRect(h, ctypes.byref(r)); return r.left, r.top, r.right, r.bottom
@partie("La place de la fenêtre")
def _():
    h = nos()[0][0]; dire("  au départ :", rect(h)); u32.SetWindowPos(h, None, 210, 90, 1400, 860, 0x14); time.sleep(1.5); a = rect(h); fermer_nos(); attendre(lambda: not pythons(), 12, .5)
    demarrer(str(bureau)); r = affiche(bureau.stem, 20); time.sleep(1.5); b = rect(r[0][0]); dire("  posée :", a, "rouverte :", b); verifier(max(abs(x - y) for x, y in zip(a, b)) < 14, "elle se rouvre où on l'a laissée")
    u32.ShowWindow(r[0][0], 3); time.sleep(1.5); dire("  ", bool(u32.IsZoomed(r[0][0])), (DONNEES / "fenetre.json").read_text()); fermer_nos(); attendre(lambda: not pythons(), 12, .5); demarrer(str(bureau)); r = affiche(bureau.stem, 20); time.sleep(1.5); photo("agrandie"); dire("  agrandie :", bool(u32.IsZoomed(r[0][0])), rect(r[0][0])); verifier(bool(u32.IsZoomed(r[0][0])), "agrandie, elle le reste"); u32.ShowWindow(r[0][0], 9); time.sleep(1)


@partie("À froid")
def _():
    fermer_nos(); v = attendre(lambda: not pythons(), 12, .5); dire("  tout s'arrête :", bool(v), pythons()); verifier(bool(v), "une fois fermé, plus rien ne tourne"); h = historique(); dire("  gardé :", {k: (v.get("page"), v.get("origineChemin", "")[-40:]) for k, v in h.items()}); verifier(len(h) >= 6, "l'historique est gardé")
    t = time.time(); demarrer(str(whatsapp)); r = affiche(whatsapp.stem, 30); dire(f"  à froid : {time.time() - t:.1f} s", r); time.sleep(1.5); photo("a-froid"); verifier(bool(r), "à froid, le PDF s'ouvre"); verifier(bool(r) and u32.GetForegroundWindow() == r[0][0], "et il est devant")


@partie("Ouvrir, imprimer")
def _():
    touche(CTRL, ord("O")); time.sleep(3); photo("choisir"); d = fenetres("Ouvrir un PDF", "#32770"); dire("  boîte :", d, u32.GetForegroundWindow()); verifier(bool(d), "la boîte « Ouvrir un PDF »")
    subprocess.run(["clip.exe"], input=str(bureau).encode("utf-16-le")); touche(CTRL, ord("V")); time.sleep(.5); touche(ENTREE); r = affiche(bureau.stem, 12); time.sleep(1); photo("choisi"); verifier(bool(r), "le PDF choisi s'ouvre")
    bouton("^(Imprimer|Imprimer .Ctrl.P.)$"); time.sleep(6); photo("impression"); e = attendre(lambda: next((e for h, _, _ in nos("") for e in elements(h) if re.search("(?i)destination|disposition|imprimante|copies", e[1])), None), 6); dire("  aperçu :", e); verifier(bool(e), "l'aperçu avant impression s'ouvre"); touche(ECHAP); time.sleep(1.5)


@partie("Signer")
def _():
    bouton("^(Signer|Signer ce PDF)$"); time.sleep(1.5); photo("signer"); x, y = 860, 500; u32.SetCursorPos(x, y); time.sleep(.2); u32.mouse_event(2, 0, 0, 0, 0)
    for i in range(40): u32.SetCursorPos(x + i * 6, y + (i % 9) * 7 - 20); time.sleep(.012)
    u32.mouse_event(4, 0, 0, 0, 0); time.sleep(.5); bouton("^Utiliser$"); time.sleep(1); bouton("^Signer ici$")
    f = attendre(lambda: next(iter((MOI / "Desktop").glob("*(sign*.pdf")), None), 15); time.sleep(1.5); photo("signe"); dire("  copie :", f, f and f.stat().st_size, f and f.read_bytes()[:5]); verifier(bool(f), "la copie signée est à côté de l'original")
    bouton("^Copier le fichier", None); time.sleep(1); c = ps("(Get-Clipboard -Format FileDropList).FullName"); dire("  presse-papiers :", c); verifier("(sign" in c, "le fichier est dans le presse-papiers"); touche(ECHAP)


@partie("Partager, montrer, autre fenêtre")
def _():
    bouton("^(Partager|Envoyer ou copier le fichier)$"); time.sleep(1); bouton("^Envoyer à", None); time.sleep(6); photo("partage"); clic(1149, 289); time.sleep(1.5)
    bouton("^(Partager|Envoyer ou copier le fichier)$"); time.sleep(1); bouton("^Afficher dans le dossier", None); r = attendre(lambda: fenetres("", "CabinetWClass"), 10); time.sleep(2); photo("dossier"); dire("  explorateur :", r); dire("  devant :", devant()); verifier(bool(r) and u32.GetForegroundWindow() in [x[0] for x in r], "l'Explorateur montre le fichier, devant")
    for h, _, _ in r or []: u32.PostMessageW(h, 0x10, 0, 0)
    time.sleep(1); bouton("^Plus d’options$"); time.sleep(.8); photo("menu"); bouton("nouvelle fenêtre", None); r = attendre(lambda: len(nos()) == 2, 12); time.sleep(2); photo("deux-fenetres"); dire("  ", nos()); verifier(bool(r), "une deuxième fenêtre")
    verifier(u32.GetForegroundWindow() in [x[0] for x in nos()], "elle est devant")
    if r: u32.PostMessageW(u32.GetForegroundWindow(), 0x10, 0, 0); time.sleep(2); dire("  reste :", nos(), pythons()); verifier(len(nos()) == 1 and bool(pythons()), "en fermer une laisse l'autre")


@partie("Accueil, réglages, icônes")
def _():
    touche(CTRL, 0x10, ord("A")); time.sleep(3); photo("accueil-rempli"); dire("  ", [x[1] for h, _, _ in nos() for x in elements(h) if x[0] in ("bouton", "onglet", "texte")][:50])
    fermer_nos(); bureau_vu("bureau"); dire("  icône :", icone(), logo(), "| raccourcis :", [p.name for p in (MOI / "Desktop").glob("*.lnk")]); verifier(icone().startswith("icône PDF") and logo().startswith("logo"), "les PDF du Bureau ont l'icône et son logo")
    demarrer(str(MOI / "Desktop" / "My PDF.lnk")); r = attendre(lambda: nos("^My PDF$"), 20); time.sleep(3); photo("depuis-le-raccourci"); verifier(bool(r), "le raccourci du Bureau")
    incidents()


@partie("Refaire l'installation par-dessus")
def _():
    avant = pythons(); t = time.time(); r = subprocess.run([str(PY), str(ZIP)], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120, env={**os.environ, "PYTHONIOENCODING": "utf-8"}); dire(f"  {time.time() - t:.1f} s, code {r.returncode}", (r.stdout + r.stderr).strip()[-900:]); time.sleep(3); photo("refaite")
    dire("  ", avant, "->", pythons()); verifier(r.returncode == 0 and bool(nos()), "réinstallé par-dessus, fenêtre ouverte"); verifier(len(historique()) >= 6, "l'historique est toujours là")


@partie("Écran grossi à 150 %")
def _():
    fermer_nos(); attendre(lambda: not pythons(), 12, .5); dire("  réglage :", u32.SystemParametersInfoW(0x9F, 2, None, 1)); time.sleep(3)
    demarrer(str(bureau)); r = affiche(bureau.stem, 20); time.sleep(2); a = rect(r[0][0]); photo("grossi"); u32.SetWindowPos(r[0][0], None, 160, 60, 1500, 900, 0x14); time.sleep(1.5); fermer_nos(); attendre(lambda: not pythons(), 12, .5)
    demarrer(str(bureau)); r = affiche(bureau.stem, 20); time.sleep(2); b = rect(r[0][0]); dire("  échelle :", u32.GetDpiForWindow(r[0][0]), a, "puis", b); photo("grossi-rouvert"); verifier(max(abs(x - y) for x, y in zip(b, (160, 60, 1660, 960))) < 14, "à 150 %, elle se rouvre aussi où on l'a laissée")
    touche(CTRL, ord("O")); time.sleep(3); photo("grossi-choisir"); touche(ECHAP); u32.SystemParametersInfoW(0x9F, 0, None, 1); time.sleep(2)


@partie("Avec Edge, sans Chrome")
def _():
    fermer_nos(); attendre(lambda: not pythons(), 12, .5); c = r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe"
    with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, c, 0, winreg.KEY_ALL_ACCESS) as k: avant = winreg.QueryValueEx(k, "")[0]; winreg.SetValueEx(k, "", 0, winreg.REG_SZ, r"C:\nulle\part.exe")
    t = time.time(); demarrer(bureau); r = affiche(bureau.stem, 40); dire(f"  {time.time() - t:.1f} s", r); time.sleep(3); photo("avec-edge"); verifier(bool(r), "sans Chrome, Edge prend le relais"); verifier((DONNEES / "Fenetre Edge").exists(), "avec son propre rangement"); fermer_nos(); verifier(bool(attendre(lambda: not pythons(), 15, .5)), "et tout s'arrête aussi")
    with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, c, 0, winreg.KEY_ALL_ACCESS) as k: winreg.SetValueEx(k, "", 0, winreg.REG_SZ, avant)


@partie("Désinstaller")
def _():
    c = classes(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\MyPDF.Document"); dire("  ", c); subprocess.Popen(c["UninstallString"]); d = attendre(lambda: fenetres("^My PDF$", "#32770"), 15); time.sleep(1); photo("desinstaller"); dire("  ", d); touche(ENTREE)
    time.sleep(4); d = attendre(lambda: fenetres("^My PDF$", "#32770"), 20); photo("effacer-aussi"); touche(ENTREE); time.sleep(5); photo("enleve"); touche(ENTREE); time.sleep(2)
    dire("  reste :", CHEZ.exists(), [p.name for p in DONNEES.glob("*")], [p.name for p in (MOI / "Desktop").glob("*.lnk")], classes(r"Software\Classes\.pdf\OpenWithProgids"), classes(r"Software\RegisteredApplications"), classes(r"Software\Classes\MyPDF.Document"))
    verifier(not CHEZ.exists() and not classes(r"Software\Classes\MyPDF.Document") and not (MOI / "Desktop/My PDF.lnk").exists(), "tout est parti"); verifier((DONNEES / "historique.json").exists(), "l'historique, lui, est gardé")


if incidents(): rates.append("des incidents")
a = alertes(); dire("\nalertes de l'antivirus :", a or "aucune"); (a.lower().count("eicar") < len([x for x in a.splitlines() if x.strip()])) and rates.append("une alerte")
if SEVERE:
    dire("\n  témoin, à la fin :", temoin()); dire("  refusés :", ps("Get-WinEvent -LogName 'Microsoft-Windows-CodeIntegrity/Operational' -MaxEvents 400 -ErrorAction SilentlyContinue | Where-Object { $_.Id -in 3077, 3033 } | ForEach-Object { ($_.Message -replace '\\s+', ' ').Substring(0, 200) } | Select-Object -Unique -First 12")); controle(0)
dire("\n" + ("À REVOIR : " + " ; ".join(rates) if rates else "TOUT EST BON"))
