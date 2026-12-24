"""Une fois l'icône des PDF corrigée, qu'est-ce qui décide le bureau à la redessiner ? Mêmes arguments que edge.py."""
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


@partie("Installation et choix")
def _():
    installer(ADRESSE, "My PDF"); fermer("Application install"); time.sleep(2)
    os.startfile(str(bureau)); time.sleep(4); l = attendre(question, 8)
    mypdf, toujours = (milieu(next(e for e in l if re.search(m, e[1]))) for m in ("^My PDF", "^(Always|Toujours)$")) if l else ((828, 450), (858, 822))
    clic(*mypdf); time.sleep(1); clic(*toujours); time.sleep(5); e = trouver("^Mémoriser mon choix", None, 5)
    if e: clic(e[2][0] + 14, milieu(e)[1]); time.sleep(.6); clic(*milieu(trouver("^Ouvrir$", "bouton", 5))); time.sleep(4)
    fermer(r"^(?!.*Edge$)My PDF"); bureau_vu("depart"); dire("  ", cle(), icone())


@partie("Ce qui réveille le bureau")
def _():
    ecrire_icone(PDF_EDGE); dire("  sans rien faire :", icone()); time.sleep(6); dire("  6 s après :", icone())
    prevenir(); dire("  avec le vrai signal de Windows :", icone()); photo("vrai-signal")
    for nom, f in {
        "ie4uinit -show": lambda: executer("ie4uinit -show"),
        "ie4uinit -ClearIconCache": lambda: executer("ie4uinit -ClearIconCache"),
        "F5 sur le bureau": lambda: (clic(1500, 900), touche(0x74)),
        "assoc sans droits": lambda: executer("cmd /c assoc .mypdf="),
        "taille des icônes": lambda: (clic(1500, 900), touche(CTRL, 0x10, 0x34), time.sleep(2), touche(CTRL, 0x10, 0x33)),
    }.items():
        a = remettre(); ecrire_icone(PDF_EDGE); f(); time.sleep(8); dire(f"  {nom} : {a} → {icone()}"); photo(re.sub(r"\W+", "-", nom))


@partie("La ligne complète")
def _():
    ligne = r"""cmd /c for /f %a in ('reg query HKCU\Software\Classes\.pdf\OpenWithProgids^|find "MSEdge."') do reg add HKCU\Software\Classes\%a\DefaultIcon /ve /f /d "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe,11"&taskkill /f /im explorer.exe&explorer"""
    dire("  longueur :", len(ligne), "| avant :", remettre()); executer(ligne)
    for s in range(1, 13):
        time.sleep(1.5)
        if s in (1, 2, 4, 8, 12): photo(f"ligne-{s}"); dire(f"    {s * 1.5} s : barre des tâches {bool(fenetres('', 'Shell_TrayWnd'))}, {icone()}, fenêtres {[t for _, t, c in fenetres('', 'CabinetWClass')]}")
dire("\nfini")
