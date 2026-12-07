# Lizenzhinweise und Datenquellen

Die Gesamtanwendung mit DAB/DAB+ wird unter GPL-3.0-or-later verteilt (LICENSE und LICENSE-GPL-3.0.txt). Der frühere MIT-Code behält seine eigenen Rechte.

Eigene, von DAB unabhängige OpenSDR-Bestandteile: Copyright (c) 2026 Ulrich Thiess, MIT-Lizenz in `LICENSE-MIT.txt`. Die DAB-Anbindung (`src/dab*.js`) steht unter GPL-3.0-or-later. Die nachfolgend genannten fremden Bestandteile behalten ihre eigenen Lizenzen.

| Bestandteil | Herkunft und Version | Bedingungen |
| --- | --- | --- |
| Web RTL-SDR | Jacobo Tarrío, [`@jtarrio/webrtlsdr` 3.0.7](https://github.com/jtarrio/webrtlsdr) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. In `vendor/runtime.js` enthalten; vollständiges installiertes npm-Paket unverändert unter `vendor/` mitgeliefert. |
| Signals | Jacobo Tarrío, [`@jtarrio/signals` 0.10.3](https://github.com/jtarrio/signals) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. In `vendor/runtime.js` enthalten; vollständiges installiertes npm-Paket unverändert unter `vendor/` mitgeliefert. |
| UKW-Beobachtungen | [`adswill/OnAir-channels`, `fm/DE.csv`](https://github.com/adswill/OnAir-channels), im Projekt `public/fm-de.csv` | Channel-Daten unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). Keine Dateien aus `cities/` oder `countries.csv` übernommen. Nicht mit dem GPL-lizenzierten OnAir-Programm verwechseln. |
| Kurzwellen-Sendeplan | [EiBi, Eike Bierwirth](https://www.eibispace.de/), B26 (Winter 2026/27), im Projekt `public/eibi.csv` | Eigenständige Datenquelle; ihre [Nutzungsbedingungen und Kürzel](https://www.eibispace.de/dx/README.TXT) gelten zusätzlich. Übernommen aus dem [öffentlichen Spiegel von SkyWave](https://github.com/cdburgess75/SkyWave/tree/data). Nicht unter MIT oder CC0 gestellt. |

Die Startseite `index.html` lädt ausschließlich lokale Dateien aus `assets/` und `vendor/`. Das separate `vendor/runtime.js` enthält die beiden Bibliotheken. Die vollständigen installierten npm-Pakete liegen unverändert unter `vendor/webrtlsdr-3.0.7/` und `vendor/signals-0.10.3/`, einschließlich aller mitgelieferten Distributionsdateien, Typdefinitionen und Lizenzhinweise. Die zusätzliche Typabhängigkeit `@types/w3c-web-usb` 1.0.14 ist unter `vendor/types-w3c-web-usb-1.0.14/` samt MIT-Lizenz enthalten; sie wird nicht im Browser ausgeführt. Die Programmlogik der Bibliotheken wurde nicht verändert; das Zusammenstellen und Minifizieren des Laufzeit-Bundles ist unser Build-Schritt. Bei Weitergabe alle Lizenzdateien (insbesondere `LICENSE-GPL-3.0.txt`, `LICENSE-MIT.txt`, `LICENSE-APACHE-2.0.txt`), diesen Hinweis und die vollständigen entsprechenden Quellen mitliefern; siehe den DAB-Abschnitt unten. Es werden nur lokale Systemschriftarten verwendet. Die eigene Farbskala orientiert sich am ICOM-Anzeigestil, ohne ICOM-Code oder Grafiken zu übernehmen.

Das OpenSDR-Symbol in `src/logo.png` und `assets/logo.png` wurde für dieses Projekt mit einem Bildgenerator erstellt. Es stammt nicht aus den eingebundenen Softwareprojekten oder von ICOM/Richy Schley. Für die eigenen Projektgrafiken wird ebenfalls die MIT-Lizenz verwendet.

Die RDS-Kanalfilterung und Abtastratenumsetzung verwenden zusätzlich die bereits enthaltenen Resampler der Signals-Bibliothek unter Apache-2.0. Der RDS-Protokolldecoder und der Signalgenerator für Regressionstests sind eigener Code. Die im Entwicklungsbericht erwähnte öffentliche PySDR-IQ-Aufnahme wurde nur extern zum Prüfen verwendet und wird nicht weiterverteilt; PySDR-Programmcode wurde nicht übernommen.

Die Bandwahl verwendet eine eigene Zusammenstellung öffentlicher Frequenzangaben von Bundesnetzagentur, AFuV/FreqV, ITU/IARU, BAKOM, Ofcom, ARRL und ACMA; die australischen Bereiche wurden zusätzlich mit WIA abgeglichen. Quellen und Abgrenzung stehen in [BANDPLAN.md](BANDPLAN.md), das auch im Webpaket mitgeliefert wird. Fremde Bandplangrafiken, Tabellenlayouts und Begleittexte wurden nicht übernommen. Insbesondere werden keine WIA-Grafiken oder bearbeiteten WIA-Tabellen weiterverteilt. Die strukturierte Zusammenstellung in `src/bands.js` und `src/band-plans.js` steht wie der eigene Code unter MIT.

Die deutsche, englische, französische und italienische Oberfläche sowie die Empfänger-Anbindung in `src/receiver.js` sind eigener MIT-Code. Deemphasis, CW-Tonerzeugung und Rauschsperre verwenden die unveränderte Signals-Bibliothek unter Apache-2.0; Bias-Tee und USB-Puffer verwenden die unveränderte Web-RTL-SDR-Schnittstelle. Für diese Erweiterungen wurden keine weiteren Bibliotheken oder externen Schriftarten eingebunden.

Das Audiofenster, RMS-/Stereo-Auswertung und alle Übersetzungen sind eigener MIT-Code. Die Audioausgabe in `src/audio-player.js` ist eigener MIT-Code auf Basis der Web-Audio-Schnittstelle des Browsers. Die FFT nutzt die bereits enthaltene, unveränderte Signals-Bibliothek unter Apache-2.0. Es wurden keine zusätzlichen Fremdbibliotheken eingebunden.

Audiowasserfall, UTC-Zeitmarken und Spitzenwertkurve sind eigener MIT-Code. Die Erweiterung verwendet ausschließlich die bereits mitgelieferten Bibliotheken; ihre Lizenzdateien bleiben unverändert enthalten.

## RDS/TMC

Die TMC-Orts- und Ereignisdaten stammen von der **Bundesanstalt für Straßen- und Verkehrswesen (BASt), LCL 22.0 / ECL 4.01**, unter **Creative Commons Namensnennung 4.0 International (CC BY 4.0)**. Originalquelle, Download und Lizenz: https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/location-code-list.html — Lizenztext: https://creativecommons.org/licenses/by/4.0/legalcode.de. OpenSDR hat Spalten ausgewählt, Namen/Straßen/Nachbarcodes verknüpft und die Daten in JSON konvertiert; die Anzeige ergänzt empfangene Mengenangaben. Diese Anpassungen bedeuten keine Unterstützung durch die BASt. BASt/BMDV geben keine Gewähr für Richtigkeit, Vollständigkeit, Fehlerfreiheit oder zeitliche Gültigkeit. Weitere Nutzungshinweise und Herkunftsnachweis: `third_party/tmc/provenance.json`. Daten und Hinweise bei Weitergabe mitliefern.

Die Protokollumsetzung und Quantifier-Umrechnung wurden mit **redsea, Oona Räisänen und Mitwirkende**, Commit `b16943e17f6b954c87a70a35307691fc1bf5b735`, abgeglichen; kurze Testvektoren wurden übernommen. MIT-/ISC-Hinweise in `third_party/tmc/LICENSE-redsea.txt` und unten auf der Lizenzseite. Die redsea-Ereignistabelle wurde nicht übernommen. Quellen und Reproduktion: [TMC-Datenquellen](third_party/tmc/README.md), Bedienung und Grenzen: [TMC](TMC.md). Die neue OpenSDR-Anbindung ist unter MIT, fremde Daten und Hinweise behalten ihre eigenen Bedingungen.

## DAB/DAB+ seit 2026-12-05

- OFFgrid-SDR, diddy-boy und Mitwirkende: GPL-3.0-or-later, Commit `4df4ec704754d821454bc076d2a6a992f604c3b1`. Der vollständige DAB-Scriptblock ist unverändert extrahiert; die neue OpenSDR-Anbindung ist unter GPL-3.0-or-later. Quellen und Änderungen: `third_party/offgrid-dab/README.md`.
- Die DAB-Tabellen/Methoden folgen welle.io von Albrecht Lohofener und Mitwirkenden (GPL-2.0-or-later, verwendet unter GPLv3) und ETSI EN 300 401.
- FAAD2, M. Bakker, Nero AG, Ahead Software AG und Mitwirkende: GPL-2.0-or-later, verwendet unter GPLv3. Vollständiger Quellcode, OFFgrid-Patch, Buildskript und COPYING sind mitgeliefert.
- pl_mpeg, Dominic Szablewski, MP2 basierend auf kjmp2 von Martin J. Fiedler: MIT; Copyright/Lizenz im Header `pl_mpeg.h`. OFFgrid-DAB-Anpassungen, GPL-Wrapper und Buildskript sind mitgeliefert.
- Die synthetischen Testdaten und der originale Testjingle stammen aus OFFgrid-SDR; ihre GPL-Hinweise bleiben erhalten. Es wurden keine Rundfunkaufnahmen übernommen.

Alle Teile liegen lokal unter `vendor/dab/`; die bearbeitbaren Codec-Quellen unter `vendor/dab/source/`. Für die Weitergabe des fertigen Pakets enthält `dist/source/` zusätzlich den vollständigen OpenSDR-Quellcode mit Buildskripten. Den gesamten `dist`-Ordner einschließlich `source`, aller Bibliotheken und Lizenztexte weitergeben. Bei Bereitstellung im Netz die entsprechenden Quellen ebenfalls zugänglich machen. Lizenzhinweise und Quellcode-Link sind in der Oberfläche erreichbar. Keine Gewährleistung; maßgeblich sind die mitgelieferten Lizenztexte.
