"""Installe la version web de My PDF avec Edge, comme le ferait une personne, puis ouvre des PDF d'un double-clic.
Usage, sur Windows : edge.py <dossier des résultats> <dossier des PDF d'essai> <dossier du site, ou son adresse>"""
import ctypes, functools, http.server, os, re, shutil, socketserver, subprocess, sys, threading, time, traceback, winreg
from ctypes import wintypes
from pathlib import Path
from PIL import ImageGrab
import comtypes.client

u32 = ctypes.windll.user32
u32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
comtypes.client.GetModule("UIAutomationCore.dll")
import comtypes.gen.UIAutomationClient as U
uia = comtypes.client.CreateObject(U.CUIAutomation, interface=U.IUIAutomation)

SORTIE, PDF, SITE = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3]
SORTIE.mkdir(parents=True, exist_ok=True)
MOI, LOCAL = Path(os.environ["USERPROFILE"]), Path(os.environ["LOCALAPPDATA"])
EDGE = next(p for v in ("ProgramFiles(x86)", "ProgramFiles") if (p := Path(os.environ[v]) / r"Microsoft\Edge\Application\msedge.exe").exists())
journal, rates, n = [], [], 0


def dire(*m):
    t = " ".join(str(x) for x in m); journal.append(t); print(t, flush=True)
    (SORTIE / "compte-rendu.txt").write_text("\n".join(journal), encoding="utf-8")
def verifier(ok, quoi):
    dire(("  ok  " if ok else "  RATÉ ") + quoi)
    if not ok: rates.append(quoi)
def photo(nom):
    global n; n += 1
    ImageGrab.grab().save(SORTIE / f"{n:02d}-{nom}.jpg", quality=85)
def touche(*codes):
    for c in codes: u32.keybd_event(c, 0, 0, 0)
    for c in reversed(codes): u32.keybd_event(c, 0, 2, 0)
    time.sleep(.15)
def clic(x, y, droit=False):
    u32.SetCursorPos(int(x), int(y)); time.sleep(.15)
    b = (8, 16) if droit else (2, 4)
    u32.mouse_event(b[0], 0, 0, 0, 0); u32.mouse_event(b[1], 0, 0, 0, 0); time.sleep(.25)
def attendre(f, s=15, pas=.2):
    fin = time.time() + s
    while time.time() < fin:
        try:
            if r := f(): return r
        except Exception: pass
        time.sleep(pas)
    return None


def fenetres(titre="", classe=""):
    r = []
    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def f(h, _):
        t, c = ctypes.create_unicode_buffer(300), ctypes.create_unicode_buffer(200)
        u32.GetWindowTextW(h, t, 300); u32.GetClassNameW(h, c, 200)
        if u32.IsWindowVisible(h) and re.search(titre, t.value) and re.search(classe, c.value): r.append((h, t.value, c.value))
        return True
    u32.EnumWindows(f, 0)
    return r


cache = uia.CreateCacheRequest()
for p in (U.UIA_NamePropertyId, U.UIA_ControlTypePropertyId, U.UIA_BoundingRectanglePropertyId): cache.AddProperty(p)
GENRES = {U.UIA_ButtonControlTypeId: "bouton", U.UIA_TextControlTypeId: "texte", U.UIA_ListItemControlTypeId: "ligne", U.UIA_CheckBoxControlTypeId: "case", U.UIA_MenuItemControlTypeId: "menu", U.UIA_HyperlinkControlTypeId: "lien", U.UIA_TabItemControlTypeId: "onglet"}
def elements(h):
    try: l = uia.ElementFromHandle(h).FindAllBuildCache(U.TreeScope_Subtree, uia.CreateTrueCondition(), cache)
    except Exception: return []
    r = []
    for i in range(l.Length):
        e = l.GetElement(i); b = e.CachedBoundingRectangle
        if e.CachedName and b.right > b.left: r.append((GENRES.get(e.CachedControlType, str(e.CachedControlType)), e.CachedName, (b.left, b.top, b.right, b.bottom)))
    return r
def question():
    """La question « Avec quoi ouvrir ce PDF ? » : Windows ne la donne pas dans la liste ordinaire des fenêtres."""
    p = U.tagPOINT(); p.x, p.y = 960, 540
    e = uia.ElementFromPoint(p); m = uia.ControlViewWalker
    while e:
        try:
            if re.search("Always|Toujours", " ".join(x[1] for x in sous(e))): return sous(e)
        except Exception: return None
        h = m.GetParentElement(e)
        if not h or uia.CompareElements(h, uia.GetRootElement()): return None
        e = h
