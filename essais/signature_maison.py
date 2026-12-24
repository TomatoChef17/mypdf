"""Une signature fabriquée soi-même suffit-elle au « Contrôle intelligent des applications » ? Et que dit l'antivirus d'un .exe de PyInstaller ? Mêmes arguments que edge.py."""
from pathlib import Path
exec(compile(Path(__file__).with_name("python_sac.py").read_text(encoding="utf-8").split('@partie("Fabriquer")')[0], "python_sac.py", "exec"))
def ps(texte, s=240): r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-c", "$env:PSModulePath = \"$env:windir\\System32\\WindowsPowerShell\\v1.0\\Modules\"; " + texte], capture_output=True, text=True, timeout=s); return (r.stdout + r.stderr).strip()
def fabriquer(mode, nom): lancer(f"PyInstaller {mode} {nom}", sys.executable, "-m", "PyInstaller", "--noconfirm", "--log-level", "ERROR", mode, "--name", nom, "--distpath", str(T / "dist"), "--workpath", str(T / f"w-{nom}"), "--specpath", str(T), str(T / "bonjour.py"), s=240)


@partie("Fabriquer et signer soi-même")
def _():
    (T / "bonjour.py").write_text("import sys, pathlib, ctypes\npathlib.Path(sys.argv[1]).write_text('bonjour')\nprint('bonjour depuis PyInstaller')\n", encoding="utf-8")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pyinstaller"], capture_output=True)
    fabriquer("--onefile", "nu"); fabriquer("--onefile", "signe"); fabriquer("--onedir", "signedossier")
    global exes; exes = sorted(T.glob("dist/**/*.exe"))
    dire("  ", ps(rf"""
        $c = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=My PDF, O=Atelier' -CertStoreLocation Cert:\LocalMachine\My -KeyAlgorithm RSA -KeyLength 3072 -NotAfter (Get-Date).AddYears(5)
        Export-Certificate -Cert $c -FilePath '{T}\c.cer' | Out-Null
        Import-Certificate -FilePath '{T}\c.cer' -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
        Import-Certificate -FilePath '{T}\c.cer' -CertStoreLocation Cert:\LocalMachine\TrustedPublisher | Out-Null
        foreach ($f in '{T}\dist\signe.exe', '{T}\dist\signedossier\signedossier.exe') {{ (Set-AuthenticodeSignature -FilePath $f -Certificate $c -HashAlgorithm SHA256 -TimestampServer http://timestamp.digicert.com).Status }}"""))
    for e in exes: dire("  ", e.name, "→", signature(e)); lancer(f"{e.name}, contrôle éteint", str(e), str(T / "a.txt"))


@partie("Contrôle allumé")
def _():
    controle(1); dire("  témoin :", temoin())
    for e in exes: lancer(f"{e.name}, contrôle allumé", str(e), str(T / "b.txt"))
    try: os.startfile(str(T / "dist" / "nu.exe"))
    except OSError as e: dire("  double-clic :", e)
    time.sleep(5); photo("message-de-windows"); controle(0)


@partie("Antivirus")
def _():
    dire("  ", ps(r"""
        foreach ($x in (Get-MpPreference).ExclusionPath) { Remove-MpPreference -ExclusionPath $x }
        for ($i = 0; $i -lt 20; $i++) {
          try { Set-MpPreference -MAPSReporting Advanced -SubmitSamplesConsent NeverSend -DisableRealtimeMonitoring $false -DisableIOAVProtection $false -DisableBehaviorMonitoring $false -ErrorAction Stop } catch { }
          Start-Sleep 5; $e = Get-MpComputerStatus; if ($e.RealTimeProtectionEnabled -and $e.BehaviorMonitorEnabled) { break }
        }
        "Defender $($e.RealTimeProtectionEnabled) $($e.BehaviorMonitorEnabled) $($e.AntivirusSignatureLastUpdated)"
        try { Invoke-WebRequest https://secure.eicar.org/eicar.com.txt -OutFile "$env:TEMP\temoin.txt" -UseBasicParsing; Start-Sleep 4; $null = Get-Content "$env:TEMP\temoin.txt" -ErrorAction Stop; 'temoin PASSE' } catch { 'temoin arrete' }"""))
    fabriquer("--onefile", "neuf"); n = T / "dist" / "neuf.exe"; dire("  fabriqué sous antivirus :", n.exists())
    if n.exists(): lancer("neuf.exe, antivirus allumé", str(n), str(T / "c.txt"))
    time.sleep(8); dire("  alertes :", ps("Get-MpThreatDetection | ForEach-Object { $i = $_.ThreatID; (Get-MpThreat | Where-Object ThreatID -eq $i).ThreatName + ' : ' + ($_.Resources -join ' ') }"))
dire("\nfini")
