# OpenSDR veröffentlichen

## Freigabe und Nummerierung

**Zwischenstände verwenden vier Stellen (`X.Y.Z.N`); bei jedem abgeschlossenen Zwischenstand die vierte Stelle erhöhen.** Nach einem dreistelligen Release beginnt sie bei `1`, zum Beispiel `2.2.6.1`, danach `2.2.6.2`. Die Nummer steht in `package.json` und beiden Projektversionen in `package-lock.json`; der Build aktualisiert die Browserdateien. Die Projektwebseite behält die veröffentlichte Release-Version.

**Releases ausschließlich auf ausdrückliche Anweisung von Ulrich erstellen und dreistellig (`X.Y.Z`) nummerieren.** Dabei entfällt die vierte Stelle. Bei einem neuen Decoder steigt die zweite Stelle und die dritte beginnt bei null, beispielsweise von 2.6.1 auf 2.7.0. Die Release-Beschreibung und die Projektseite stellen die wesentlichen Neuerungen vor. Kleine Pflegearbeiten bleiben im technischen Verlauf der Zwischenstände. Keine automatischen Releases bei Commits, Pull Requests, Builds oder Änderungen an Betriebsarten. Bestehende Release-Tags nicht auf andere Commits verschieben.

| Nummer | Bedeutung |
| --- | --- |
| 2.x.y | Generation mit DAB/DAB+ |
| 2.1.0 | Erstes nummeriertes Release mit DAB/DAB+ |
| 2.1.1 | Freigegebener Stand mit RT+, Senderverläufen und Anzeigeverbesserungen |
| 2.1.2 | Diagrammmenüs, gemeinsame Achsen, erhaltene Audiohistorie, vollständige Einstellungssicherungen und gemeinsame Installation |
| 2.2.1 | Eigenes TMC-Fenster, regionale Verkehrsmeldungen, bereinigte RDS-Verläufe und Stumm-Button |
| 2.2.2 | Schweizer Ortstabelle und TMC-Sortierung nach Inland, Ausland und unbekannten Ortscodes |
| 2.2.3 | Werbung Stumm sowie RDS- und TMC-Meldungszähler mit Regionsanteil |
| 2.2.4 | Bestätigter Sendername in der RDS-Kopfzeile und TMC-Zähler für alle angezeigten Meldungen |
| 2.2.5 | DLS und TPEG Unterstützung sowie verbesserter AM Empfang in den unteren KW Bändern |
| 2.2.6 | Grafische Audiofilter, Filterfavoriten und verbesserte Audio-/Fensterbedienung |
| 2.2.7 | 3D-Spektren, schnellere Verarbeitung, SDRplay RSPduo und kontextbezogene Hilfe |
| 2.2.8 | KiwiSDR-Fernempfang und Audiofilter SSB Weit (200–3000 Hz) |
| 2.2.9 | KiwiSDR direkt im Browser, schnelle Verfügbarkeitsprüfung, Browserhilfe und automatische Wiederherstellung des Wasserfalls |
| 2.2.10 | Interaktive Radioskala, europäische Senderlisten, Locator und Umkreissuche |
| 2.3.0 | DVB-T/T2-Empfang, ICOM RC-28 und getrennte Entwicklungs- und Release-Branches |
| 2.3.1 | Bandwahl und Senderliste, gemeinsame Suche mit der Radioskala und Senderdetails mit EiBi- und HFCC-Daten |
| 2.3.2 | MUF-Weltkarte mit foF2, Bandanzeige, Peilung und Entfernung sowie Alternativen und Favoriten in der Senderliste |
| 2.3.3 | Weltkarte mit beiden Funkwegen, Tag/Nacht, Locator-Raster und DX-Spots, DX-Cluster, Amateurfunk-Baken und Relaiseingaben |
| 2.4.0 | RTTY-Decoder mit Abstimmkreuz, WSPR-Empfangswege, Signalanalyse und erweiterte weltweite Senderlisten |
| 2.5.0 | Gemeinsamer FT4-/FT8-Empfang, Rufzeichensuche, Synchronqualität und Kontakte auf der Weltkarte |
| 2.6.0 | SSTV, CW mit NDB-Erkennung, DCF77, DGNSS, VLF/LF, einstellbare Filter und gemeinsame FT4/FT8-Filterung auf der Weltkarte |
| 2.6.1 | Separate Fenster, Chrome-Fensterfokus, SSTV mit Kennung und Autospeichern, KiwiSDR-Profile und CW-Zoom bis 1 kHz Anzeigebreite |
| 2.7.0 | ADS-B auf 1090 und 978 MHz, Flugspuren, wiederhergestellte Fenster und Senderlistenprofile |
| 2.8.0 | Zweikanal-AIS mit Schiffsspuren auf der Weltkarte und WFAX mit Sendeplänen und PNG-Export |
| 2.9.0 | NAVTEX, APRS und HFDL, automatische Kartenübersicht und zoomabhängige Orts- und Verwaltungsdaten |
| 2.9.1 | Gefilterte Senderliste auf der Weltkarte, gesamtes KiwiSDR-Spektrum und Frequenzraster für den ICOM RC-28 |
| 2.9.2 | DRM30, DMR, STANAG 4285, Senderwahl auf der Weltkarte und gemeinsamer Farbregler für Spektrum und Wasserfall |

