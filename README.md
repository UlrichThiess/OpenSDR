# OpenSDR

[opensdr.io](https://opensdr.io) · [Anwendung und Funktionen](OpenSDR/README.md) · [Installation](OpenSDR/INSTALLATION.md) · [Änderungen](OpenSDR/CHANGELOG.md)

OpenSDR empfängt mit einem eigenen RTL-SDR-Stick im Browser: Spektrum, Wasserfall, Audio, WFM/NFM/AM/USB/LSB/CW, RDS mit RT+, unverschlüsseltes TMC und DAB/DAB+. Webseite und Anwendung unterstützen Deutsch, Englisch, Französisch und Italienisch entsprechend der Browsersprache. Empfang und Dekodierung erfolgen lokal; es werden keine Hör- oder Dekodierdaten an einen Server gesendet. Release 2.2.7 enthält direkte, experimentelle SDRplay-RSPduo-Unterstützung über WebUSB enthalten: [Einrichtung und Test](OpenSDR/RSP.md). Weitere Betriebsarten und Empfänger sind geplant.

## Verzeichnisstruktur

| Pfad ab Repository-Hauptverzeichnis | Inhalt |
| --- | --- |
| `index.html` | Projektwebseite mit Browserprüfung und Startbutton |
| `OpenSDR/index.html` | Startfertige Anwendung |
| `OpenSDR/assets/`, `OpenSDR/vendor/` | Programmdateien und Bibliotheken |
| `OpenSDR/src/`, `OpenSDR/scripts/`, `OpenSDR/test/` | Quellen, Build und Tests |
| `Start.command` | Lokaler Start der Webseite samt Anwendung auf dem Mac |
| `Update.command` | Lokalen Server beenden, Git aktualisieren und neu starten |
| `web.config` | IIS: Startseite, keine Verzeichnisauflistung, Schutz der Git-Verzeichnisse |
| `.git/` | Lokale Git-Verwaltung im Hauptverzeichnis; nicht in `OpenSDR/` verschieben |

Der Startbutton verwendet **`./OpenSDR/index.html`**. Dadurch funktioniert die Installation auch unter einem zusätzlichen URL-Unterverzeichnis. Für die Benutzung sind weder npm noch ein Build erforderlich.

## Mac

Neuinstallation in ein noch nicht vorhandenes Verzeichnis:

```sh
git clone https://github.com/UlrichThiess/OpenSDR.git "$HOME/OpenSDR"
cd "$HOME/OpenSDR"
zsh Start.command
```

Python 3.9 oder neuer und Google Chrome werden benötigt. Die Webseite öffnet sich unter `http://127.0.0.1:4173/`, die Anwendung unter `http://127.0.0.1:4173/OpenSDR/index.html`. Das Terminal während der Nutzung offen lassen. Direktes Öffnen bleibt möglich: `open -a "Google Chrome" "$HOME/OpenSDR/OpenSDR/index.html"`.

Aktualisieren, anschließend im Browser neu laden:

```sh
git -C "$HOME/OpenSDR" pull --ff-only
```

Server beenden, aktualisieren und neu starten mit einem Befehl:

```sh
zsh "$HOME/OpenSDR/Update.command"
```

Das Skript beendet den OpenSDR-Server auf Port 4173 und startet nach erfolgreichem Git-Update `Start.command`. Bei einem fehlgeschlagenen Update bricht es ab. Nach dem Start die Anwendung mit **⌘⇧R** neu laden.

**Bereits manuell verschobene Dateien oder eine eigene Webseite im alten Checkout?** Zuerst die [einmalige Umstellung](MIGRATION.md) durchführen. Ein normaler Pull darf lokale Änderungen nicht überschreiben.

## IIS: C:\inetpub\opensdr.io

Git für Windows installieren. Bei der Neuinstallation muss das Zielverzeichnis leer oder noch nicht vorhanden sein:

```powershell
git clone https://github.com/UlrichThiess/OpenSDR.git C:\inetpub\opensdr.io
```

Im IIS den **physischen Pfad** der Website auf `C:\inetpub\opensdr.io` setzen; HTTPS-Bindung und Zertifikat für `opensdr.io` einrichten. Die IIS-Funktionen **Statischer Inhalt**, **Standarddokument** und **Anforderungsfilterung** müssen verfügbar sein. Der Anwendungspool benötigt Leserechte. Die mitgelieferte `web.config` setzt `index.html` als Startdokument und sperrt `.git`, `.github` und `node_modules` für HTTP-Aufrufe.

| URL | Datei |
| --- | --- |
| `https://opensdr.io/` | `C:\inetpub\opensdr.io\index.html` |
| `https://opensdr.io/OpenSDR/index.html` | `C:\inetpub\opensdr.io\OpenSDR\index.html` |

Aktualisieren, anschließend die Anwendung im Browser neu laden:

```powershell
git -C C:\inetpub\opensdr.io pull --ff-only
```

Eine bestehende Installation vor der ersten Umstellung [sichern und neu klonen](MIGRATION.md). Individuelle IIS-Einstellungen prüfen, bevor eine vorhandene `web.config` ersetzt wird. Ein Programm-Build oder IIS-Neustart ist bei normalen Dateiaktualisierungen nicht nötig. Für den Empfang steckt der USB-Stick am Rechner des Browser-Benutzers.

## Entwicklung und Versionen

Vom Repository-Hauptverzeichnis aus, mit Node.js 22 oder neuer:

```sh
cd OpenSDR
npm ci
npm test
npm run build
node --test ../.github/tests/deployment.test.mjs
```

Der Build aktualisiert ausschließlich die Anwendung in `OpenSDR/` und erzeugt dort zusätzlich `dist/`. Die Projektwebseite im Hauptverzeichnis bleibt erhalten. GitHub prüft Tests, Build und die bereitgestellten Dateien bei jedem Push.

Das aktuelle feste Release ist [2.2.7](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.2.7). Es enthält die hier beschriebene gemeinsame Installation von Webseite und Anwendung. Das Quellcode-ZIP ist bereits startfertig; ältere Releases bis einschließlich 2.1.1 behalten ihre frühere Verzeichnisstruktur. Ein Pull kann unveröffentlichte Korrekturen enthalten; die Versionsnummer bleibt bis zum nächsten ausdrücklich beauftragten Release unverändert. [Release-Verfahren](OpenSDR/RELEASING.md).

[Lizenzen](LICENSE) · [Drittanbieter und Quellen](OpenSDR/THIRD_PARTY_NOTICES.md)

Release **2.2.7** ergänzt **3D-Signal- und Audiospektrum**, schnellere Signalverarbeitung, experimentelle **SDRplay-RSPduo-Unterstützung**, kontextbezogene Hilfe und ein Laufband für Radiotext und Verkehr. [Messwerte](OpenSDR/PERFORMANCE.md) · [Alle Änderungen](OpenSDR/CHANGELOG.md).

**Mach aktiv mit:** OpenSDR soll das beste und umfangreichste Online-SDR-Programm werden. Code, Tests, Daten, Übersetzungen, Ideen und Wünsche sind willkommen: [info@opensdr.io](mailto:info@opensdr.io). Geplant sind weitere Decoder für CW, RTTY, SSTV und andere Betriebsarten sowie DMR für digitalen Sprechfunk, detailliertere Bandpläne für KW, Flugfunk, BOS und Marine/Binnenschifffahrt und Belegungs- und Sendereinblendungen im Spektrum. Diese Erweiterungen sind noch nicht Bestandteil von 2.2.6.

## KiwiSDR-Fernempfänger

Ab Zwischenstand 2.2.7.2: **Einstellungen → Quelle → KiwiSDR …**. Geprüfte Verbindungen mit **+** speichern und starten, die ausgewählte Verbindung mit **−** entfernen. Der lokale Startserver enthält das benötigte Relay. Auf HTTPS/IIS muss `/api/kiwi/` an diesen Dienst weitergeleitet werden. [Einrichtung und Funktionsumfang](docs/kiwisdr.md).
