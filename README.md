# OpenSDR

[opensdr.io](https://opensdr.io) · [Anwendung und Funktionen](OpenSDR/README.md) · [Installation](OpenSDR/INSTALLATION.md) · [Änderungen](OpenSDR/CHANGELOG.md)

OpenSDR ist ein Radio für den Browser. Neben RTL-SDR und dem experimentell unterstützten [SDRplay RSPduo](OpenSDR/RSP.md) stehen [öffentliche KiwiSDR-Empfänger](docs/kiwisdr.md) zur Verfügung. Beim USB-Empfang bleiben Hör- und Dekodierdaten auf dem Rechner. Bei KiwiSDR verbindet sich der Browser direkt mit dem Empfänger. Frequenz, Betriebsart, Audio und Wasserfall laufen ausschließlich über diese Verbindung. Die Oberfläche unterstützt Deutsch, Englisch, Französisch und Italienisch.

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

Python 3.9 oder neuer und Google Chrome werden benötigt. Die Webseite öffnet sich unter `http://127.0.0.1:4173/`, die Anwendung unter `http://127.0.0.1:4173/OpenSDR/index.html`. Das Terminal während der Nutzung offen lassen. OpenSDR-Kiwi.html aus der KiwiSDR-Auswahl läuft lokal im Browser ohne Server. Auch das entpackte OpenSDR/index.html kann für KiwiSDR direkt geöffnet werden.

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

Eine bestehende Installation vor der ersten Umstellung [sichern und neu klonen](MIGRATION.md). Individuelle IIS-Einstellungen prüfen, bevor eine vorhandene `web.config` ersetzt wird. Ein Programm-Build oder IIS-Neustart ist bei normalen Dateiaktualisierungen nicht nötig. Für lokalen USB-Empfang wird der Empfänger am Rechner mit dem Browser angeschlossen. Statisches Hosting genügt auch für [KiwiSDR](docs/kiwisdr.md).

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

Das aktuelle feste Release ist [2.2.8](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.2.8). Es enthält die hier beschriebene gemeinsame Installation von Webseite und Anwendung. Das Quellcode-ZIP ist bereits startfertig; ältere Releases bis einschließlich 2.1.1 behalten ihre frühere Verzeichnisstruktur. Ein Pull kann neuere, vierstellig nummerierte Zwischenstände enthalten. [Release-Verfahren](OpenSDR/RELEASING.md).

[Lizenzen](LICENSE) · [Drittanbieter und Quellen](OpenSDR/THIRD_PARTY_NOTICES.md)

Release **2.2.8** ergänzt den **KiwiSDR-Fernempfang** und den Audiofilter **SSB Weit (200–3000 Hz)**. [Alle Änderungen](OpenSDR/CHANGELOG.md).

**Mach aktiv mit:** OpenSDR soll das beste und umfangreichste Online-SDR-Programm werden. Code, Tests, Daten, Übersetzungen, Ideen und Wünsche sind willkommen: [info@opensdr.io](mailto:info@opensdr.io). Geplant sind weitere Decoder für CW, RTTY, SSTV und andere Betriebsarten sowie DMR für digitalen Sprechfunk, detailliertere Bandpläne für KW, Flugfunk, BOS und Marine/Binnenschifffahrt und Belegungs- und Sendereinblendungen im Spektrum. Diese Erweiterungen sind noch nicht Bestandteil von 2.2.8.

## KiwiSDR-Fernempfänger

Unter **Einstellungen → Quelle → KiwiSDR …** einen Standort wählen. Die Liste zeigt Frequenzbereich, freie Plätze und die farbig markierte Laufzeit der Statusabfrage. Mit **+** einen Empfänger benennen und speichern. Danach startet der Empfang. Ein Klick auf eine gespeicherte Quelle verbindet erneut. AM, USB, LSB, CW und NFM stehen mit Audiofiltern sowie 2D-/3D-Spektrum und Wasserfall zur Verfügung. Ab **2.2.8.1** laufen Status und Empfang im Browser. Ab **2.2.8.2** fragt die Webseite auch HTTP-Empfänger direkt ab, sofern der Browser dies erlaubt. Alternativ in der Auswahl **OpenSDR-Kiwi.html** herunterladen und lokal in Chrome öffnen. Die farbige Schaltfläche in der Kopfzeile erklärt mögliche und bestätigte Zugriffssperren. Die feste Version 2.2.8 verwendet noch den früheren Vermittlungsdienst. [Einrichtung und Funktionsumfang](docs/kiwisdr.md).

![KiwiSDR-Auswahl mit freien Plätzen und Laufzeiten](screenshots/kiwisdr.jpg)
