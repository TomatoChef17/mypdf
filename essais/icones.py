"""Quelle icône Windows donne-t-il aux fichiers d'une application web installée par Edge ? Installe la même petite application
avec plusieurs façons de déclarer l'icône de ses documents, et photographie le bureau. Mêmes arguments que edge.py."""
import json
from pathlib import Path
exec(compile(Path(__file__).with_name("edge.py").read_text(encoding="utf-8").split("# --- Comme une personne")[0], "edge.py", "exec"))

D = "icones/document-256.png"
FACONS = {
    "a": ("comme aujourd'hui : une image de 256", [{"src": D, "sizes": "256x256", "type": "image/png"}]),
    "b": ("rien de déclaré", None),
    "c": ("toutes les tailles", [{"src": f"doc/{t}.png", "sizes": f"{t}x{t}", "type": "image/png"} for t in (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)]),
    "d": ("un fichier .ico", [{"src": "doc/document.ico", "sizes": "16x16 20x20 24x24 32x32 40x40 48x48 64x64 96x96 128x128 256x256", "type": "image/x-icon"}]),
    "e": ("48 et 256, usage précisé", [{"src": f"doc/{t}.png", "sizes": f"{t}x{t}", "type": "image/png", "purpose": "any"} for t in (48, 256)]),
}
base = racine / "mypdf"
for x, (_, icones) in FACONS.items():
    d = racine / x; d.mkdir(); shutil.copytree(base / "icones", d / "icones"); shutil.copytree(Path(__file__).parent / "doc", d / "doc")
    f = {"action": "./", "accept": {f"application/x-essai-{x}": [f".pdf{x}"]}}
    if icones: f["icons"] = icones
    m = json.loads((base / "manifest.webmanifest").read_text(encoding="utf-8")); m.update(id=f"/{x}/", name=f"Essai {x.upper()}", short_name=f"Essai {x.upper()}", file_handlers=[f]); m.pop("launch_handler", None)
    (d / "manifest.webmanifest").write_text(json.dumps(m), encoding="utf-8")
    (d / "index.html").write_text(f'<!doctype html><meta charset="utf-8"><title>Essai {x.upper()}</title><link rel="manifest" href="manifest.webmanifest"><h1>Essai {x.upper()}</h1><button id="b" style="font-size:30px" hidden>Installer</button><script src="i.js"></script>', encoding="utf-8")
    (d / "i.js").write_text("addEventListener('beforeinstallprompt', e => { e.preventDefault(); b.hidden = false; b.onclick = () => e.prompt(); });", encoding="utf-8")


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
def paquets(): 
    l = subprocess.run(["powershell", "-NoProfile", "-c", "Get-AppxPackage | Where-Object { $_.Name -match 'localhost' } | ForEach-Object { $_.InstallLocation }"], capture_output=True, text=True).stdout.split("\n")
    return [Path(x.strip()) for x in l if x.strip()]


@partie("Installation des essais")
def _():
    for x, (quoi, _) in FACONS.items():
        dire(f"  {x.upper()} : {quoi}"); installer(f"http://localhost:8123/{x}/", f"Essai {x.upper()}"); fermer(f"Essai {x.upper()}|Application install")
    attendre(lambda: all(classes(rf"Software\Classes\.pdf{x}\OpenWithProgids") for x in FACONS), 60)
    for x, (quoi, _) in FACONS.items():
        prog = list(classes(rf"Software\Classes\.pdf{x}\OpenWithProgids")); dire(f"\n  {x.upper()} ({quoi}) :", prog)
        for k in prog:
            arbre(rf"Software\Classes\{k}")
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\.pdf{x}") as c: winreg.SetValueEx(c, "", 0, winreg.REG_SZ, k)
        (MOI / "Desktop" / f"Essai {x.upper()}.pdf{x}").write_bytes(b"%PDF-1.4")
    for i, d in enumerate(paquets()):
        dire(f"\n  paquet {d.name}"); 
        try:
            for f in sorted(d.rglob("*")): dire("     ", f.relative_to(d), f.stat().st_size if f.is_file() else "")
            shutil.copytree(d, SORTIE / f"paquet-{i}", copy_function=shutil.copyfile)
        except Exception as e: dire("     ", e)
    dossiers = LOCAL / r"Microsoft\Edge\User Data\Default\Web Applications"
    dire("\n  dossiers d'Edge :"); 
    for f in sorted(dossiers.rglob("*")):
        if f.is_file(): dire("     ", f.relative_to(dossiers), f.stat().st_size)
    ctypes.windll.shell32.SHChangeNotify(0x08000000, 0, None, None); time.sleep(3); bureau_vu("bureau-essais")


@partie("Le vrai My PDF")
def _():
    installer(ADRESSE, "My PDF"); fermer("Application install"); time.sleep(3); bureau_vu("avant-le-choix")
    os.startfile(str(bureau)); time.sleep(4); l = attendre(question, 8)
    mypdf, toujours = (milieu(next(e for e in l if re.search(m, e[1]))) for m in ("^My PDF", "^(Always|Toujours)$")) if l else ((828, 450), (858, 822))
    clic(*mypdf); time.sleep(1); clic(*toujours); time.sleep(5); photo("question-edge")
    e = trouver("^Mémoriser mon choix", None, 5)
    if e: clic(e[2][0] + 14, milieu(e)[1]); time.sleep(.6); clic(*milieu(trouver("^Ouvrir$", "bouton", 5))); time.sleep(4)
    for k in classes(r"Software\Classes\.pdf\OpenWithProgids"): dire("   ", k); arbre(rf"Software\Classes\{k}")
    dire("  choix :", classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice"), classes(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoiceLatest\ProgId"))
    bureau_vu("apres-le-choix")
dire("\nfini")
