"""Microsoft Defender, bien réveillé et mis à l'épreuve d'un témoin, trouve-t-il à redire à « My PDF.zip », à son contenu, ou à son installation ? Mêmes arguments que edge.py."""
import os, shutil, subprocess, sys, time, zipfile
from pathlib import Path

ICI, SORTIE = Path(__file__).resolve().parent, Path(sys.argv[1]).resolve(); SORTIE.mkdir(parents=True, exist_ok=True)
journal = []
def dire(*m): t = " ".join(map(str, m)); journal.append(t); print(t, flush=True); (SORTIE / "compte-rendu.txt").write_text("\n".join(journal), encoding="utf-8")
def ps(t, s=400): r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $env:PSModulePath = \"$env:windir\\System32\\WindowsPowerShell\\v1.0\\Modules\"; " + t], capture_output=True, timeout=s); return (r.stdout + r.stderr).decode("utf-8", "replace").strip()

T = Path(os.environ["TEMP"]) / "paquet"; shutil.rmtree(T, ignore_errors=True); T.mkdir()
Z = T / "My PDF.zip"; shutil.copyfile(ICI / "My-PDF.zip", Z)
with zipfile.ZipFile(Z) as z: z.extractall(T / "contenu")
a_nous = [Z, T / "contenu/__main__.py", *(f for f in (T / "contenu/My PDF").iterdir() if f.is_file())]
shutil.copyfile(ICI / "antivirus.ps1", T / "antivirus.ps1"); s = (T / "antivirus.ps1").read_text("utf-8"); (T / "antivirus.ps1").write_text(s, "utf-8-sig")
dire(ps(f"& '{T / 'antivirus.ps1'}' -Fichiers " + ",".join("'" + str(f).replace("'", "''") + "'" for f in a_nous) + "; \"code $LASTEXITCODE\""))
t = time.time(); r = subprocess.run([sys.executable, str(Z)], capture_output=True, timeout=150, env={**os.environ, "PYTHONIOENCODING": "utf-8"}); dire(f"\ninstallation : {time.time() - t:.0f} s, code {r.returncode}", (r.stdout + r.stderr).decode("utf-8", "replace").strip())
C = Path(os.environ["LOCALAPPDATA"]) / "Programs/My PDF"; subprocess.Popen([str(Path(sys.base_exec_prefix) / "pythonw.exe"), "-I", str(C / "My PDF.pyw"), str(next(Path(sys.argv[2]).resolve().glob("*.pdf")))]); time.sleep(25)
dire("en marche :", ps("(Get-CimInstance Win32_Process -Filter \"Name='pythonw.exe'\").CommandLine"))
dire("toujours là :", sorted(f.name for f in C.iterdir())); dire("alertes, témoin compris :", ps("Get-MpThreatDetection | ForEach-Object { $i = $_.ThreatID; (Get-MpThreat | Where-Object ThreatID -eq $i).ThreatName + ' : ' + ($_.Resources -join ' ') }"))