def sous(e):
    l = e.FindAllBuildCache(U.TreeScope_Subtree, uia.CreateTrueCondition(), cache); r = []
    for i in range(l.Length):
        x = l.GetElement(i); b = x.CachedBoundingRectangle
        if x.CachedName and b.right > b.left: r.append((GENRES.get(x.CachedControlType, str(x.CachedControlType)), x.CachedName, (b.left, b.top, b.right, b.bottom)))
    return r
def trouver(motif, genre=None, s=10, titre="", classe=""):
    def f():
        for h, _, _ in fenetres(titre, classe):
            for g, nom, b in elements(h):
                if re.search(motif, nom) and (not genre or g in genre.split("|")): return g, nom, b
    return attendre(f, s, .4)
def cliquer(motif, genre=None, s=10, **o):
    e = trouver(motif, genre, s, **o)
    if not e: raise RuntimeError(f"introuvable : {motif}")
    clic((e[2][0] + e[2][2]) / 2, (e[2][1] + e[2][3]) / 2)
    return e
def inventaire(titre="", classe="Chrome_WidgetWin|Shell_|Application|OpenWith|Xaml|#32770", limite=70):
    for h, t, c in fenetres(titre, classe):
        dire(f"    [{c}] « {t} »")
        for g, nom, b in elements(h)[:limite]: dire(f"        {g:7} {nom[:90]!r} {b}")


class Ecran:
    """Grand écran : celui de la machine de GitHub est minuscule."""
    class DEVMODE(ctypes.Structure):
        _fields_ = [("nom", wintypes.WCHAR * 32), ("v", wintypes.WORD), ("d", wintypes.WORD), ("taille", wintypes.WORD), ("extra", wintypes.WORD), ("champs", wintypes.DWORD), ("x", ctypes.c_long), ("y", ctypes.c_long), ("o", wintypes.DWORD), ("fo", wintypes.DWORD),
                    ("c", ctypes.c_short), ("du", ctypes.c_short), ("yr", ctypes.c_short), ("tt", ctypes.c_short), ("co", ctypes.c_short), ("forme", wintypes.WCHAR * 32), ("lp", wintypes.WORD), ("bits", wintypes.DWORD), ("l", wintypes.DWORD), ("h", wintypes.DWORD), ("fl", wintypes.DWORD), ("fr", wintypes.DWORD), ("reste", wintypes.DWORD * 8)]
    def __init__(s, l, h):
        d = s.DEVMODE(); d.taille = ctypes.sizeof(d); u32.EnumDisplaySettingsW(None, -1, ctypes.byref(d)); d.l, d.h, d.champs = l, h, 0x180000
        r = u32.ChangeDisplaySettingsW(ctypes.byref(d), 0); dire(f"écran {l}×{h} :", "ok" if r == 0 else f"refusé ({r})", ImageGrab.grab().size)


def poser(nom, ou, zone=None):
    ou.mkdir(parents=True, exist_ok=True); c = ou / nom; shutil.copyfile(PDF / nom, c)
    if zone: open(f"{c}:Zone.Identifier", "w").write(f"[ZoneTransfer]\r\nZoneId=3\r\nReferrerUrl={zone}\r\nHostUrl={zone}\r\n")
    return c


SEULEMENT = re.search(r"\[seulement: (.+?)\]", os.environ.get("MESSAGE", ""))
def partie(nom):
    def d(f):
        if SEULEMENT and not re.search("Installation|" + SEULEMENT[1], nom): return f
        dire(f"\n{nom}"); t = time.time()
        try: f()
        except Exception as e:
            rates.append(nom); dire("  RATÉ", type(e).__name__, str(e)[:600]); photo("rate-" + re.sub(r"\W+", "-", nom.lower())); inventaire()
            dire("   ", traceback.format_exc().splitlines()[-4:][0])
        dire(f"  ({time.time() - t:.1f} s)")
        return f
    return d


# --- Préparer la machine ---------------------------------------------------------------------------

