# OpenSDR

[opensdr.io](https://opensdr.io) · [Anwendung und Funktionen](OpenSDR/README.md) · [Installation](OpenSDR/INSTALLATION.md) · [Änderungen](OpenSDR/CHANGELOG.md)

OpenSDR ist ein freier Radioempfänger im Browser. Über öffentliche KiwiSDR lässt sich Kurzwelle weltweit ohne eigene Antenne hören. Für den Empfang vor Ort unterstützt OpenSDR RTL-SDR und experimentell den [SDRplay RSPduo](OpenSDR/RSP.md) per USB. Die Oberfläche ist auf Deutsch, Englisch, Französisch, Italienisch, Spanisch, Niederländisch, Polnisch und Portugiesisch verfügbar.

## [OpenSDR 2.3.0](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.3.0) · DVB-T und DVB-T2 im Browser

Mit dem **SDRplay RSPduo**, einer UHF-Antenne und einem WebUSB-Browser wie Chrome oder Edge lassen sich freie Fernsehprogramme empfangen. **DVB** (Taste **V**) wählen, den Empfang starten und mit **Suchen** die Kanäle 21 bis 48 prüfen. Der Empfang ist experimentell. Für DVB-T2 HD in Deutschland wird in der Regel HEVC-Unterstützung benötigt.

Ohne Empfänger lässt sich das Testbild mit Ton über **Testsignal → DVB → Kanal 21 (474 MHz)** starten. [Anleitung und Voraussetzungen](OpenSDR/README.md#dvb-t-und-dvb-t2-experimentell)

Neu ist auch die Abstimmung mit dem **ICOM RC-28** in fünf Geschwindigkeitsstufen.

## Interaktive Radioskala

**Einstellungen → Radioskala** blendet Bänder, Betriebsarten und mögliche Sender im Signal-Wasserfall ein. Ein Klick auf einen Namen oder Rahmen stellt Frequenz und Betriebsart ein. Die Markierungen folgen der Abstimmung und dem Zoom. Empfangene RDS- und DAB-Namen haben Vorrang.

Mit **Locator** und **Umkreis (km)** lassen sich UKW-Sender und Flugplätze in der Skala und der Senderliste auf bekannte Standorte in der Nähe begrenzen. Bei automatischer Länderwahl berücksichtigt das Feld JN37SV beispielsweise Deutschland und Frankreich. Ohne Locator dient die Browsersprache als Vorgabe.

[Radioskala ausprobieren](https://opensdr.io/#radioskala) · [Datenquellen und Grenzen](OpenSDR/BANDPLAN.md)

## KiwiSDR direkt im Browser

Der Browser prüft die Verfügbarkeit und empfängt Ton und Spektrum direkt vom ausgewählten KiwiSDR. Die Website benötigt nur statische Dateien. Der Vermittlungsdienst aus Version 2.2.8 entfällt.

1. [KiwiSDR-Auswahl öffnen](https://opensdr.io/OpenSDR/index.html#kiwisdr) oder in der Anwendung **Einstellungen → Quelle → KiwiSDR…** wählen.
2. Land und bei Bedarf Ort wählen. **Verfügbar** zeigt Empfänger mit freiem Platz und Freigabe für externe Programme. Die Farbe der Laufzeit zeigt, wie schnell der Empfänger auf die Statusabfrage antwortet.
3. Mit **+** einen Empfänger benennen und speichern. Der Empfang startet. Ein Klick auf den gespeicherten Namen unter **Einstellungen** verbindet erneut.

![KiwiSDR-Auswahl mit freien Plätzen und farbigen Laufzeiten](screenshots/kiwisdr.jpg)

KiwiSDR unterstützt AM, USB, LSB, CW und NFM sowie die lokalen Audiofilter. Ein freier Audiokanal garantiert kein Spektrum. Bei ausbleibenden Daten fordert OpenSDR den Wasserfall erneut an.

**Bei Zugriffsproblemen** öffnet der gelbe oder rote Button in der Auswahl die Anleitung. HTTPS-Empfänger mit sicheren WebSockets benötigen keine Ausnahme für unsichere Inhalte. Alternativ lässt sich **OpenSDR-Kiwi.html** aus der Auswahl herunterladen und lokal in Chrome öffnen. HTTP bleibt unverschlüsselt.

[KiwiSDR-Anleitung und Datenschutz](docs/kiwisdr.md) · [Startfertiges ZIP](https://github.com/UlrichThiess/OpenSDR/archive/refs/tags/v2.3.0.zip) · [Versionshinweise](OpenSDR/CHANGELOG.md)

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

Das Release 2.3.0 enthält die Webseite und die startfertige Anwendung. Ältere Releases bis einschließlich 2.1.1 behalten ihre frühere Verzeichnisstruktur. Der Standardbranch `main` liefert die freigegebene Version. Wer Zwischenstände testen möchte, kann `develop` separat installieren und im jeweiligen Ordner mit `git pull --ff-only` oder unter macOS mit `Update.command` aktualisieren.

```sh
git clone --branch develop https://github.com/UlrichThiess/OpenSDR.git OpenSDR-Entwicklung
```

Mehr zum [Release-Verfahren](OpenSDR/RELEASING.md).

[Lizenzen](LICENSE) · [Drittanbieter und Quellen](OpenSDR/THIRD_PARTY_NOTICES.md)

**Mach aktiv mit:** OpenSDR soll das beste und umfangreichste Online-SDR-Programm werden. Code, Tests, Daten, Übersetzungen, Ideen und Wünsche sind willkommen: [info@opensdr.io](mailto:info@opensdr.io). Geplant sind weitere Decoder für CW, RTTY, SSTV und andere Betriebsarten sowie DMR für digitalen Sprechfunk.
