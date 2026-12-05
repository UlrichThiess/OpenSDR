# WebSDR

Deutschsprachiger RTL-SDR-Empfänger im Browser: Spektrum, Wasserfall, WFM/NFM/AM/USB/LSB/CW, öffentliche Senderlisten mit UTC-Zeitfilter und experimentelles RDS. Die Oberfläche ist eine eigene Implementierung; sie enthält keine Dateien von Richy Schley oder ICOM.

## Starten

```sh
git clone https://github.com/UlrichThiess/websdr.git
cd websdr
open -a "Google Chrome" index.html
```

**Die startfertige `index.html` liegt direkt im Hauptverzeichnis.** `assets/` und `vendor/` zusammen mit ihr kopieren. Die Bibliotheken, Senderlisten und Schriftarten brauchen keine externen Downloads. Kein npm für die Benutzung nötig. [Kurze Installationsanleitung](INSTALLATION.md).

Ohne Stick **Testsignal (ohne Stick)** wählen und **Empfang starten** drücken: auf 99,5 MHz wird ein künstliches FM-Signal mit 440-Hz-Ton und RDS **TESTFM / PI 1234** erzeugt. Die echten Demodulatoren und der RDS-Decoder verarbeiten diese Testdaten.

Für USB einen kompatiblen RTL2832U-Stick verwenden. Falls der Browser USB beim Datei-Aufruf sperrt: `zsh Start.command` (Python 3.9+) öffnet dieselbe fertige Seite lokal. SDRplay RSPduo wird nicht unterstützt. Ein Test mit echter Hardware steht noch aus.

## Oberfläche

| Grundspalten | Standardbelegung |
| --- | --- |
| 1 | Ein Einstellungsfenster mit aufklappbaren Frequenzeinstellungen, Betriebsart und Empfängereinstellungen |
| 2–4 | Spektrum, Wasserfall und RDS untereinander, jeweils ein eigenes Live-Fenster |
| 5 | Senderliste mit Suche und aufklappbaren Band-/UTC-Filtern |

- Fenster am Griff **⠿** ziehen: ein türkisfarbener Rahmen reserviert den Zielplatz. Die übrigen Fenster rücken bereits während des Ziehens um. **Escape** oder Loslassen außerhalb der Bereiche bricht ab.
- Fenster lassen sich links, mittig, rechts sowie ganz oben oder unten über die volle Breite anordnen. Bereichsauswahl und Pfeiltasten sind die Tastaturalternative.
- Leere Außenspalten klappen automatisch ein und geben ihren Platz an die Mitte ab. Beim Ziehen an den linken oder rechten Außenrand öffnet sich die jeweilige Spalte mit ihrer gespeicherten Breite wieder, bereits während der Vorschau.
- Ganz oben/unten am Rand entsteht eine Ablage über die volle Breite. Innerhalb der Mitte, unter dem letzten Fenster, bleibt die Ablage auf Mittelbreite. Leere Andockbereiche werden nicht dauerhaft eingeblendet.
- Standard sind fünf gleich breite Grundspalten; die mittleren Fenster belegen jeweils drei davon. Die linke und rechte Trennlinie verändern die beiden Seitenbreiten unabhängig voneinander.
- Fensterpositionen, beide Spaltenbreiten, Diagrammhöhen und aufgeklappte Gruppen bleiben automatisch lokal gespeichert. **Layout zurücksetzen** stellt die Standardanordnung her; Empfangsparameter bleiben erhalten.
- Frequenz, markierte Ziffer/Schrittweite, Betriebsart, Bandbreite, Quelle, Empfangsregler, Lautstärke, Zoom, Glättung, Wasserfallkontrast und Senderfilter werden beim erneuten Öffnen wiederhergestellt. Den Empfang anschließend per Klick starten.
- Unter 1001 Pixel Fensterbreite werden die Bereiche lesbar untereinander angeordnet.
- Eigene Wasserfallpalette im Stil der ICOM-Bandanzeige: dunkles Blau, Blau, Cyan, Grün, Gelb bis Rot. Keine übernommenen ICOM-Grafiken.
- Zeitbasierte Spektrumglättung mit drei Geschwindigkeiten; Pegelskala mit langsamer Nachführung.
- Jede Frequenzziffer: obere Hälfte erhöht, untere Hälfte verringert die Stelle mit Übertrag. Die markierte Ziffer bestimmt die Schrittweite, auch nach einem Wechsel der Betriebsart.
- Diagrammklick wählt eine Frequenz; Ziehen mit linker Maustaste verschiebt das Band mit Handzeiger. Beides rastet in der gewählten Schrittweite ein. Mausrad: Zoom 1× bis 32×.
- Direkte MHz-Eingabe aufklappbar; Pfeiltasten ↑ / ↓ an der Ziffer stimmen ab, ← / → wählen die Stelle. Diagramme lassen sich auch mit ← / → abstimmen.
- EiBi B26 mit UTC-Datum/Uhrzeit und Wochentagen; UKW-Beobachtungen aus OnAir-channels. UKW-Daten sind regional lückenhaft und haben keinen Zeitplan.
- Experimenteller RDS-Decoder mit CRC-Prüfung, Sendername, PI und Radiotext.

