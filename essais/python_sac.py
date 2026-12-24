"""Que laisse passer le « Contrôle intelligent des applications » : un .exe fait sur place avec PyInstaller ? Un simple script Python ? Mêmes arguments que edge.py."""
from pathlib import Path
exec(compile(Path(__file__).with_name("edge.py").read_text(encoding="utf-8").split("# --- Comme une personne")[0].replace("SEVERE = ", "SEVERE = False and "), "edge.py", "exec"))
import urllib.request

T = Path(os.environ["TEMP"]) / "atelier-python"; shutil.rmtree(T, ignore_errors=True); T.mkdir()
def lancer(quoi, *a, s=90, **o):
    try: r = subprocess.run(list(a), capture_output=True, text=True, timeout=s, **o); dire(f"  {quoi} : code {r.returncode} | {(r.stdout + r.stderr).strip()[-300:]!r}"); return r
    except OSError as e: dire(f"  {quoi} : REFUSÉ par Windows ({e.winerror}) {e.strerror}")
    except subprocess.TimeoutExpired: dire(f"  {quoi} : trop long")
def signature(f): return subprocess.run(["powershell", "-NoProfile", "-c", f"$env:PSModulePath = \"$env:windir\\System32\\WindowsPowerShell\\v1.0\\Modules\"; $s = Get-AuthenticodeSignature -LiteralPath '{f}'; \"$($s.Status) $($s.SignerCertificate.Subject)\""], capture_output=True, text=True).stdout.strip()[:120]


@partie("Fabriquer")
def _():
    (T / "bonjour.py").write_text("import sys, pathlib\npathlib.Path(sys.argv[1]).write_text('bonjour')\nprint('bonjour depuis PyInstaller')\n", encoding="utf-8")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pyinstaller"], capture_output=True)
    for mode in ("--onefile", "--onedir"):
        lancer("PyInstaller " + mode, sys.executable, "-m", "PyInstaller", "--noconfirm", mode, "--name", "bonjour" + mode[2:], "--distpath", str(T / "dist"), "--workpath", str(T / "w"), "--specpath", str(T), str(T / "bonjour.py"), s=240)
    global exes; exes = sorted(T.glob("dist/**/bonjour*.exe")); dire("  fabriqués :", [(str(e.relative_to(T)), e.stat().st_size, signature(e)) for e in exes])
    for e in exes: lancer(f"{e.name}, contrôle éteint", str(e), str(T / "a.txt"))
    # L'installateur officiel de Python, celui qu'une personne téléchargerait.
    global officiel; officiel = T / "python-officiel.exe"; urllib.request.urlretrieve("https://www.python.org/ftp/python/3.13.9/python-3.13.9-amd64.exe", officiel); dire("  python.org :", officiel.stat().st_size, signature(officiel)); open(f"{officiel}:Zone.Identifier", "w").write("[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://www.python.org/\r\n")


@partie("Contrôle allumé")
def _():
    controle(1); dire("  témoin compilé sur place en C# :", temoin())
    # Refaits après coup : un fichier que Windows n'a encore jamais vu.
    lancer("PyInstaller, contrôle allumé", sys.executable, "-m", "PyInstaller", "--noconfirm", "--onefile", "--name", "bonjour2", "--distpath", str(T / "dist"), "--workpath", str(T / "w2"), "--specpath", str(T), str(T / "bonjour.py"), s=240)
    for e in sorted(T.glob("dist/**/bonjour*.exe")): lancer(f"{e.name}, contrôle allumé", str(e), str(T / "b.txt"))
    dire("  signature du Python d'ici :", signature(sys.executable))
    lancer("Python officiel s'installe", str(officiel), "/quiet", "InstallAllUsers=0", "PrependPath=0", "Include_launcher=1", "InstallLauncherAllUsers=0", "Include_test=0", f"TargetDir={T / 'py'}", s=240)
    py = T / "py" / "python.exe"; dire("  ", py.exists(), signature(py), signature(T / "py" / "DLLs" / "_ctypes.pyd"), signature(T / "py" / "DLLs" / "tk86t.dll"))
    lancer("un script tout simple, contrôle allumé", str(py), "-c", "import ctypes, winreg, http.server, sqlite3, ssl, tkinter, json; print('tout se charge', ctypes.windll.kernel32.GetCurrentProcessId())")
    f = T / "essai.pyw"; f.write_text("import pathlib, ctypes, winreg, http.server\npathlib.Path(__file__).with_name('double-clic.txt').write_text('ouvert')\n", encoding="utf-8"); open(f"{f}:Zone.Identifier", "w").write("[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://claude.ai/\r\n")
    dire("  .pyw s'ouvre avec :", classes(r"Software\Classes\.pyw"), classes(r"Software\Classes\Python.NoConFile\shell\open\command"))
    try: os.startfile(str(f))
    except OSError as e: dire("  double-clic sur le script : refusé", e)
    time.sleep(6); photo("double-clic-script"); dire("  double-clic sur un script téléchargé :", (T / "double-clic.txt").exists(), "| fenêtres :", [x for x in fenetres() if x[1] and "Program Manager" not in x[1]][:8])
controle(0); dire("\nfini")
