# Lizenzhinweise und Datenquellen

Die Gesamtanwendung mit DAB/DAB+ wird unter GPL-3.0-or-later verteilt (LICENSE und LICENSE-GPL-3.0.txt). Der frühere MIT-Code behält seine eigenen Rechte. Die neuen DLS-/TPEG-Decoder und die DAB-Paket-/Build-Integration sind eigener GPL-3.0-or-later-Code. Technische Referenzen und der Herkunftshinweis zum SNI-Testvektor stehen in TPEG.md. Der Build ergänzt am unverändert gespeicherten OFFgrid-Quelltext die in `scripts/dab-source.mjs` dokumentierten TPEG-Integrationspunkte; die vollständigen Anpassungen werden mitgeliefert.

Eigene, von DAB unabhängige OpenSDR-Bestandteile: Copyright (c) 2026 Ulrich Thiess, MIT-Lizenz in `LICENSE-MIT.txt`. Der DVB-T/T2-Decoder unter src/dvb/ steht unter GPL-3.0-or-later. Das Testsignal besteht aus mit FFmpeg erzeugten Farbtafeln und einem Sinuston (scripts/dvb-demo.sh). Für MP2 wird der vorhandene DAB-Audiodecoder verwendet. Die DAB-Anbindung (`src/dab*.js`) steht unter GPL-3.0-or-later. Die nachfolgend genannten fremden Bestandteile behalten ihre eigenen Lizenzen.