Ab 2.3.0 bleibt der Standardbranch `main` auf dem letzten freigegebenen Stand. Alle neuen Arbeiten beginnen auf `origin/develop`. Vierstellige Zwischenstände wie `2.3.0.1` ausschließlich auf `develop` veröffentlichen. Die Versionsanzeige der Zwischenstände verlinkt auf diesen Branch. Der Release-Tag bezeichnet dauerhaft die jeweilige Freigabe.

## Ablauf nach ausdrücklichem Auftrag

1. Im Programmordner `OpenSDR/` arbeiten. Versionsnummer in `package.json` sowie den beiden Projektversionen in `package-lock.json` setzen. `package.json` ist die Quelle für die Versionsanzeige; der Build übernimmt sie in HTML und JavaScript.
2. `CHANGELOG.md`, README und Installationshinweise für den konkreten Stand aktualisieren, einschließlich bekannter Grenzen. In der Projektwebseite `../index.html` die Versionsangaben und Release-/Downloadlinks in allen acht Sprachen aktualisieren.
3. Mit Node.js 22 oder neuer `npm ci`, `npm test` und `npm run build` ausführen; danach `node --test ../.github/tests/deployment.test.mjs` ausführen; fertige Dateien, Lizenztexte und Änderungen prüfen. Die Projektwebseite darf vom Build nicht überschrieben werden.
4. Quellen und generierte Browserdateien auf `develop` committen und hochladen. Nach erfolgreicher CI für diesen dreistelligen Stand exakt den geprüften Commit per Fast-Forward auf `main` übernehmen. Bei abweichender Historie anhalten und die Abweichung klären.
5. Tag `vX.Y.Z` am geprüften Commit anlegen und ein reguläres GitHub-Release mit passenden Hinweisen veröffentlichen. Das automatisch angebotene Quellcode-ZIP enthält die Projektwebseite als `index.html` und die startfertige Anwendung unter `OpenSDR/index.html` samt `OpenSDR/assets/` und `OpenSDR/vendor/`. Es ist direkt benutzbar. Ältere Tags bis einschließlich 2.1.1 behalten ihre frühere Verzeichnisstruktur.
6. Release-Tag, Download und die Antwort unter `https://api.github.com/repos/UlrichThiess/OpenSDR/releases/latest` kontrollieren.

Die Anwendung fragt diesen Endpunkt beim Start und per Knopfdruck ab. Entwürfe und Vorab-Releases werden nicht als Updates angeboten. Ein numerischer Vergleich verhindert, dass beispielsweise 2.10.0 als älter als 2.9.0 gilt. Der Hinweis öffnet nur das Release; er installiert nichts. Die CI prüft Tests und Build, veröffentlicht aber keine Releases.
