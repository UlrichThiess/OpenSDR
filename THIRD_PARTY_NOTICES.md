# Lizenzhinweise und Datenquellen

WebSDR: Copyright (c) 2026 Ulrich Thiess, MIT-Lizenz in `LICENSE`. Die MIT-Lizenz gilt für den eigenen Quellcode, nicht für die nachfolgend genannten fremden Bestandteile.

| Bestandteil | Herkunft und Version | Bedingungen |
| --- | --- | --- |
| Web RTL-SDR | Jacobo Tarrío, [`@jtarrio/webrtlsdr` 3.0.7](https://github.com/jtarrio/webrtlsdr) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. In `vendor/runtime.js` enthalten; vollständiges installiertes npm-Paket unverändert unter `vendor/` mitgeliefert. |
| Signals | Jacobo Tarrío, [`@jtarrio/signals` 0.10.3](https://github.com/jtarrio/signals) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. In `vendor/runtime.js` enthalten; vollständiges installiertes npm-Paket unverändert unter `vendor/` mitgeliefert. |
| UKW-Beobachtungen | [`adswill/OnAir-channels`, `fm/DE.csv`](https://github.com/adswill/OnAir-channels), im Projekt `public/fm-de.csv` | Channel-Daten unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). Keine Dateien aus `cities/` oder `countries.csv` übernommen. Nicht mit dem GPL-lizenzierten OnAir-Programm verwechseln. |
| Kurzwellen-Sendeplan | [EiBi, Eike Bierwirth](https://www.eibispace.de/), B26 (Winter 2026/27), im Projekt `public/eibi.csv` | Eigenständige Datenquelle; ihre [Nutzungsbedingungen und Kürzel](https://www.eibispace.de/dx/README.TXT) gelten zusätzlich. Übernommen aus dem [öffentlichen Spiegel von SkyWave](https://github.com/cdburgess75/SkyWave/tree/data). Nicht unter MIT oder CC0 gestellt. |

Die Startseite `index.html` lädt ausschließlich lokale Dateien aus `assets/` und `vendor/`. Das separate `vendor/runtime.js` enthält die beiden Bibliotheken. Die vollständigen installierten npm-Pakete liegen unverändert unter `vendor/webrtlsdr-3.0.7/` und `vendor/signals-0.10.3/`, einschließlich aller mitgelieferten Distributionsdateien, Typdefinitionen und Lizenzhinweise. Die zusätzliche Typabhängigkeit `@types/w3c-web-usb` 1.0.14 ist unter `vendor/types-w3c-web-usb-1.0.14/` samt MIT-Lizenz enthalten; sie wird nicht im Browser ausgeführt. Die Programmlogik der Bibliotheken wurde nicht verändert; das Zusammenstellen und Minifizieren des Laufzeit-Bundles ist unser Build-Schritt. Bei Weitergabe `assets/`, `vendor/`, `LICENSE`, `LICENSE-APACHE-2.0.txt` und diesen Hinweis mitliefern. Es werden nur lokale Systemschriftarten verwendet. Die eigene Farbskala orientiert sich am ICOM-Anzeigestil, ohne ICOM-Code oder Grafiken zu übernehmen.

Das WebSDR-Symbol in `src/logo.png` und `assets/logo.png` wurde für dieses Projekt mit einem Bildgenerator erstellt. Es stammt nicht aus den eingebundenen Softwareprojekten oder von ICOM/Richy Schley. Für die eigenen Projektgrafiken wird ebenfalls die MIT-Lizenz verwendet.

Die RDS-Kanalfilterung und Abtastratenumsetzung verwenden zusätzlich die bereits enthaltenen Resampler der Signals-Bibliothek unter Apache-2.0. Der RDS-Protokolldecoder und der Signalgenerator für Regressionstests sind eigener Code. Die im Entwicklungsbericht erwähnte öffentliche PySDR-IQ-Aufnahme wurde nur extern zum Prüfen verwendet und wird nicht weiterverteilt; PySDR-Programmcode wurde nicht übernommen.

Die Bandwahl verwendet eine eigene Zusammenstellung öffentlicher Frequenzangaben von Bundesnetzagentur, AFuV/FreqV, ITU/IARU, BAKOM, Ofcom, ARRL und ACMA; die australischen Bereiche wurden zusätzlich mit WIA abgeglichen. Quellen und Abgrenzung stehen in [BANDPLAN.md](BANDPLAN.md), das auch im Webpaket mitgeliefert wird. Fremde Bandplangrafiken, Tabellenlayouts und Begleittexte wurden nicht übernommen. Insbesondere werden keine WIA-Grafiken oder bearbeiteten WIA-Tabellen weiterverteilt. Die strukturierte Zusammenstellung in `src/bands.js` und `src/band-plans.js` steht wie der eigene Code unter MIT.

Die deutsche, englische, französische und italienische Oberfläche sowie die Empfänger-Anbindung in `src/receiver.js` sind eigener MIT-Code. Deemphasis, CW-Tonerzeugung und Rauschsperre verwenden die unveränderte Signals-Bibliothek unter Apache-2.0; Bias-Tee und USB-Puffer verwenden die unveränderte Web-RTL-SDR-Schnittstelle. Für diese Erweiterungen wurden keine weiteren Bibliotheken oder externen Schriftarten eingebunden.

Das Audiofenster, RMS-/Stereo-Auswertung und alle Übersetzungen sind eigener MIT-Code. Audioausgabe und FFT nutzen `AudioPlayer` und `FFT` der bereits enthaltenen, unveränderten Signals-Bibliothek unter Apache-2.0. Es wurden keine zusätzlichen Fremdbibliotheken eingebunden.

Audiowasserfall, UTC-Zeitmarken und Spitzenwertkurve sind eigener MIT-Code. Die Erweiterung verwendet ausschließlich die bereits mitgelieferten Bibliotheken; ihre Lizenzdateien bleiben unverändert enthalten.