ENTREE, ECHAP, CTRL = 0x0D, 0x1B, 0x11
dire(subprocess.run(["powershell", "-c", "(Get-CimInstance Win32_OperatingSystem).Caption + ' ' + [Environment]::OSVersion.Version; 'Edge ' + (Get-Item '" + str(EDGE) + "').VersionInfo.ProductVersion"], capture_output=True, text=True).stdout.strip())
Ecran(1920, 1080)
u32.ShowWindow(ctypes.windll.kernel32.GetConsoleWindow(), 6)
for x in ("WWAHost.exe", "UserOOBEBroker.exe", "CloudExperienceHostBroker.exe"): subprocess.run(["taskkill", "/f", "/im", x], capture_output=True)
# Un Edge en français et déjà apprivoisé, comme celui d'une personne qui s'en sert depuis longtemps.
with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Policies\Microsoft\Edge") as k:
    for nom, v in dict(HideFirstRunExperience=1, BrowserSignin=0, DefaultBrowserSettingEnabled=0, DefaultBrowserSettingsCampaignEnabled=0, PromotionalTabsEnabled=0, SpotlightExperiencesAndRecommendationsEnabled=0, ShowRecommendationsEnabled=0).items(): winreg.SetValueEx(k, nom, 0, winreg.REG_DWORD, v)
    winreg.SetValueEx(k, "ApplicationLocaleValue", 0, winreg.REG_SZ, "fr")
# La machine de GitHub lance toute seule « wsl.exe », dont la fenêtre passe devant tout le reste : on lui donne un remplaçant muet.
with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\wsl.exe") as k: winreg.SetValueEx(k, "Debugger", 0, winreg.REG_SZ, r"C:\Windows\System32\systray.exe")
time.sleep(4); touche(ECHAP); touche(ECHAP)
subprocess.run(["powershell", "-c", "(New-Object -ComObject Shell.Application).MinimizeAll()"]); time.sleep(1)

bureau = poser("Dossier mixte.pdf", MOI / "Desktop")
whatsapp = poser("Contrat de prestation.pdf", LOCAL / r"Packages\5319275A.WhatsAppDesktop_cv1g1gvanyjgm\LocalState\shared\transfers\2026-52")
outlook = poser("Facture 2026-118.pdf", LOCAL / r"Microsoft\Olk\Attachments\ooa-1")
ancien = poser("Revue technique.pdf", LOCAL / r"Microsoft\Windows\INetCache\Content.Outlook\AB12CD34")
recu = poser("Présentation du projet.pdf", MOI / "Downloads", zone="https://mail.google.com/")
gros = poser("Gros rapport annuel.pdf", MOI / "Downloads")