| Bestandteil | Herkunft und Version | Bedingungen |
| --- | --- | --- |
| FT4- und FT8-Prüfmatrix und Testvektoren | [ft8_lib](https://github.com/kgoba/ft8_lib/blob/9fec6ca39886edbf96f4f5e71edc76da5074e871/ft8/constants.c), Copyright (c) 2018 Kārlis Goba. Die Matrix verwendet in JavaScript nullbasierte Indizes. Die Testvektoren wurden mit derselben Version erzeugt. [FT4- und FT8-Protokoll](https://wsjt.sourceforge.io/FT4_FT8_QEX.pdf) | MIT, siehe third_party/ft8_lib/LICENSE |
| DVB-T2-Tabellen | [GNU Radio gr-dtv](https://github.com/gnuradio/gnuradio/tree/651667e0ebfcf005ee8ef33903ac7eb6781ee573/gr-dtv/lib), Copyright 2015–2019 Free Software Foundation, Inc. | GPL-3.0-or-later. Pilot-, L1-, Verschachtelungs- und LDPC-Tabellen für OpenSDR ausgewählt, gekürzt und umgeordnet. Daten in src/dvb/t2-tables.js, Konvertierung mit scripts/dvbt2-tables.py. |
| AC-3 und E-AC-3 | [@audio/decode-eac3 1.0.0](https://github.com/audiojs/decode/tree/58c36d894fb2f59e0d943d61f1b584d2777db7a2/packages/decode-eac3), Copyright (c) 2025 audiojs, mit [FFmpeg](https://github.com/audiojs/decode/tree/58c36d894fb2f59e0d943d61f1b584d2777db7a2/lib/ffmpeg) (libavcodec und libavutil) | LGPL-2.1-or-later. Unveränderte Module, C-Anbindung, Buildskript und Lizenztexte unter `third_party/decode-eac3`. Der Quellstand des FFmpeg-Untermoduls ist im verlinkten Commit festgelegt. |
| libmpeg2 | [mpeg2dec 0.5.1](https://deb.debian.org/debian/pool/main/m/mpeg2dec/mpeg2dec_0.5.1.orig.tar.gz), Michel Lespinasse und Mitwirkende | GPL-2.0-or-later. Unveränderte portable Decoderquellen, Buildkonfiguration und Lizenz in third_party/libmpeg2/. WebAssembly über scripts/dvb-wasm.sh. |
| Web RTL-SDR | Jacobo Tarrío, [`@jtarrio/webrtlsdr` 3.0.7](https://github.com/jtarrio/webrtlsdr) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. In `vendor/runtime.js` enthalten; vollständiges installiertes npm-Paket unverändert unter `vendor/` mitgeliefert. |
| Signals | Jacobo Tarrío, [`@jtarrio/signals` 0.10.3](https://github.com/jtarrio/signals) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. In `vendor/runtime.js` enthalten; vollständiges installiertes npm-Paket unverändert unter `vendor/` mitgeliefert. |
| Amateurfunk-Relais | [HearHam](https://hearham.com/repeaters), [JSON-Export](https://hearham.com/api/repeaters/v1) vom 20. Dezember 2026 | Der Anbieter gestattet die Verwendung in Online- und Offlineanwendungen. Auszug in public/repeaters.json für die unterstützten Länder. Die Positionen sind Näherungswerte. |
| Schleusen und Hebewerke | [Nautik-Trainer](https://nautik-trainer.de/schleusen/), BoatView, NavShip, ELWIS, Hansestadt Bremisches Hafenamt, Niedersachsen Ports, Wikipedia und Wikivoyage | Anlagenpositionen und Funkkanäle. Einzelnachweise, Korrekturen und Links zu den Beiträgen in [BANDPLAN.md](BANDPLAN.md). |
| Analoger BOS-Funk | [Landesfeuerwehrschule Baden-Württemberg](https://www.lfs-bw.de/fileadmin/LFS-BW/themen/funk/fernmeldetaktik/dokumente/Fuehrungs_Fernmeldeskizze_ausfuellbar.pdf), [Feuerwehr Freiburg](https://www.bara-funk.de/images/Objektfunk/Downloads/Gebaeudefunk_Richtlinie_Freiburg_09-2017.pdf) | Regionale Planungsangaben zum 2-m-Band und zum Gebäudefunk von 2017. |
| Deutsche Relaisausgaben | [afu.tools](https://afu.tools/relais), [repeatermap.de](https://repeatermap.de/), [FM-Funknetz](https://fm-funknetz.de/), [HamnetDB](https://hamnetdb.net/), Landeslisten vom 19. bis 21. Dezember 2026 | Technische Empfangsdaten und Standortangaben. [Quellenangabe](https://afu.tools/api#quellenangabe) im OpenSDR-Menü und auf dieser Lizenzseite. Für Locatorfelder ist die Position angenähert. |
| Öffnung von FM-Relais | [afu.tools](https://afu.tools/relais), [REF](https://www.r-e-f.org/index.php?id=1279&option=com_content&view=article), [USKA über HB9HIT](https://hb9hit.com/relay/en), [IK2ANE](https://www.ik2ane.it/pontipdf.pdf), [HearHam](https://hearham.com/repeaters) und Betreiber | Technische Angaben zum Zugang pro Eingabe. [Einzelnachweise](scripts/repeater-access.json), [Datenstand und Zuordnung](BANDPLAN.md). |
| Sprachrelais in Frankreich und der Schweiz | [REF](https://www.r-e-f.org/index.php?id=1279&option=com_content&view=article), [USKA über HB9HIT](https://hb9hit.com/relay/en), [SwissDMR](https://swissdmr.ch/wordpress/?page_id=2), [HB9DD](https://hb9dd.ch/ripetitori-hb9dd/) und weitere Betreiber | Abgleich von Frequenzpaaren, Betriebsarten und Standorten am 21. Dezember 2026. [Quellen je Ausgabe](scripts/repeaters-fr-ch.json) und [Hinweise zur Zuordnung](BANDPLAN.md). |
| DMR-Abgleich und F1ZBU | [REF](https://www.r-e-f.org/index.php?id=1279&option=com_content&view=article), [DJ1WHV](https://www.dj1whv.de/pdf/dvrdl.pdf), [DO1JG](https://www.spacesupport.de/digitalfunk/dmr-dmr/deutsche-brandmeister-repeater/), Ortsverbände, Betreiber und Relaisverzeichnisse | Einzelne technische Angaben zu Rufzeichen, Betriebsarten und Frequenzpaaren. Nachweise je Ausgabe im [Quellverzeichnis](scripts/repeater-review.json), Stand 21. Dezember 2026. |
| Regionale Relaisangaben | [DARC A47](https://www.a47.de/), [DARC A34](https://www.ov-a34.de/), [DARC A05](https://www.dk0fr.de/), [VFDB Z06](https://z06.vfdb.org/reltab.html), [DB0TN](https://aprs.fi/info/a/DB0TN), [Bremer Funkfreunde](https://www.bremerfunkfreunde.de/Html/Tables/repeater-liste.html) | Einzelne Rufzeichen, Standorte, Betriebsarten und Frequenzkorrekturen. Details in BANDPLAN.md. |
| UKW-Beobachtungen | [`adswill/OnAir-channels`, `fm/DE.csv`](https://github.com/adswill/OnAir-channels), im Projekt `public/fm-de.csv` | Channel-Daten unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). Keine Dateien aus `cities/` oder `countries.csv` übernommen. Nicht mit dem GPL-lizenzierten OnAir-Programm verwechseln. |
| Kurzwellen-Sendeplan | [EiBi, Eike Bierwirth](https://www.eibispace.de/), B26 (Winter 2026/27), im Projekt `public/eibi.csv` | Eigenständige Datenquelle; ihre [Nutzungsbedingungen und Kürzel](https://www.eibispace.de/dx/README.TXT) gelten zusätzlich. Übernommen aus dem [öffentlichen Spiegel von SkyWave](https://github.com/cdburgess75/SkyWave/tree/data). Nicht unter MIT oder CC0 gestellt. |
| Kurzwellen-Sendestandorte | [EiBi, Eike Bierwirth, README.TXT, Abschnitt D.IV](https://www.eibispace.de/dx/README.TXT), im Projekt `src/eibi-sites.json` | Standortdaten aus dem [EiBi-Spiegel](https://github.com/jorrit-stack/Gleentune-Fixed/blob/9f6537b240f5c78d19c2fb2fea27f4ebb4ce801c/readme.txt), Schreibweisen mit dem [EiBi-Verzeichnis in SDRX](https://github.com/huskyyy177/SDRX/blob/33f73df4d799acf5531f2581ca5ad3031d5ccd48/src/app/eibi-codes.json) abgeglichen. In Dezimalgrad umgerechnet. Es gelten die EiBi-Nutzungsbedingungen. |
| EiBi-Sprachen und Zielgebiete | [EiBi, Eike Bierwirth, Abschnitte D.I bis D.III](https://www.eibispace.de/dx/README.TXT) | Eigene Zuordnung der B26-Codes, ergänzt durch die Sprach- und Regionsnamen der Browserfunktion `Intl.DisplayNames`. Abgleich einzelner Einträge mit [HFCC](https://whfr.hfcc.org/data/schedbybrc.php?broadc=IBR&seas=B26), [AirLocator](https://airlocator.net/sw-station.php?s=Reach+Beyond+Australia) und [NOAA](https://www.weather.gov/media/owlie/rfax.pdf). |
| Einzelne Sendestandorte | Wikipedia-Mitwirkende, [Datteln](https://de.wikipedia.org/wiki/Liste_von_Sendeanlagen_in_Nordrhein-Westfalen), [Woofferton](https://en.wikipedia.org/wiki/Woofferton_transmitting_station), [Yamata](https://zh.wikipedia.org/wiki/%E5%85%AB%E4%BF%A3%E5%8F%91%E5%B0%84%E5%8F%B0), [Blauen](https://de.wikipedia.org/wiki/Sender_Blauen), [Freiburg-Lehen](https://de.wikipedia.org/wiki/Sender_Freiburg-Lehen) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Koordinaten in Dezimalgrad übertragen, Verweise in `BANDPLAN.md`. |
| Ergänzungen zum Kurzwellenplan | [HFCC, B26](https://new.hfcc.org/data/b26/) vom 18. Dezember 2026 mit ITU-Referenztabellen | Eigener [Abgleich](public/shortwave/README.md) mit EiBi. Die technischen Angaben und zusätzlichen Sendeplätze stammen aus den [öffentlichen HFCC-Daten](https://new.hfcc.org/data/public_access_HFCC_database.phtml). Die Originalarchive sind nicht enthalten. Die Softwarelizenz gilt nicht für fremde Daten. |
| Kurzwellenpläne | [Aoki / NDXC](https://ndxc.info/freqdb/) | [Vergleich](public/shortwave/README.md) und ergänzende Sendezeiten auf bisher fehlenden Frequenzen. |
| Zeitzeichen bei 5 MHz | [NIST](https://www.nist.gov/pml/time-and-frequency-division/time-distribution/radio-station-wwv), [NTSC](https://english.ntsc.cas.cn/research/facilities/202108/t20210811_277560.html), [KRISS](https://www.kriss.re.kr/gallery.es?act=view&bid=0002&list_no=1475&mid=a10505000000), [RWM](https://www.venghaus.eu/nautisch/Zeitzeichensender_RWM.pdf) | Stationsangaben und Einzelnachweise in BANDPLAN.md. |
| Flugplätze und Frequenzen der Radioskala | [OurAirports](https://ourairports.com/data/), Auszug Europa aus `airports.csv` und `airport-frequencies.csv`, Dezember 2026 | Public Domain laut Anbieter. Aufbereitung für OpenSDR, ohne Gewähr für Vollständigkeit und Aktualität. |
| Radioskala und Kanalangaben | Eigene Zusammenstellung aus öffentlichen Frequenz- und Standortangaben, darunter WSV, Bundesnetzagentur, Rundfunkanstalten, IARU und DARC | Stand und Einzelnachweise in [BANDPLAN.md](https://github.com/UlrichThiess/OpenSDR/blob/main/OpenSDR/BANDPLAN.md). |

Der DVB-T2-Testvektor `test/fixtures/dvbt2-16k.iq8` enthält ein synthetisches Signal aus dem OpenSDR-Teststrom. Er wurde mit dem externen Testmodulator aus [OnAir SDR](https://github.com/adswill/OnAir-SDR/tree/d751df2407de6d56a61c07f4d28c3362785d9abf/core/src/t2) von Kristijonas Adomaitis und Mitwirkenden mit separater BCH- und LDPC-Kodierung erzeugt. Es wurde kein OnAir-Programmcode in OpenSDR übernommen. Der synthetische Testvektor `test/fixtures/dvbt2-32k.iq8` wurde separat aus dem OpenSDR-Teststrom mit den DVB-T2-Tabellen von GNU Radio gr-dtv erzeugt. Der kurze Testton `test/fixtures/dvbt2-aac.latm` wurde mit FFmpeg erzeugt. Für AAC-LATM wird das bereits für DAB+ enthaltene FAAD2-Modul mitbenutzt.

Die Startseite `index.html` lädt ausschließlich lokale Dateien aus `assets/` und `vendor/`. Das separate `vendor/runtime.js` enthält die beiden Bibliotheken. Die vollständigen installierten npm-Pakete liegen unverändert unter `vendor/webrtlsdr-3.0.7/` und `vendor/signals-0.10.3/`, einschließlich aller mitgelieferten Distributionsdateien, Typdefinitionen und Lizenzhinweise. Die zusätzliche Typabhängigkeit `@types/w3c-web-usb` 1.0.14 ist unter `vendor/types-w3c-web-usb-1.0.14/` samt MIT-Lizenz enthalten; sie wird nicht im Browser ausgeführt. Die Programmlogik der Bibliotheken wurde nicht verändert; das Zusammenstellen und Minifizieren des Laufzeit-Bundles ist unser Build-Schritt. Bei Weitergabe alle Lizenzdateien (insbesondere `LICENSE-GPL-3.0.txt`, `LICENSE-MIT.txt`, `LICENSE-APACHE-2.0.txt`), diesen Hinweis und die vollständigen entsprechenden Quellen mitliefern; siehe den DAB-Abschnitt unten. Es werden nur lokale Systemschriftarten verwendet. Die eigene Farbskala orientiert sich am ICOM-Anzeigestil, ohne ICOM-Code oder Grafiken zu übernehmen.

Das OpenSDR-Symbol in `src/logo.png` und `assets/logo.png` wurde für dieses Projekt mit einem Bildgenerator erstellt. Es stammt nicht aus den eingebundenen Softwareprojekten oder von ICOM/Richy Schley. Für die eigenen Projektgrafiken wird ebenfalls die MIT-Lizenz verwendet.

Die RDS-Kanalfilterung und Abtastratenumsetzung verwenden zusätzlich die bereits enthaltenen Resampler der Signals-Bibliothek unter Apache-2.0. Das lokale Worker-Bundle `assets/analog-worker.js` enthält die hierfür und für die analoge Demodulation benötigten unveränderten Signals-Module. Der RDS-Protokolldecoder und der Signalgenerator für Regressionstests sind eigener Code. Die im Entwicklungsbericht erwähnte öffentliche PySDR-IQ-Aufnahme wurde nur extern zum Prüfen verwendet und wird nicht weiterverteilt; PySDR-Programmcode wurde nicht übernommen.

Die Bandwahl verwendet eine eigene Zusammenstellung öffentlicher Frequenzangaben von Bundesnetzagentur, AFuV/FreqV, ITU/IARU, BAKOM, Ofcom, ARRL und ACMA; die australischen Bereiche wurden zusätzlich mit WIA abgeglichen. Quellen und Abgrenzung stehen in [BANDPLAN.md](BANDPLAN.md), das auch im Webpaket mitgeliefert wird. Fremde Bandplangrafiken, Tabellenlayouts und Begleittexte wurden nicht übernommen. Insbesondere werden keine WIA-Grafiken oder bearbeiteten WIA-Tabellen weiterverteilt. Die strukturierte Zusammenstellung in `src/bands.js` und `src/band-plans.js` steht wie der eigene Code unter MIT.

Die deutsche, englische, französische und italienische Oberfläche sowie die Empfänger-Anbindung in `src/receiver.js` sind eigener MIT-Code. Deemphasis, CW-Tonerzeugung und Rauschsperre verwenden die unveränderte Signals-Bibliothek unter Apache-2.0; Bias-Tee und USB-Puffer verwenden die unveränderte Web-RTL-SDR-Schnittstelle. Für diese Erweiterungen wurden keine weiteren Bibliotheken oder externen Schriftarten eingebunden.

Das Audiofenster, RMS-/Stereo-Auswertung und alle Übersetzungen sind eigener MIT-Code. Die Audioausgabe in `src/audio-player.js` ist eigener MIT-Code auf Basis der Web-Audio-Schnittstelle des Browsers. Die FFT nutzt die bereits enthaltene, unveränderte Signals-Bibliothek unter Apache-2.0. Es wurden keine zusätzlichen Fremdbibliotheken eingebunden.

Audiowasserfall, UTC-Zeitmarken und Spitzenwertkurve sind eigener MIT-Code. Die Erweiterung verwendet ausschließlich die bereits mitgelieferten Bibliotheken; ihre Lizenzdateien bleiben unverändert enthalten.

## RDS/TMC

Die finnischen Ortsdaten stammen von **Fintraffic Road Ltd / Digitraffic, TMC Finland 3.5** (31. Juli 2024), unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Originalarchiv](https://tie.digitraffic.fi/tmc/certified/FI_118_E1_6_17_3.5_LTEF.zip), [Lizenz des Datenverzeichnisses](https://tie.digitraffic.fi/tmc/LICENSE.txt), [Datensatzbeschreibung](https://www.digitraffic.fi/tieliikenne/paikannusnimisto/). Änderungen durch OpenSDR: finnische Namen ausgewählt, Orts-/Straßen-/Nachbar- und Gebietsverweise verknüpft, benötigte Spalten in UTF-8-JSON umgewandelt. Daten ohne Gewähr für Richtigkeit, Vollständigkeit oder Aktualität; keine Unterstützung oder Zertifizierung von OpenSDR durch Fintraffic. Die Daten behalten unabhängig von der Softwarelizenz CC BY 4.0. Herkunft und Prüfsumme: `third_party/tmc/europe.json`.

**Schweizer Ortsdaten:** Datenquelle: Verkehrsdatenplattform (VDP) des Bundesamts für Strassen (ASTRA), **TMC Schweiz 7.5**, Datenstand 30. August 2025. Die [Originalressource 7.5 mit Nutzungsbedingungen](https://data.opentransportdata.swiss/dataset/rds-tmc/resource/b1fb7993-6e2b-4825-b386-4e32d79405c1) ist ausdrücklich als „Non-commercial Allowed / Commercial Allowed / Reference Not Required“ gekennzeichnet (geprüft am 8. Dezember 2026). [Originalarchiv](https://data.opentransportdata.swiss/dataset/70c603be-92c8-4581-bab7-d97ab06bb490/resource/b1fb7993-6e2b-4825-b386-4e32d79405c1/download/tmc_location_codes_v7-5.zip). OpenSDR verknüpft die Originalnamen (LID 4), Straßen, Nachbarn und Kantone und konvertiert die benötigten Spalten in UTF-8-JSON. Die Daten werden getrennt von der Softwarelizenz mit diesen Nutzungshinweisen bereitgestellt, ohne Gewähr oder Unterstützung von OpenSDR durch ASTRA. Herkunft, Lizenznachweis und SHA-256 stehen in `third_party/tmc/europe.json`. Die abweichend lizenzierte Version 7.6 ist nicht enthalten.

Die TMC-Orts- und Ereignisdaten stammen von der **Bundesanstalt für Straßen- und Verkehrswesen (BASt), LCL 22.0 / ECL 4.01**, unter **Creative Commons Namensnennung 4.0 International (CC BY 4.0)**. Originalquelle, Download und Lizenz: https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/location-code-list.html — Lizenztext: https://creativecommons.org/licenses/by/4.0/legalcode.de. OpenSDR hat Spalten ausgewählt, Namen/Straßen/Nachbarcodes und Gebietszuordnungen verknüpft und die Daten in JSON konvertiert; die Anzeige ergänzt empfangene Mengenangaben. Diese Anpassungen bedeuten keine Unterstützung durch die BASt. BASt/BMDV geben keine Gewähr für Richtigkeit, Vollständigkeit, Fehlerfreiheit oder zeitliche Gültigkeit. Weitere Nutzungshinweise und Herkunftsnachweis: `third_party/tmc/provenance.json`. Daten und Hinweise bei Weitergabe mitliefern.

Die Protokollumsetzung und Quantifier-Umrechnung wurden mit **redsea, Oona Räisänen und Mitwirkende**, Commit `b16943e17f6b954c87a70a35307691fc1bf5b735`, abgeglichen; kurze Testvektoren und die Länderkennungen E0–E4 aus `src/tables.cc` wurden übernommen. Kosovo verwendet für die Anzeige den gebräuchlichen Code XK anstelle des dortigen KS. MIT-/ISC-Hinweise in `third_party/tmc/LICENSE-redsea.txt` und unten auf der Lizenzseite. Die redsea-Ereignistabelle wurde nicht übernommen. Quellen und Reproduktion: [TMC-Datenquellen](third_party/tmc/README.md), Bedienung und Grenzen: [TMC](TMC.md). Die neue OpenSDR-Anbindung ist unter MIT, fremde Daten und Hinweise behalten ihre eigenen Bedingungen.

## DAB/DAB+ seit 2026-12-05

- OFFgrid-SDR, diddy-boy und Mitwirkende: GPL-3.0-or-later, Commit `4df4ec704754d821454bc076d2a6a992f604c3b1`. Der vollständige DAB-Scriptblock ist unverändert extrahiert; die neue OpenSDR-Anbindung ist unter GPL-3.0-or-later. Quellen und Änderungen: `third_party/offgrid-dab/README.md`.
- Die DAB-Tabellen/Methoden folgen welle.io von Albrecht Lohofener und Mitwirkenden (GPL-2.0-or-later, verwendet unter GPLv3) und ETSI EN 300 401.
- FAAD2, M. Bakker, Nero AG, Ahead Software AG und Mitwirkende: GPL-2.0-or-later, verwendet unter GPLv3. Vollständiger Quellcode, OFFgrid-Patch, Buildskript und COPYING sind mitgeliefert.
- pl_mpeg, Dominic Szablewski, MP2 basierend auf kjmp2 von Martin J. Fiedler: MIT; Copyright/Lizenz im Header `pl_mpeg.h`. OFFgrid-DAB-Anpassungen, GPL-Wrapper und Buildskript sind mitgeliefert.
- Die synthetischen Testdaten und der originale Testjingle stammen aus OFFgrid-SDR; ihre GPL-Hinweise bleiben erhalten. Es wurden keine Rundfunkaufnahmen übernommen.

Alle Teile liegen lokal unter `vendor/dab/`; die bearbeitbaren Codec-Quellen unter `vendor/dab/source/`. Für die Weitergabe des fertigen Pakets enthält `dist/source/` zusätzlich den vollständigen OpenSDR-Quellcode mit Buildskripten. Den gesamten `dist`-Ordner einschließlich `source`, aller Bibliotheken und Lizenztexte weitergeben. Bei Bereitstellung im Netz die entsprechenden Quellen ebenfalls zugänglich machen. Lizenzhinweise und Quellcode-Link sind in der Oberfläche erreichbar. Keine Gewährleistung; maßgeblich sind die mitgelieferten Lizenztexte.

## OpenRSP / RSPduo

OpenRSP 3.15.2-49, Copyright (C) 2026 the OpenRSP authors, [openrsp.dev](https://openrsp.dev/), GPL-3.0-or-later. Originalarchiv: https://openrsp.dev/downloads/openrsp-3.15.2-49-src.tar.gz (SHA-256 `6f9dfd980cb545d54293f15db833e36c1ac6fa4d215e3224aeae13c759891024`). Die tatsächlich heruntergeladene Archivdatei wird unverändert als `third_party/openrsp/upstream.tar.gz` mitgeliefert; Lizenztext: `COPYING` daneben.

`bridge.cpp` und `src/rsp-*.js` sind die eigene GPL-3.0-or-later-Anbindung. Der unveränderte native Protokoll-/DSP-Code wird mit Emscripten 3.1.74 zu `openrsp.js` / `openrsp.wasm` kompiliert. Die freie Firmware aus demselben Quellarchiv wird mit SDCC gebaut. Weder die proprietäre SDRplay-API noch Hersteller-Firmware werden verteilt. Build: `scripts/build-openrsp.py`, Workflow: `.github/workflows/openrsp.yml`. `SHA256SUMS` dokumentiert die erzeugten Dateien.

`vendor/openrsp/` enthält Laufzeit, freie Firmware, Originalquellen, Adapter und Lizenz. Im vollständigen Webpaket stehen die Buildskripte und Anwendungsquellen zusätzlich unter `source/`. Bei Weitergabe alle entsprechenden Quellen und Lizenztexte beibehalten. Hinweise zum Teststatus und zur Hardwareeinrichtung: [RSP.md](RSP.md).

## Natural Earth – KiwiSDR-Kontinentauswahl

`src/kiwi-continent-regions.js` basiert auf Natural Earth 1:110m `geography_regions_polys` (Kontinente, Inseln, Inselgruppen und Landengen). Quelle: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_geography_regions_polys.geojson (Abruf 12. Dezember 2026). Public Domain: https://www.naturalearthdata.com/about/terms-of-use/.

Die Grenzen sind mit 0,15 Grad Toleranz vereinfacht und auf drei Nachkommastellen gerundet; kleine Teilflächen verwenden ihren Begrenzungsrahmen. Die Einordnung ist eine ungefähre geografische Vorauswahl, keine Grenzkarte. Nicht eindeutig zugeordnete Standorte bleiben unter „Standort unbekannt“ verfügbar. Erzeugung: `python3 scripts/update-kiwi-continents.py [lokale-GeoJSON-Datei]`. Es erfolgt keine externe Geokodierung der Empfänger.

## Weltkarte

Die Konturen für MUF(3000) und foF2 stammen von [Andrew Rodland, KC2G](https://prop.kc2g.com/about/). Die Messwerte stellen die Ionosondenbetreiber über GIRO und INGV zur Verfügung. [Beteiligte und Quellen](https://prop.kc2g.com/acknowledgments/). Der Browser ruft die Konturen für [MUF(3000)](https://prop.kc2g.com/renders/current/mufd-normal-now.geojson) oder [foF2](https://prop.kc2g.com/renders/current/fof2-normal-now.geojson) und bei Bedarf die [Stationsmessungen](https://prop.kc2g.com/api/stations.json) direkt von prop.kc2g.com ab. Der Anbieter erhält die IP-Adresse, der Locator und die Empfangsfrequenz bleiben lokal. Das Release enthält keine Kopie der Messdaten. Die Hintergrundkarte verwendet die mitgelieferten Ländergrenzen von Natural Earth.

Für das aktuelle MUF-Ersatzmodell verwendet OpenSDR [NOAA Space Weather Prediction Center, WAM-IPE](https://www.spaceweather.gov/products/wam-ipe). Laufzeiten und Karten stammen aus den [SWPC-Verzeichnissen](https://services.swpc.noaa.gov/products/animations/wam-ipe/). Der lokale Startserver ruft ausschließlich ausgewählte IPE05-Dateien von [NOAA/NCEP NOMADS](https://nomads.ncep.noaa.gov/pub/data/nccf/com/wfs/prod/) ab. Aus Elektronendichte NmF2 und Höhe hmF2 berechnet OpenSDR eine Näherung für MUF(3000) nach [Shimazaki, beschrieben bei Themens et al.](https://www.ursi.org/proceedings/procGA23/papers/1290.pdf). Ohne Zugriff auf NetCDF wertet der Browser die Farbstufen der veröffentlichten MUF-Karte aus. Diese Schätzungen und die Darstellung stammen von OpenSDR. Der Dienst erhält keine Locator- oder Empfängerdaten. Es werden keine NOAA-Raster mitgeliefert.

## Natural Earth – Lage der DX-Gebiete

Die gerundeten Kartenpositionen in `src/dx-areas.js` verwenden die Beschriftungskoordinaten von Natural Earth 5.1.1, [Admin 0 Countries](https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_0_countries.zip) und [Admin 0 Map Subunits](https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_0_map_subunits.zip), jeweils 1:10m, Public Domain. Weitere Gebietsnamen, alternative Schreibweisen und ungefähre Positionen für abweichende Funkgebiete wurden ergänzt. Ein ausdrücklich gemeldeter Maidenhead-Locator hat Vorrang.

## Natural Earth – KiwiSDR-Landauswahl

`src/kiwi-country-regions.js` basiert auf Natural Earth 1:50m `admin_0_countries` (Public Domain). Quelle: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson (Abruf 12. Dezember 2026). Bedingungen: https://www.naturalearthdata.com/about/terms-of-use/.

Die Grenzen werden mit 0,02 Grad Toleranz vereinfacht und auf drei Nachkommastellen gerundet. Inseln und Polygonlöcher bleiben erhalten. Die Einordnung dient der geografischen Empfängersuche; sie ist keine Grenzkarte. Nicht zuordenbare Standorte bleiben auswählbar. Erzeugung: `python3 scripts/update-kiwi-countries.py [lokale-GeoJSON-Datei]`. Empfängerkoordinaten werden lokal ausgewertet; die Browserregion liefert nur die erstmalige Vorauswahl.

## Maidenhead-Locator

Die europäischen Ländergrenzen in `src/locator-europe.js` beruhen auf [Natural Earth 1:10m Admin 0 Countries](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_0_countries.geojson), Public Domain. Verarbeitung mit `python3 scripts/locator-europe.py ne_10m_admin_0_countries.geojson` und Shapely. Die Polygone sind vereinfacht und auf 0,0001 Grad gerundet. Außerhalb Europas werden die vorhandenen Natural-Earth-Länderpolygone der KiwiSDR-Auswahl mitgenutzt.

## UKW-Tabellen

Die folgenden Auszüge der Wikipedia-Autorinnen und -Autoren wurden für die UKW-Listen am 16. Dezember 2026 ausgewählt, gekürzt, nach Ländern gruppiert und auf einheitliche Frequenz-, Programm- und Ortsfelder umgerechnet. Die verlinkten Artikelversionen führen zur Versionsgeschichte und den Mitwirkenden. Für die aus Wikipedia bearbeiteten Daten gilt [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Die UKW-Zusammenstellung in den beiden separaten Datenpaketen steht unter derselben Lizenz, soweit entsprechende Rechte bestehen. Weitere Quellen und Einschränkungen stehen in [BANDPLAN.md](BANDPLAN.md).

- [Liste der UKW-Hörfunksender in Deutschland](https://de.wikipedia.org/w/index.php?oldid=272904121)
- [Liste der UKW-Hörfunksender in Österreich](https://de.wikipedia.org/w/index.php?oldid=267357061)
- [Liste der UKW-Radiosender in der Schweiz](https://de.wikipedia.org/w/index.php?oldid=272548603)
- [Liste der UKW-Hörfunksender in Luxemburg](https://de.wikipedia.org/w/index.php?oldid=272355284)
- [List of radio stations in the United Kingdom](https://en.wikipedia.org/w/index.php?oldid=1390607124)
- [Histoire de la radio à Paris](https://fr.wikipedia.org/w/index.php?oldid=240698052)
- [Émetteur de Mulhouse](https://fr.wikipedia.org/w/index.php?oldid=240964415)
- [Émetteur du mont Pilat](https://fr.wikipedia.org/w/index.php?oldid=241853469)
- [List of radio stations in Greece](https://en.wikipedia.org/w/index.php?oldid=1389834247)
- [List of radio stations in Cyprus](https://en.wikipedia.org/w/index.php?oldid=1391018237)
- [List of radio stations in Croatia](https://en.wikipedia.org/w/index.php?oldid=1391089254)
- [List of radio stations in Georgia (country)](https://en.wikipedia.org/w/index.php?oldid=1348832941)
- [List of radio stations in Bosnia and Herzegovina](https://en.wikipedia.org/w/index.php?oldid=1390289974)
- [List of radio stations in Montenegro](https://en.wikipedia.org/w/index.php?oldid=1312957843)
- [List of radio stations in North Macedonia](https://en.wikipedia.org/w/index.php?oldid=1372898411)
- [List of radio stations in Serbia](https://en.wikipedia.org/w/index.php?oldid=1355358053)
- [List of radio stations in Malta](https://en.wikipedia.org/w/index.php?oldid=1335786937)
- [List of radio stations in Turkey](https://en.wikipedia.org/w/index.php?oldid=1384681073)
- [List of radio stations in Kosovo](https://en.wikipedia.org/w/index.php?oldid=1384948196)
- [List of radio stations in Ukraine](https://en.wikipedia.org/w/index.php?oldid=1385940945)
- [List of radio stations in Belarus](https://en.wikipedia.org/w/index.php?oldid=1370775240)
- [List of radio stations in Asia](https://en.wikipedia.org/w/index.php?oldid=1383669170)
- [List of radio stations in Finland](https://en.wikipedia.org/w/index.php?oldid=1366985520)
- [List of radio stations in Sweden](https://en.wikipedia.org/w/index.php?oldid=1366986520)
- [List of radio stations in the Republic of Ireland](https://en.wikipedia.org/w/index.php?oldid=1386577875)
- [List of radio stations in Estonia](https://en.wikipedia.org/w/index.php?oldid=1389413763)
- [List of radio stations in Latvia](https://en.wikipedia.org/w/index.php?oldid=1366656312)
- [List of radio stations in Lithuania](https://en.wikipedia.org/w/index.php?oldid=1372397945)

Die zusätzlichen DAB- und DVB-Beobachtungen entstammen den Kanaldateien in [OnAir-channels](https://github.com/adswill/OnAir-channels) unter CC0 1.0. Die Flugplatzdaten von OurAirports sind Public Domain.

## Amateurfunk-Baken und DX-Cluster

Stand der Zusammenstellung 22. Dezember 2026. Das lokale Verzeichnis enthält Funkstellendaten zu Frequenz, Rufzeichen, Locator, Quelle und gegebenenfalls Tastung, Ort oder IBP-Sendeplatz. Mehrfachmeldungen sind zusammengefasst. Änderungen und Betriebsunterbrechungen sind jederzeit möglich. Die folgenden Verzeichnisse wurden für den Abgleich verwendet.

| Quelle | Lokale Eingabe für den Import |
| --- | --- |
| [NCDXF/IARU International Beacon Project, Standorte](https://www.ncdxf.org/beacon/beaconlocations.html) und [Sendeplan](https://www.ncdxf.org/beacon/beaconschedule.html) | ibp.htm und ibp-schedule.htm |
| [Radio Society of Great Britain, Worldwide List of HF Beacons](https://rsgb.org/main/files/2026/11/RSGBs-Worldwide-List-of-HF-Beacons.pdf) | rsgb.pdf |
| [IARU HF Beacons, ZS4BS](https://hfbeacons.wordpress.com/wp-content/uploads/2026/08/iaru-hf-beacon-list-1-august-2026.pdf) | hf.pdf |
| [Beacon Coverage GIS, SP1JMF und SQ6EMM](https://beacons.sp1jmf.pl/about) mit [CSV-Export](https://beacons.sp1jmf.pl/api/export/csv) | iaru.csv |
| [IARU Region 1, C5](https://github.com/IARU-R1-C5/beacons) | iaru.xls |
| [Stewart Wilkinson, G0LGS](https://www.g0lgs.co.uk/Beacons.php), KML je Band | g10m.kml, g6m.kml, g4m.kml, g2m.kml, g70cm.kml, g23cm.kml, g13cm.kml, g9cm.kml, g6cm.kml, g3cm.kml, g12mm.kml, g6mm.kml, g4mm.kml |
| [Wireless Institute of Australia](https://www.wia.org.au/members/beacons/data/documents/WIA%20National%20Beacon%20Directory%20-%20September%202025.pdf) | wia.pdf |
| [NZART, ZL Amateur Radio Beacons](https://nzart.org.nz/wp-content/uploads/2026/07/ZL-Beacon-Update-14062026.pdf) | nz.pdf |
| [North East Weak Signal Group, WZ1V](https://www.newsvhf.com/beacons2.html) | us.tsv mit MHz, Rufzeichen und Locator je Zeile, ohne als inaktiv oder geplant gekennzeichnete Einträge |
| [DL0TUD, TU Dresden](https://dl0tud.tu-dresden.de/beacons/index.php) | tud.htm |

Der Aufruf `python3 scripts/update-beacons.py QUELLORDNER` setzt lxml, pdfplumber und xlrd voraus. Die Eingabedateien stammen aus den jeweiligen Originalverzeichnissen. Vier zusätzliche Baken auf 40 m stammen aus der vorhandenen EiBi-Datei.

Aktuelle DX-Meldungen kommen über die [öffentliche Spots-API](https://www.spottedham.com/ham-radio-spot-feed-api.php) von [SpottedHam](https://www.spottedham.com/). Der Browser lädt die Meldungen bei Bedarf alle 30 Sekunden für Senderliste, Radioskala und Weltkarte gemeinsam. Der Abruf übermittelt weder den Locator noch die Empfangsfrequenz oder den Suchtext. Die UTC-Spalte führt direkt zur betreffenden Station. Die Software enthält keine gespeicherte Spotliste. Die Abbildung auf der Projektwebseite zeigt eine Momentaufnahme.

## Weltweite Senderlisten und WSPR

Datenstand vom 22. Dezember 2026. Die Verzeichnisse dienen zum Auffinden von Empfangsfrequenzen. Sie bestätigen weder die aktuelle Verfügbarkeit noch die Erreichbarkeit eines Senders.

| Daten | Herkunft | Verwendung in OpenSDR |
| --- | --- | --- |
| Flugfunk und Funkfeuer | [OurAirports](https://ourairports.com/data/), Public Domain | Die Dateien `airports.csv`, `airport-frequencies.csv` und `navaids.csv` liefern Kennungen, Dienste, Frequenzen und Koordinaten. Abgleich mit den bisherigen europäischen Daten. Keine Navigationsunterlage. |
| Satelliten | [SatNOGS DB](https://db.satnogs.org/about/), Libre Space Foundation und Mitwirkende. [Satelliten](https://db.satnogs.org/api/satellites/) und [Sender](https://db.satnogs.org/api/transmitters/?alive=true) | Der bearbeitete Auszug `sat` in `public/world-stations.json` und `world.sat` in `assets/stations.js` steht wie die Originaldaten unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Die beiden Tabellen wurden verknüpft, auf aktive Downlinks im Empfangsbereich und Satelliten im Orbit gefiltert und auf Empfangsangaben gekürzt. |
| Schweizer Radio- und Fernsehsender | [Bundesamt für Kommunikation BAKOM](https://opendata.swiss/de/dataset/schweizerische-radio-und-fernsehsender), [GeoJSON LV95](https://data.geo.admin.ch/ch.bakom.radio-fernsehsender/radio-fernsehsender/radio-fernsehsender_2056_de.json), Stand 21. Dezember 2026 | Freie Nutzung gemäß opendata.swiss. Zuordnung von Programmen zu Frequenzen und Kanälen. Koordinaten nach der Näherungsformel von swisstopo in WGS84 umgerechnet. |
| Lang- und Kurzwelle | Deutscher Wetterdienst, [RTTY-Sendeplan, 2. Programm](https://www.dwd.de/DE/fachnutzer/schifffahrt/funkausstrahlung/sendeplan_rtty_02_062017.pdf?__blob=publicationFile&v=1) | DDH47, DDH9 und DDH8 Pinneberg, Frequenz, Sendeleistung, Betriebsart, Symbolrate und Frequenzhub. |
| Funkfernschreiben | ITU-T, [S.1 – International Telegraph Alphabet No. 2](https://www.itu.int/rec/T-REC-S.1/en) | Zeichencodierung und Steuerzeichen des ITA2-Decoders. |
| Kurzwelle | Nagoya DXers Circle, [Aoki B26](https://ndxc.info/freqdb/), [CSV](https://ndxc.info/wordpress/wp-content/uploads/freqdb/sked.csv) | Abgleich mit EiBi und HFCC. Nur Daten zu 69 fehlenden Frequenzen im Bereich von 3 bis unter 30 MHz sind enthalten. |
| Digital Radio Mondiale | [DRM Consortium, Broadcast Schedule](https://www.drm.org/drm-in-the-world/broadcast-schedule/) | Bestätigte KW-Sendezeiten für B26 und indische Mittelwellensender. |
| Wetterfunk und Wetterfax | NOAA / National Weather Service, [NWR Station Search](https://www.weather.gov/nwr/station_search), [Standortdaten](https://www.weather.gov/source/nwr/JS/ccl-data.js), [Worldwide Marine Radiofacsimile Broadcast Schedules](https://www.weather.gov/media/marine/rfax.pdf) vom 7. März 2025 | Eigene Zusammenstellung der Frequenzen, Standorte und Betriebsfenster. Der Status vorübergehender Ausfälle und einzelne Bildzeiten werden nicht fortgeschrieben. [NWS-Nutzungshinweise](https://www.weather.gov/disclaimer). |
| WSPR-Meldungen | [WSPRnet](https://www.wsprnet.org/) über [WSPR.live](https://wspr.live/) | Der Dienst ist für kostenlose, nicht kommerzielle Projekte vorgesehen. Die Meldungen werden nur bei aktivierter Anzeige abgerufen und nicht mitgeliefert. |

Der Aufruf `python3 scripts/update-world.py QUELLORDNER` benötigt Python ab 3.10. Im Quellordner liegen die drei OurAirports-Dateien, `satellites.json`, `transmitters.json`, `bakom.json`, `sked.csv`, `drm.html` und `ccl-data.js` aus den obigen Quellen. Die Wetterfax-Tabelle wird im Skript gepflegt. Nach Prüfung des Ergebnisses erzeugt `npm run build` die Browserdateien.
