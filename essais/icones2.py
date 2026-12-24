"""L'icône des PDF ouverts par My PDF, avant et après la petite réparation, puis après un redémarrage de tout. Mêmes arguments que edge.py."""
from pathlib import Path
exec(compile(Path(__file__).with_name("icones.py").read_text(encoding="utf-8").split('@partie("Installation des essais")')[0], "icones.py", "exec"))

LIGNE = r"""cmd /c for /f "tokens=3" %a in ('reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice /v ProgId') do reg add HKCU\Software\Classes\%a\DefaultIcon /ve /f /d "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe,13"&ie4uinit -show"""
def etat(quand):
    k = classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice").get("ProgId"); dire(f"  {quand} :", k, classes(rf"Software\Classes\{k}\DefaultIcon"))


@partie("Installation et choix")
def _():
    dire("  icône des PDF d'Edge :", classes(r"SOFTWARE\Classes\MSEdgePDF\DefaultIcon", winreg.HKEY_LOCAL_MACHINE)); bureau_vu("depart")
    installer(ADRESSE, "My PDF"); fermer("Application install"); time.sleep(2)
    os.startfile(str(bureau)); time.sleep(4); l = attendre(question, 8)
    mypdf, toujours = (milieu(next(e for e in l if re.search(m, e[1]))) for m in ("^My PDF", "^(Always|Toujours)$")) if l else ((828, 450), (858, 822))
    clic(*mypdf); time.sleep(1); clic(*toujours); time.sleep(5); e = trouver("^Mémoriser mon choix", None, 5)
    if e: clic(e[2][0] + 14, milieu(e)[1]); time.sleep(.6); clic(*milieu(trouver("^Ouvrir$", "bouton", 5))); time.sleep(4)
    time.sleep(20); etat("après le choix"); bureau_vu("apres-le-choix")


@partie("La ligne à coller")
def _():
    dire("  longueur :", len(LIGNE)); subprocess.run(["clip.exe"], input=LIGNE.encode("utf-16-le"))
    touche(0x5B, ord("R")); time.sleep(2); touche(CTRL, ord("V")); time.sleep(.8); photo("executer"); touche(ENTREE); time.sleep(.4); photo("pendant"); time.sleep(5); etat("après la ligne"); photo("repare")


@partie("Après un redémarrage")
def _():
    subprocess.run(["taskkill", "/f", "/im", "msedge.exe"], capture_output=True); time.sleep(2); os.startfile(str(whatsapp)); time.sleep(12); photo("rouvert"); etat("Edge relancé")
    subprocess.run(["taskkill", "/f", "/im", "msedge.exe"], capture_output=True); subprocess.run(["taskkill", "/f", "/im", "explorer.exe"], capture_output=True); time.sleep(2)
    if not fenetres("", "Shell_TrayWnd"): subprocess.Popen(["explorer.exe"])
    time.sleep(10); bureau_vu("explorateur-relance"); etat("bureau relancé")


@partie("Et avec Chrome")
def _():
    chrome = next((p for v in ("ProgramFiles", "ProgramFiles(x86)") if (p := Path(os.environ[v]) / r"Google\Chrome\Application\chrome.exe").exists()), None)
    if not chrome: dire("  pas de Chrome ici"); return
    subprocess.Popen([str(chrome), "--lang=fr", "--no-first-run", "--no-default-browser-check", "--start-maximized", "http://localhost:8123/c/"])
    attendre(lambda: fenetres("Essai C", "Chrome_WidgetWin"), 40); time.sleep(3); photo("chrome"); b = trouver("^Installer$", "bouton", 30, "Essai C"); clic(*milieu(b)); time.sleep(3); photo("chrome-demande"); inventaire("", "Chrome_WidgetWin", 25); touche(ENTREE); time.sleep(8); photo("chrome-installe")
    prog = list(attendre(lambda: classes(r"Software\Classes\.pdfc\OpenWithProgids"), 30) or {}); dire("  .pdfc :", prog)
    for k in prog:
        arbre(rf"Software\Classes\{k}")
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\.pdfc") as c: winreg.SetValueEx(c, "", 0, winreg.REG_SZ, k)
    (MOI / "Desktop" / "Essai C.pdfc").write_bytes(b"%PDF-1.4"); subprocess.run(["ie4uinit.exe", "-show"]); time.sleep(3); bureau_vu("bureau-chrome")
if SEVERE: controle(0)
dire("\nfini")