serveur = None
if SITE.startswith("http"): ADRESSE = SITE
else:
    class Page(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json"}
        def log_message(s, *a): pass
        def do_POST(s):
            dire("    page >", s.rfile.read(int(s.headers["Content-Length"])).decode("utf-8", "replace")[:700]); s.send_response(204); s.end_headers()
    class Serveur(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
    racine = Path(os.environ["TEMP"]) / "enligne"; shutil.rmtree(racine, ignore_errors=True); shutil.copytree(SITE, racine / "mypdf", ignore=shutil.ignore_patterns(".git", ".github", "essais"))
    (racine / "mypdf" / "journal.js").write_text(r"""
const raconter = t => fetch('journal', { method: 'POST', body: String(t), keepalive: true }).catch(() => {});
for (const n of ['error', 'warn']) { const f = console[n]; console[n] = (...a) => { raconter(n + ' : ' + a.map(x => x?.stack ?? x).join(' ')); f.apply(console, a); }; }
addEventListener('error', e => raconter('erreur : ' + (e.error?.stack ?? e.message)));
addEventListener('unhandledrejection', e => raconter('promesse : ' + (e.reason?.stack ?? e.reason)));
raconter('page ouverte, launchQueue : ' + typeof window.launchQueue);
const q = window.launchQueue, d = q?.setConsumer.bind(q);
if (q) LaunchQueue.prototype.setConsumer = function (f) {
  raconter('attend les fichiers');
  d(async p => {
    raconter('reçoit : ' + p.targetURL + ' ' + JSON.stringify([...(p.files ?? [])].map(h => [h.kind, h.name])));
    for (const h of p.files ?? []) try { const g = await h.getFile(); raconter('   ' + g.name + ' ' + g.size + ' ' + (await h.queryPermission())); } catch (e) { raconter('   illisible : ' + e); }
    return f(p);
  });
};
""", encoding="utf-8")
    p = racine / "mypdf" / "index.html"; p.write_text(p.read_text(encoding="utf-8").replace("<script", '<script src="journal.js"></script>\n  <script', 1), encoding="utf-8")
    serveur = Serveur(("127.0.0.1", 8123), functools.partial(Page, directory=str(racine))); threading.Thread(target=serveur.serve_forever, daemon=True).start()
    ADRESSE = "http://localhost:8123/mypdf/"
dire("adresse :", ADRESSE)


def classes(cle, racine=winreg.HKEY_CURRENT_USER):
    r = {}
    try:
        with winreg.OpenKey(racine, cle) as k:
            i = 0
            while True:
                try: nom, v, _ = winreg.EnumValue(k, i); r[nom] = v; i += 1
                except OSError: break
    except OSError: pass
    return r
def ouvert(nom, s=25):
    """Le PDF affiché : la page porte son nom."""
    return attendre(lambda: any(g == "50030" and t == nom for h, _, _ in fenetres(r"^(?!.*Edge$)", "Chrome_WidgetWin_1") for g, t, _ in elements(h)), s)


# --- Comme une personne ----------------------------------------------------------------------------

def milieu(e): return (e[2][0] + e[2][2]) / 2, (e[2][1] + e[2][3]) / 2
def controle(etat):
    """Le « Contrôle intelligent des applications » de Windows 11, comme sur le PC qui a refusé le programme : 1 bloque, 0 dort."""
    subprocess.run(["reg", "add", r"HKLM\SYSTEM\CurrentControlSet\Control\CI\Policy", "/v", "VerifiedAndReputablePolicyState", "/t", "REG_DWORD", "/d", str(etat), "/f"], capture_output=True)
    r = subprocess.run(["CiTool.exe", "--refresh", "-json"], capture_output=True, text=True); time.sleep(3)
    m = subprocess.run(["powershell", "-NoProfile", "-c", "(Get-MpComputerStatus).SmartAppControlState; CiTool.exe -lp -json | ConvertFrom-Json | Select-Object -Expand Policies | Where-Object { $_.IsEnforced } | ForEach-Object { $_.FriendlyName }"], capture_output=True, text=True)
    dire(f"  contrôle réglé sur {etat} :", r.stdout.strip()[:120], "|", m.stdout.split("\n")[:12], m.stderr[:200])
def temoin():
    """Un petit programme inconnu et sans signature : il doit être refusé, sinon le contrôle ne contrôle rien."""
    d = Path(os.environ["TEMP"]) / f"temoin{time.time():.0f}"; d.mkdir(); (d / "t.cs").write_text("class T { static int Main() { return %d; } }" % (int(time.time()) % 100000))
    subprocess.run([r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe", "/nologo", f"/out:{d / 'temoin.exe'}", str(d / "t.cs")], capture_output=True)
    try: return f"accepté ({subprocess.run([str(d / 'temoin.exe')]).returncode})"
    except OSError as e: return f"refusé ({e.winerror}) {e.strerror}"


SEVERE = "[contrôle]" in os.environ.get("MESSAGE", "") and sys.getwindowsversion().product_type == 1
if SEVERE:
    dire("\nContrôle intelligent des applications"); dire("  témoin, avant :", temoin()); controle(1); t = temoin(); dire("  témoin, après :", t); verifier(t.startswith("refusé"), "Windows refuse un programme inconnu")


installe = 0
def menage():
    """La machine de GitHub ouvre toute seule une fenêtre de Linux, par-dessus tout le reste."""
    subprocess.run(["taskkill", "/f", "/im", "wsl.exe"], capture_output=True)
def voir_app(): return fenetres(r"^(?!.*Edge$)(?!Application install)", "Chrome_WidgetWin_1")


@partie("Installation depuis Edge")
def _():
    subprocess.Popen([str(EDGE), "--lang=fr", "--no-first-run", "--start-maximized", ADRESSE])
    verifier(bool(attendre(lambda: fenetres("My PDF", "Chrome_WidgetWin"), 40)), "la page s'ouvre dans Edge"); time.sleep(4)
    b = trouver("^Installer$", "bouton", 40); verifier(bool(b), "le bouton « Installer » est là"); photo("dans-edge")
    clic(*milieu(b)); time.sleep(2.5); photo("demande")
    clic(*milieu(next(e for h, _, _ in fenetres("^Installer", "Chrome_WidgetWin") for e in elements(h) if e[0] == "bouton" and e[1] == "Installer")))
    attendre(lambda: fenetres("Application install", "Chrome_WidgetWin"), 20); time.sleep(3); menage(); photo("installee")
    e = trouver("raccourci sur le bureau", "case", 3)
    if e: clic(*milieu(e)); photo("raccourci")
    e = trouver("^Autoriser$", "bouton", 4)
    global installe
    if e: clic(*milieu(e)); time.sleep(4)
    installe = time.time(); photo("apres"); dire("  fenêtres :", fenetres("", "Chrome_WidgetWin"))
    textes = [t for h, _, _ in voir_app() for _, t, _ in elements(h)]
    verifier("Installe My PDF" not in textes, "l'invitation à installer a disparu"); dire("  à l'écran :", textes[:14])
    prog = attendre(lambda: classes(r"Software\Classes\.pdf\OpenWithProgids"), 20) or {}
    for k in prog: dire("   ", k, classes(rf"Software\Classes\{k}\Application").get("ApplicationName"), classes(rf"Software\Classes\{k}\shell\open\command"))
    # Le « Contrôle intelligent des applications » laisse passer ce qui est signé par un éditeur connu.
    for k in prog:
        x = re.match('"(.+?)"', classes(rf"Software\Classes\{k}\shell\open\command").get("", ""))
        if not x: continue
        s = subprocess.run(["powershell", "-NoProfile", "-c", f"$env:PSModulePath = \"$env:windir\\System32\\WindowsPowerShell\\v1.0\\Modules\"; $s = Get-AuthenticodeSignature -LiteralPath '{x[1]}'; $s.Status; $s.SignerCertificate.Subject; $s.StatusMessage"], capture_output=True, text=True); dire("  lanceur :", Path(x[1]).name, s.stdout.split("\n"), s.stderr[:300])
        verifier("Valid" in s.stdout and "Microsoft Corporation" in s.stdout, "le lanceur est signé par Microsoft")
    dire("  paquets :", subprocess.run(["powershell", "-NoProfile", "-c", "Get-AppxPackage | Where-Object { $_.InstallLocation -match 'Edge|PWA' -or $_.Name -match 'localhost|github|mypdf' } | ForEach-Object { $_.Name + ' | ' + $_.Publisher + ' | ' + $_.SignatureKind + ' | ' + $_.InstallLocation }"], capture_output=True, text=True).stdout.strip().split("\n"))
    menu = Path(os.environ["APPDATA"]) / r"Microsoft\Windows\Start Menu\Programs"
    dire("  raccourcis :", [str(p.relative_to(menu)) for p in menu.rglob("*.lnk") if "PDF" in p.name], [p.name for p in (MOI / "Desktop").glob("*.lnk")])
    verifier(any(classes(rf"Software\Classes\{k}\Application").get("ApplicationName") == "My PDF" for k in prog), "Windows sait que My PDF ouvre les PDF")


@partie("Premier double-clic")
def _():
    menage(); time.sleep(1); os.startfile(str(bureau)); time.sleep(4); photo("windows-demande")
    l = attendre(question, 8); dire("  question de Windows :", [(g, t) for g, t, _ in l or []][:24])
    # À défaut de pouvoir la lire, on clique où elle se trouve toujours sur cet écran.
    mypdf, toujours = (milieu(next(e for e in l if re.search(m, e[1]))) for m in ("^My PDF", "^(Always|Toujours)$")) if l else ((828, 450), (858, 822))
    clic(*mypdf); time.sleep(1); photo("my-pdf-choisie"); t = time.time(); clic(*toujours); time.sleep(5); photo("premier-pdf")
    dire("  fenêtres :", fenetres("", "Chrome_WidgetWin")); inventaire(r"^(?!.*Edge$)", "Chrome_WidgetWin", 45)
    e = trouver("^Mémoriser mon choix", None, 5); dire("  Edge demande encore :", e)
    if e:
        clic(e[2][0] + 14, milieu(e)[1]); time.sleep(.6); photo("memoriser"); cliquer("^Ouvrir$", "bouton", 5); time.sleep(3); photo("apres-question")
    r = ouvert(bureau.stem, 12)
    if not r:
        # Sur certaines machines, Edge met un moment à finir l'installation et oublie le fichier d'ici là.
        while not r and time.time() - installe < 240: time.sleep(10); os.startfile(str(bureau)); r = ouvert(bureau.stem, 8)
        dire(f"  le fichier n'arrive que {time.time() - installe:.0f} s après l'installation")
    verifier(bool(r), "le PDF du Bureau s'ouvre dans My PDF"); photo("premier-ouvert")


@partie("Double-clics")
def _():
    for f in (whatsapp, outlook, ancien, recu, gros):
        menage(); t = time.time(); os.startfile(str(f)); r = ouvert(f.stem, 15)
        dire(f"  {f.stem} : {time.time() - t:.1f} s", r); time.sleep(1.5); photo(f.stem.split()[0].lower()); verifier(bool(r), f"{f.stem} s'ouvre d'un double-clic")
        if not r: dire("   ", fenetres("", "Chrome_WidgetWin"))
    dire("  onglets :", [t for h, _, _ in voir_app() for g, t, _ in elements(h) if re.search("Contrat|Facture|Revue|Présentation|Gros|Dossier", t)])


@partie("Tout fermer, puis double-cliquer")
def _():
    global serveur
    for h, _, _ in voir_app(): u32.PostMessageW(h, 0x10, 0, 0)
    time.sleep(2); subprocess.run(["taskkill", "/f", "/im", "msedge.exe"], capture_output=True); time.sleep(3); dire("  fermé :", fenetres("", "Chrome_WidgetWin"))
    t = time.time(); os.startfile(str(whatsapp)); r = ouvert(whatsapp.stem, 30); dire(f"  à froid : {time.time() - t:.1f} s", r); time.sleep(2); photo("a-froid"); verifier(bool(r), "à froid, le PDF s'ouvre")
    if serveur:
        for h, _, _ in voir_app(): u32.PostMessageW(h, 0x10, 0, 0)
        serveur.shutdown(); serveur.server_close(); serveur = None; time.sleep(3)
        t = time.time(); os.startfile(str(outlook)); r = ouvert(outlook.stem, 30); dire(f"  site éteint : {time.time() - t:.1f} s", r); time.sleep(2); photo("sans-internet"); verifier(bool(r), "sans Internet, le PDF s'ouvre")


@partie("Imprimer")
def _():
    cliquer("^Imprimer$", "bouton", 8); time.sleep(7); photo("impression")
    e = trouver("(?i)imprimante|copies|mise en page|disposition|pages", None, 5); dire("  fenêtre d'impression :", e); verifier(bool(e), "l'aperçu avant impression s'ouvre"); touche(ECHAP); time.sleep(1.5)


@partie("Signer")
def _():
    cliquer("^Signer$", "bouton", 8); time.sleep(1.5); e = trouver("(?i)dessine|signature", None, 5); photo("signer"); dire("  ", e)
    x, y = 860, 500; u32.SetCursorPos(x, y); time.sleep(.2); u32.mouse_event(2, 0, 0, 0, 0)
    for i in range(40): u32.SetCursorPos(x + i * 6, y + (i % 9) * 7 - 20); time.sleep(.012)
    u32.mouse_event(4, 0, 0, 0, 0); time.sleep(.5); photo("dessin"); cliquer("^Utiliser$", "bouton", 5); time.sleep(1); cliquer("^Signer ici$", "bouton", 5)
    f = attendre(lambda: next(iter((MOI / "Downloads").glob("*(sign*.pdf")), None), 15); time.sleep(2); photo("signe"); dire("  copie :", f, f and f.stat().st_size, f and f.read_bytes()[:5]); verifier(bool(f), "la copie signée arrive dans les Téléchargements"); touche(ECHAP)


@partie("Partager")
def _():
    cliquer("^Partager$", "bouton", 8); time.sleep(1); cliquer("^Envoyer à", None, 6); time.sleep(6); photo("partage"); touche(ECHAP)


if SEVERE: dire("\n  témoin, à la fin :", temoin()); controle(0)
dire("\n" + ("À REVOIR : " + " ; ".join(rates) if rates else "TOUT EST BON"))