Die Speicherung gilt für dasselbe Browserprofil und dieselbe Adresse. Für einen zuverlässigen lokalen Betrieb mit gespeicherten Einstellungen `zsh Start.command` verwenden und stets `http://127.0.0.1:4173/` öffnen. Beim direkten Datei-Aufruf ist das Speicherverhalten browserabhängig. Details: [Lokale Einstellungen](INSTALLATION.md#lokale-einstellungen).

## Aufbau und Entwicklung

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Fertige Startseite |
| `assets/` | Eigene Anwendung, CSS und lokale Senderdaten |
| `vendor/runtime.js` | Separates Browser-Bundle von Web RTL-SDR und Signals |
| `vendor/webrtlsdr-3.0.7/` | Vollständiges installiertes npm-Paket, unverändert mit Lizenz, README, JavaScript und Typdefinitionen |
| `vendor/signals-0.10.3/` | Vollständiges installiertes npm-Paket, unverändert mit Lizenz, README und allen Distributionsdateien |
| `vendor/types-w3c-web-usb-1.0.14/` | Mitgelieferte WebUSB-Typdefinitionen samt Lizenz |
| `src/` | Eigene Quellen und HTML-Vorlage |

```sh
npm ci
npm test
npm run build
```

Der Build erneuert die fertigen Dateien im Hauptverzeichnis und erzeugt `dist/` zum Kopieren auf einen HTTPS-Webserver. Alle Pfade sind relativ. Der USB-Stick ist am Rechner des Besuchers angeschlossen. Senderdaten aktualisieren: `npm run update:eibi` bzw. `npm run update:fm`, danach neu bauen und die Änderungen committen.

## Prüfung und Lizenzen

Automatische Tests prüfen Zeitfilter, CSV, Frequenzsuche, Ziffernüberträge, Frequenzraster, serielle USB-Abstimmung, RDS, Spektrumglättung sowie das Speichern, Validieren und Wiederherstellen der Einstellungen. Browserprüfungen decken responsive Breiten, Andocken, beide Trennlinien, Größenänderung, das Wiederöffnen mit gespeicherten Parametern und die Testsignal-Verarbeitung ab. Der direkte `file://`-Aufruf kann in der automatisierten Browserumgebung nicht geprüft werden; der lokale HTTP-Start ist getestet.

Eigener Code: MIT. Web RTL-SDR und Signals: Apache-2.0. Die Daten haben eigene Bedingungen. Vollständige Hinweise: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Bei Weitergabe alle Lizenzdateien und Hinweise mitliefern.
