# Bandwahl

Die Listen in `src/bands.js` und `src/band-plans.js` sind eine eigene Zusammenstellung öffentlicher Frequenzangaben, Stand der Recherche **05.12.2026**. Der Ausgangskatalog gilt für Deutschland / ITU-Region 1. Regionale und nationale Profile ändern die relevanten Grenzen; Tropenrundfunk ist als solcher gekennzeichnet. Die Auswahl ist eine Orientierung zum Empfang und kein vollständiger Frequenznutzungsplan oder Nachweis einer Sendeberechtigung.

## Inhalt und Grenzen

- **Flugfunk → HFDL** enthält die 16 Bodenstationen der [HFDL-Systemtabelle 52](https://github.com/szpajder/dumphfdl/blob/bb7234bdf12ff1ca5f1dc99a5710555f968c4e6e/etc/systable.conf). 131 Kanalzuordnungen teilen sich 105 USB-Abstimmfrequenzen zwischen 2941 und 21997 kHz. Die Skala zeichnet den Empfangsbereich ab der Abstimmfrequenz aufwärts. Die Systemtabelle beschreibt zugeteilte Kanäle. Ihre aktuelle Nutzung kann abweichen. Die gleichen Stationen und Frequenzen aus EiBi werden nur einmal geführt.

- Deutschland / Amateurfunk: alle 26 zusammenhängenden Bänder mit festen Grenzen aus AFuV Anlage 1, zusätzlich 4 m nach FreqV NB 12. Teilbereiche mit verschiedenen Nutzungsbedingungen sind für die Bandwahl zusammengefasst. Für den Bereich oberhalb 275 GHz gibt es dort keine feste obere Bandgrenze; er ist nicht als abstimmbare Auswahl enthalten.
- Kurzwellenrundfunk: 120 m bis 11 m einschließlich Tropenbändern. Die Bandwahl fasst die beiden 60-m-Rundfunkabschnitte zusammen. Das 60-m-Amateurfunkband bleibt separat.
- Zusätzlich LW/MW/UKW, DAB+/DVB-T2, analoge BOS-Bereichshüllen und TETRA, Flugfunk, See-/Binnenfunk, CB/Freenet/PMR/LPD sowie ausgewählte Satelliten-, Wetter- und SRD-Bereiche.
- BOS-, Flugfunk- und Seefunkbereichshüllen enthalten teilweise andere Nutzungen oder Lücken. Einträge mit einzelnen Datenfrequenzen (NAVTEX, ADS-B) enthalten einen kleinen Anzeigeausschnitt um die Mittenfrequenz, keine eigene Bandzuweisung.
- Grenzen und Bandnamen sind keine Kanalraster. Die Dezimalstelle der Frequenzanzeige bestimmt weiterhin die Abstimmschritte. Die Frequenzachse zeigt die Trägerfrequenz. Die Radioskala ergänzt im Flugfunk die Kanalbezeichnung im Detailfenster.

Alle Einträge liegen lokal vor. Der [RSPduo](https://sdrplay.com/product/rspduo/) unterstützt **1 kHz bis 2 GHz** an beiden SMA-Eingängen und **1 kHz bis 30 MHz** am High-Z-Eingang. Für RTL-SDR liegt die obere Abstimmgrenze in OpenSDR bei **1766 MHz**. Bei KiwiSDR gilt zusätzlich der vom Empfänger angegebene Frequenzbereich. Die vollständigen HAM-Daten bleiben im Katalog für eine spätere Erweiterung des Empfängerbereichs enthalten. Web RTL-SDR 3.0.7 stellt über die öffentliche `RtlDevice`-Schnittstelle keine tatsächlichen Modellgrenzen bereit; deshalb wird keine automatische Stick-Erkennung vorgetäuscht. Insbesondere tiefe Frequenzen benötigen einen geeigneten HF-Eingang, einen passenden Tuner oder Direct Sampling.

Im Fenster **Bandwahl / Senderliste** zeigt jede Zeile im Menü **Band** beim Überfahren die Bandgrenzen bis einschließlich 1.000 kHz in kHz und darüber in MHz. Die Bereichswahl öffnet das Menü mit den zugehörigen Bändern. Erst die Wahl eines Bands schaltet den Listenfilter **Spektrum** aus und übernimmt die Bandmitte, die Betriebsart mit ihrer Filterbreite und den passenden Zoom. Bei den USB-Kanälen im 60-m-Band gilt die hinterlegte Trägerfrequenz. Übersteigt das Band die Abtastrate, bleibt nur ein Ausschnitt sichtbar. Die voreingestellte analoge Betriebsart ist eine praktische Empfangsvorgabe, kein vollständiger Betriebsartenplan. Für DAB und DVB lässt sich anschließend der konkrete Kanal auswählen. Für TETRA, AIS und GNSS zeigt die Bandwahl den fehlenden Decoder an.

## Flugfunk und ADS-B

Das gemeinsame Band **Flugfunk → ADS-B** öffnet 1090 MHz. Senderliste und Radioskala zeigen pro ADS-B-Frequenz einen Kanal. Die beiden jeweils 2 MHz breiten Ausschnitte lassen den Zwischenraum frei. Mehrere Flugzeuge teilen sich jeweils einen Kanal. Die Spalte **Betriebsart** zeigt die Modulation. Beim Anklicken stellt OpenSDR die Betriebsart **ADS-B** ein und wertet die I/Q-Daten des gewählten Kanals aus.

| Frequenz | Verfahren | Modulation |
| --- | --- | --- |
| 1090 MHz | Mode S Extended Squitter (1090ES) | Pulspositionsmodulation (PPM) |
| 978 MHz | Universal Access Transceiver (UAT), USA | Frequenzumtastung mit kontinuierlicher Phase (CPFSK) |

Auf **1090 MHz** prüft OpenSDR die CRC der 112 Bit langen Meldungen (DF17 und direkte DF18 mit CF 0 oder 1). Für die globale Positionsbestimmung in der Luft braucht es ein gerades und ein ungerades CPR-Telegramm derselben Adresse im Abstand von höchstens zehn Sekunden. Am Boden sind bis zu 25 Sekunden möglich. Hier braucht es zusätzlich einen eingetragenen Locator mit einem Mittelpunkt im Umkreis von 45 Seemeilen. Auf **978 MHz** enthält der UAT-Downlink die Position direkt. Der Decoder prüft und korrigiert kurze und lange Blöcke mit Reed-Solomon.

Grundlagen und Beispieltelegramme finden sich in [The 1090 Megahertz Riddle](https://mode-s.org/1090mhz/content/ads-b/3-airborne-position.html), in [ICAO Annex 10, Band III, Kapitel 12](https://www.bazl.admin.ch/dam/en/sd-web/QQ3WlrAoWJRb/icao_annex_10_aeronauticaltelecommunicationsvolumeiii-communicat.pdf#page=225) und im [UAT Implementation Manual](https://www.icao.int/safety/acp/ACPWGF/ACP-WG-W-1/ACP-WGW01-WP09-UAT%20Imp%20Manual.pdf).

Das lokale [Betreiberverzeichnis](src/adsb/airlines.json) enthält ausschließlich eindeutige dreibuchstabige ICAO-Zuordnungen aus den verwendeten Quellen. Zu jedem ICAO-Kürzel speichert OpenSDR den Namen und, soweit bekannt, den IATA-Code und das Land des Betreibers. Das Land wird nur bei übereinstimmendem Kürzel und passendem Namen oder Alias übernommen. Die Zuordnung zu ISO-Ländercodes erfolgt über [airline-regions.json](scripts/airline-regions.json). Das Zulassungsland des Flugzeugs bleibt dabei unberücksichtigt. Die [FAA zur Flugkennung](https://www.faa.gov/air_traffic/publications/aim_html/chap4_section_5.html) und [EUROCONTROL zu abweichenden Rufzeichen](https://www.eurocontrol.int/archive_download/all/node/9248#page=41) erläutern die Grenzen der Zuordnung.

Die Tabelle lässt sich mit `python3 scripts/update-airlines.py airlines.cpp optd_airline_best_known_so_far.csv --date 2026-12-28` neu erzeugen. Verwendet wurden [SDRangel](https://github.com/f4exb/sdrangel/blob/master/sdrbase/util/airlines.cpp) (Git-Blob `1a3f3dd2f58368c582f986941173d61965a54703`) und [Open Travel Data](https://github.com/opentraveldata/opentraveldata/blob/master/opentraveldata/optd_airline_best_known_so_far.csv) (Git-Blob `1946152df3215ff740b9e3b1c71de4081026c7bc`). Änderungen und Lizenzen stehen in den [Quellenangaben](THIRD_PARTY_NOTICES.md).

Die 1030 MHz dienen der Transponderabfrage. ADS-B sendet selbstständig. Die Frequenzzuordnung und Modulation sind bei [EUROCONTROL zum 1030/1090-MHz-Band](https://www.eurocontrol.int/sites/default/files/2020-09/eurocontrol-guidelines-assessment-ground-based-surveillance-interrogations-ed-2-0.pdf#page=81), [EUROCONTROL zu Mode S](https://www.eurocontrol.int/sites/default/files/2019-05/24082009-lcis-c3-criteria-and-tests-v10.pdf#page=6), der [FAA zu ADS-B in den USA](https://www.faa.gov/Air_traffic/publications/aim_html/chap4_section_5.html) und [Garmin zu UAT](https://static.garmin.com/pumac/190-01499-10_03.pdf#page=15) beschrieben.

## 60 m Tropenband

Der Eintrag umfasst die [ITU-Rundfunkabschnitte](https://www.itu.int/en/ITU-R/terrestrial/broadcast/Pages/Bands.aspx) 4.750–4.995 und 5.005–5.060 kHz. Die Radioskala grenzt die dazwischenliegenden 10 kHz als Normalfrequenz- und Zeitzeichendienst ab. In diesem Fenster erscheinen bei der Bandwahl nur die belegten Zeitzeichenfrequenzen.

- 4.996 kHz – RWM Taldom mit getasteten Signalen, 5 kW. [Sendeablauf und Leistung](https://www.venghaus.eu/nautisch/Zeitzeichensender_RWM.pdf)
- 5.000 kHz – [BPM Pucheng](https://english.ntsc.cas.cn/research/facilities/202108/t20210811_277560.html) mit UTC und UT1 sowie [HLA Daejeon](https://www.kriss.re.kr/gallery.es?act=view&bid=0002&list_no=1475&mid=a10505000000) mit 2 kW nach KRISS. Für BPM fehlt eine eindeutige Leistungsangabe auf dieser Frequenz.
- 5.000 kHz – WWV bei Fort Collins und WWVH auf Kauai mit [je 10 kW](https://www.nist.gov/system/files/documents/2017/04/28/SP-432-NIST-Time-and-Frequency-Services-2012-02-13.pdf#page=39). Laut [NIST](https://www.nist.gov/pml/time-and-frequency-division/time-distribution/radio-station-wwv/nist-radio-broadcasts-frequently) sind die Zeitansagen an der männlichen bzw. weiblichen Stimme unterscheidbar.

## Piratensender

Der Bereich bündelt gemeldete Hörfrequenzen. Die Grenzen dienen zum Suchen und Zoomen. Sie sind keine offiziellen Frequenzzuteilungen. Der [Frequenzübersicht von HF Underground](https://wiki.hfunderground.com/index.php?title=List_of_Pirate_Radio_Frequencies) entstammen die europäischen Hörbereiche und sechs einzelne Beobachtungsfrequenzen ohne festen Programmnamen. Die Angaben sind historische Empfangsmeldungen. Eine aktuelle Aussendung ist damit nicht bestätigt.

| Auswahl | Frequenzen | Herkunft |
| --- | --- | --- |
| Mittelwelle | 1611–1800 kHz | Hörberichte auf 1611, 1620 und 1635 kHz |
| 46 m | 6200–6400 kHz | Hörberichte auf 6205, 6270 und 6290 kHz |
| 43 m | 6850–6990 kHz | Der Ausschnitt umfasst die im lokalen Sendeplan als Piratensender gekennzeichneten Meldungen um 6,9 MHz. |
| 9025 kHz | Einzelkanal mit 9 kHz Anzeigebreite | Presidential Pirate im lokalen Sendeplan |

Der Filter berücksichtigt nur die ausgewählten Hörfrequenzen und die als „Pirate“ oder „Pirates“ gekennzeichneten Sendungen. **Zeitplan** blendet Beobachtungen und unregelmäßige Sendungen aus. Ausgangspunkt für die Abstimmung ist AM. Bei einzelnen Sendern kann USB sinnvoll sein.

## Frequenzbänder

Die Bandgrenzen folgen der [ITU-Nomenklatur](https://www.itu.int/rec/R-REC-V.431/en). Die gemeinsame Grenze 30 kHz zählt zu VLF. LF umfasst Frequenzen über 30 bis einschließlich 300 kHz. Die weiteren Übersichten umfassen MF (300 kHz–3 MHz), VHF (30–300 MHz) und UHF (300 MHz–3 GHz). Für die Nennwellenlänge in Metern gilt näherungsweise 300 geteilt durch die Frequenz in MHz. Die Übersichten verwenden dieselben Einträge wie die einzelnen Dienste. Dadurch bleiben NDB auch unter Flugfunk, Langwellenprogramme unter Rundfunk und das 2200-m-Band unter Amateurfunk erreichbar.

Die gemeinsame Aufbereitung für Liste und Skala in `src/longwave.js` ergänzt den EiBi-Plan und behält die Zeitfenster einzelner Sendungen. EFR wird auf die von der PTB angegebenen Träger 129,1 / 135,6 / 139,0 kHz gesetzt. RBU wird auf ganze Hz gerundet. Die älteren Rufzeichen RJH66 und RJH99 sind als Suchbegriffe für RJH86 und RJH90 erhalten. Für die Standorte ohne verlässliche Koordinaten entfällt die Entfernungsangabe.

Die Spalte **Betriebsart** nennt den beim Anklicken gewählten Empfangsmodus. Die technische Sendeart steht in den Senderdetails. Als Empfangsart dient CW mit 250 Hz für schmale Träger, 500 Hz für viele MSK-Signale und 1 kHz für EFR. Die Impulsfolgen auf 100 kHz und der Langwellenrundfunk verwenden AM mit 10 kHz. Diese Filter dienen der Hörkontrolle. DGNSS, DCF77 und DDH47 haben eigene Decoder. Bekannte Sondersendungen und Teststandorte sind nur bei ausgeschaltetem Zeitplan zu sehen. Für Einträge ohne Sendeplan oder mit alternativen Frequenzen gibt es keine Live-Bestätigung.

Die maritime IALA-Tabelle lässt sich lokal mit `python3 scripts/update-dgnss.py /Pfad/zur/Tabelle.docx` aufbereiten. `src/dgnss-lf.json` enthält Frequenz in Hz, Land, Stationsname, Kennung, Bitrate, Breite, Länge und Teststatus. Der Import beschränkt sich auf LF, lässt abgeschaltete und geplante Stationen aus und kennzeichnet Testbetrieb. Die Quellen und bekannten Abschaltungen stehen in [den Quellenangaben](THIRD_PARTY_NOTICES.md).

## DGNSS

Nur die Einträge der DGNSS-Tabelle starten den RTCM-2-Decoder. Andere MSK-Sender behalten die CW-Hörkontrolle. Der Empfangsfilter ist 500 Hz breit. Der feste Hörton von 600 Hz entspricht der Trägermitte. Bei 100 bzw. 200 bit/s beträgt der MSK-Hub ±25 bzw. ±50 Hz.

Der Decoder prüft die Präambel 0x66, die sechs Paritätsbits jedes 30-Bit-Wortes einschließlich der Vorbits D29* und D30*, den Zeitzähler und die Telegrammlänge. Er zeigt GPS-Korrekturen (1, 9), GLONASS-Korrekturen (31, 34), kartesische Referenzkoordinaten (3, 32), Füllnachrichten (6, 34) und Text (16). Weitere Typen erscheinen mit Nummer und hexadezimalen Datenwörtern. PRC ist die Pseudostreckenkorrektur, RRC ihre Änderungsrate, UDRE die Fehlerklasse. Ein Warnwert sperrt beide Korrekturwerte des Satelliten in der Anzeige.

Grundlagen sind [ITU-R M.823-1, Anhang 1](https://www.itu.int/dms_pubrec/itu-r/rec/m/R-REC-M.823-1-199510-S%21%21PDF-E.pdf) und die Wortparität nach IS-GPS-200, Tabelle 20-XIV.

## NDB-Kennungen

Im NDB-Bereich von 100 bis 1.750 kHz sucht der Decoder in AM nach getasteten Tönen bei 400 ± 25 Hz und 1.020 ± 50 Hz. Der Audiofilter muss den jeweiligen Ton durchlassen. Bei Funkfeuern mit getastetem Träger lässt sich die Kennung in CW lesen.

Für die Zuordnung zählt die vollständige Kennung auf der eingestellten Trägerfrequenz. So gehört **LHR** im Verzeichnis auf **337 kHz** zu Lahr und auf **392 kHz** zu Lockhart River. Bei mehreren Treffern auf derselben Frequenz bleiben alle passenden Standorte sichtbar. Einstellige Kennungen erfordern eine Wiederholung. Eine unbekannte zwei- bis vierstellige Kennung erscheint in AM nach Wiederholung innerhalb von 35 Sekunden als **Unbestätigt**.

## DCF77

**DCF77 Mainflingen** sendet auf **77,5 kHz**. OpenSDR ordnet dem EiBi-Eintrag die Betriebsart **DCF77** zu. Der Decoder wertet die Amplitudenabsenkungen nach dem [Zeitcode der PTB](https://www.ptb.de/cms/fileadmin/internet/fachabteilungen/abteilung_4/4.4_zeit_und_frequenz/pdf/2009_Bauch_PTBM__DCF77.pdf) aus. Eine Absenkung von 100 ms steht für 0, eine von 200 ms für 1. In einer normalen Minute bleibt die Sekundenmarke bei Sekunde 59 aus.

## SSTV

Die Senderliste und die Radioskala beziehen die terrestrischen SSTV-Einträge aus `src/sstv/channels.js`. Die Frequenzen sind Anlaufstellen für den Empfang. Die Nutzung kann regional wechseln und andere Verfahren können dieselben Frequenzen belegen. Auf 14,233 MHz ist beispielsweise auch digitaler Bildfunk anzutreffen.

In der Radioskala und der Senderliste beginnt ein USB-Kanal an seiner Abstimmfrequenz und reicht 3 kHz nach oben. Bei LSB reicht er 3 kHz nach unten. FM liegt mittig im 15 kHz breiten Kanal. Ein Klick in den USB-Rahmen zwischen 14,227 und 14,230 MHz stimmt auf 14,227 MHz ab. Bei genau 14,230 MHz beginnt der nächste Kanal.

| Band | Abstimmfrequenzen in MHz | Empfang |
| --- | --- | --- |
| 80 m | 3,730 und 3,735 | LSB |
| 40 m | 7,033 | USB |
| 40 m | 7,165, 7,170 und 7,171 | LSB |
| 20 m | 14,227, 14,230 und 14,233 | USB |
| 15 m und 10 m | 21,340 und 28,680 | USB |
| 6 m | 50,680 und 50,950 | FM bzw. USB |
| 4 m | 70,230 und 70,300 | FM |
| 2 m | 144,500 und 144,8875 (PI1DFT) | FM |
| 2 m | 144,550 | USB |
| 70 cm | 430,950 und 432,500 | USB |
| 70 cm | 433,400 | FM |

Hinzu kommen die SSTV-Downlinks aus dem Satellitenverzeichnis, darunter **ISS auf 145,800 MHz FM** bei angekündigten Aktionen. Die Sprachkanäle der ISS bleiben separat wählbar. Bei freier Abstimmung gelten unter 10 MHz LSB, darüber bis unter 50 MHz USB und ab 50 MHz FM. Eingetragene Ausnahmen haben Vorrang.

Quellen für die Frequenzen sind das [SSTV-Handbuch, Kapitel 8](https://www.sstv-handbook.com/download/sstv_08.pdf), die [Übersicht von ON6NT bei der UBA](https://www.hac.uba.be/projects/sstv/SSTV_bronnen.pdf), das [SlowscanTV Information Centre](https://www.slowscantv.com/information/sstv-frequencies.php) und [ARISS zu 145,800 MHz und PD120](https://www.ariss.org/press-releases/ariss-news-release-no-25-39-ariss-sstv-event-scheduled-for-next-week). Kennungen, Zeilenzeiten und Farbübertragung folgen der [SSTV-Modusspezifikation des Dayton-Forums](https://www.classicsstv.com/downloads/daytonpaper.pdf).

Zur zeitlichen Ausrichtung der Bildzeilen siehe [SSTV-Handbuch, Kapitel 7.3](https://www.sstv-handbook.com/download/sstv_07.pdf). Die [QSSTV-Dokumentation](https://jbdubbs.github.io/QSSTV-Experimental/pages/configuration.html) beschreibt CW und FSK als mögliche Stationskennungen nach dem Bild. Die FSK-Auswertung folgt der [MMSSTV-FSKID-Spezifikation](https://www.slowscantv.com/information/mmsstv/fskid.php) mit 1900 und 2100 Hz, sechs Bit je Zeichen und XOR-Prüfsumme.

Die Bildendeerkennung prüft die [Abschlusstöne von MMSSTV](https://github.com/n5ac/mmsstv/blob/8060b5f1e9727b0052d74108081c6db7b26babad/Main.cpp#L6547-L6575) und den Beginn der [FSK-Kennung bei QSSTV](https://github.com/ON4QZ/QSSTV/blob/31c323ccb848bade1dbab0a96890073f7b9455ea/src/mainwidgets/txfunctions.cpp#L496-L517). Außerdem erkennt sie die Folge 2300/1200/2300/1200 Hz mit 300/10/100/30 ms sowie einen einzelnen 30-ms-Impuls bei 1200 Hz an der erwarteten Zeilengrenze. Voraussetzung sind bereits dekodierte Bildzeilen. Ein Signalabbruch allein gilt nicht als Bildende.

## FT4 und FT8

Die Senderliste und die Radioskala verwenden dieselben USB-Abstimmfrequenzen aus `src/ft8/modes.js`. Die Einträge sind Empfangshinweise. Die Auswahl der Bänder hängt vom Landesprofil ab. Auf 60 m teilen sich beide Verfahren 5,357 MHz. Alle FT4- und FT8-Einträge aktivieren die gemeinsame Taste **FT4 / FT8**. Beide Decoder laufen auf jeder eingestellten Frequenz parallel. Auf 80 m endet die Markierung für FT8 bei 3,575 MHz, damit die anschließende FT4-Markierung einzeln anwählbar bleibt. Die Empfangsbandbreite bleibt jeweils 3 kHz. Oberhalb der Abstimmgrenze des gewählten Empfängers dienen die Einträge nur als Verzeichnis.

- Kurzwelle bis UHF einschließlich regionaler Alternativen auf 2 m nach [PA8S](https://www.pa8s.nl/knowledge-base/frequencies-for-digital-modes) und [RSGB zu FT4 auf 160 m](https://www.rsgbcc.org/hf/information/ft4_tips_and_hints.pdf).
- 8 m, VHF, UHF und höhere Frequenzen nach [VERON zu 40 MHz](https://vhf-uhf.veron.nl/40-mhz-de-8m-band/), [VERON zur Betriebspraxis](https://vhf-uhf.veron.nl/frequenties/operating/) und [DARC zur VHF-UHF-Aktivität](https://www.darc.de/der-club/referate/conteste/ct-kalender/ukw-conteste/vhf-uhf-ft8-activity/).
- Die nordamerikanischen Richtwerte für FT8 auf 1,25 m und den Mikrowellenbändern stammen aus dem [Vorschlag von W4ZST, Seite 2](https://archive.microwaveupdate.org/conf2023/2023papers/EVHF/W4ZST-Proposal_for_passing_stations_to_other_bands_using_FT8.pdf#page=2). Sie können regional abweichen.

## Amateurfunk-Baken und DX-Cluster

Amateurfunk-Baken stehen direkt in den Frequenzbändern und der Radioskala. Der DX-Cluster öffnet mit „Alle Bänder“. Seine Bandauswahl umfasst auch in anderen Regionen übliche Frequenzen, etwa 222 MHz und 902 MHz. Die nationalen Bandpläne bleiben unverändert. „Spektrum“ schränkt die Liste auf den sichtbaren Bereich ein. Bei aktivem Umkreisfilter werden Baken auf VHF und UHF nach Entfernung zur Locatormitte gefiltert.

Im Bakenverzeichnis stehen 3.184 Frequenz- und Standortkombinationen aus zehn Verzeichnissen und vier weitere Einträge aus dem EiBi-Sendeplan. Der Locator dient als ungefähre Position. Ein fehlender Modulationseintrag bleibt in der Liste leer. Zum Abhören solcher Baken wird CW voreingestellt. Geplante und als abgeschaltet gekennzeichnete Datensätze werden nach Möglichkeit ausgesondert. Ein Eintrag belegt keinen aktuellen Betrieb.

Das [International Beacon Project](https://www.ncdxf.org/beacon/beaconschedule.html) verwendet einen UTC-Zyklus von 180 Sekunden mit zehn Sekunden pro Rufzeichen und Frequenz. Die Radioskala zeigt den jeweiligen Sendeplatz auf 14,100, 18,110, 21,150, 24,930 und 28,200 MHz. „OFF“ kennzeichnet von NCDXF beim letzten Datenabgleich als ausgefallen gemeldete Baken. Das Erklärungsfenster nennt den Stand der Meldung. Die Textsuche erfasst auch andere Sendeplätze. „IBP“ steht für den Zeitplan, „DX“ für eine aktuelle Fremdmeldung.

OpenSDR fragt den öffentlichen Cluster-Feed von [SpottedHam](https://www.spottedham.com/) ab, solange ein Amateurfunkband in der aktiven Radioskala sichtbar oder die DX-Liste geöffnet ist oder die DX-Ebene der Weltkarte angezeigt wird. Alle drei Ansichten verwenden denselben Abruf. Der Abruf übermittelt weder Suchbegriffe noch Locator oder eingestellte Frequenz. Der Anbieter erhält die IP-Adresse der Verbindung. Tabs derselben Website können über Web Locks und den lokalen Browserspeicher die letzten Meldungen und die Wartezeit teilen. Es wird kein API-Schlüssel benötigt. Die erste Antwort liefert höchstens 200 Spots. Weitere Abfragen überlappen sich um zwei Minuten. Die Liste zeigt pro Rufzeichen, Frequenz und Betriebsart die jüngste Meldung der letzten 15 Minuten. FT4- und FT8-Spots aktivieren beide Decoder im selben USB-Fenster.

## Weltweite Senderlisten

Die folgenden Angaben gelten für den Stand vom 22. Dezember 2026. [Datenquellen und Aktualisierung](THIRD_PARTY_NOTICES.md#weltweite-senderlisten-und-wspr) sind in den Quellenangaben dokumentiert.

- **Flugfunk** umfasst 27.594 Frequenz- und Dienstzuordnungen für 10.824 Flugplätze sowie 10.394 NDB- und VOR-Funkfeuer einschließlich Kombinationsanlagen. Der weltweite Bestand ersetzt die bisherigen europäischen Flugfunkzeilen in der Anzeige. Die Suche findet zum Beispiel `EDTF`, `KJFK TWR` oder `LHR NDB`. Für 8,33-kHz-Kanäle steht im Erklärungsfenster zusätzlich die Kanalbezeichnung. Abgestimmt wird die Trägerfrequenz.
- **Satelliten** umfasst 1.689 Downlinks von 1.026 Satelliten. Die Suche unterstützt Namen, Modulationsarten und NORAD-Nummern. Die Frequenzen sind nominell. Sichtbarkeit, Überflugzeiten und Dopplerverschiebung werden nicht berechnet.
- **Rundfunk** ergänzt Schweizer UKW-, DAB+- und DVB-T-Standorte sowie NOAA Weather Radio auf sieben Kanälen zwischen 162,400 und 162,550 MHz. Der Suchbegriff `KWO35` findet beispielsweise den Standort am Empire State Building.
- **DRM** enthält 34 bestätigte Kurzwellen-Sendezeiten vom 25. Oktober 2026 bis 27. März 2027 und 35 indische Mittelwelleneinträge. Der Aoki-Abgleich erweitert die Kurzwelle um 69 Frequenzen. Senderliste und Radioskala aktivieren [DRM](README.md#drm) auch für digitale HFCC-Einträge und die bei EiBi mit DIGITAL gekennzeichneten Sendezeiten. Analoge Ausstrahlungen auf derselben Frequenz bleiben getrennt wählbar.
- **Wetterfax** fasst das Radiofaxverzeichnis mit den eindeutig zugeordneten Fax-Sendezeiten aus EiBi zusammen. Die Suche findet sie unter **WFAX**, **WEFAX**, **Wetterfax**, **Weatherfax** und **Radiofax**. Die meisten Sender stehen im Band **HF**, einer unter **Langwelle (LF)**. Der Klick auf einen Eintrag aktiviert den [WFAX-Decoder](README.md#wfax). Die USB-Abstimmung liegt 1,9 kHz unter der im Erklärungsfenster angegebenen Mittenfrequenz. Das Erklärungsfenster zeigt die laut Plan laufende Wetterkarte und den nächsten Bildstart in UTC. Wo kein Kartenplan vorliegt, gelten die bekannten Betriebsfenster des Senders. Für Satellitentelemetrie ist kein eigener Decoder enthalten.

Die [NOAA](https://www.weather.gov/marine/faq) beschreibt die USB-Abstimmung auf 1.900 Hz Audiomitte. Für den [DWD in Pinneberg](https://www.dwd.de/EN/specialusers/shipping/broadcast_en/broadcast_fax_052023_summer.pdf?__blob=publicationFile&v=3) liegen Schwarz- und Weißton jeweils 425 Hz neben der Bildmitte, bei den meisten anderen Sendern 400 Hz. Die Skala markiert den 3 kHz breiten Kanal um die Bildmitte. Der WFAX-Standardfilter deckt denselben Bereich ab. Die Abstimmfrequenz bleibt unabhängig vom Zoom erhalten.

| Rufzeichen | USB-Abstimmung | Bildmitte |
| --- | ---: | ---: |
| UGS (Pevek) | 146,1 kHz | 148,0 kHz |
| UGC (Sankt Petersburg) | 2,6381 MHz | 2,6400 MHz |
| DDH3 | 3,8531 MHz | 3,8550 MHz |
| DDK3 | 7,8781 MHz | 7,8800 MHz |
| DDK6 | 13,8806 MHz | 13,8825 MHz |

Die Tests für Startsignal, Zeilentakt und Bildende in `test/wfax.test.js` arbeiten mit synthetischen Signalen. Die unabhängigen [Northwood-Mitschnitte mit Start- und Endsignal](https://sigidwiki.com/wiki/HF_FAX) dienen zum Gegencheck und sind nicht Bestandteil von OpenSDR.

Auf stark belegten Flugfunk-, Funkfeuer- und NOAA-Kanälen berücksichtigt die Skala ohne Textsuche höchstens zwölf Namen je Träger. Bei bekanntem Locator haben die nächstgelegenen Standorte Vorrang. Die Senderliste und die Textsuche erfassen alle passenden Einträge.

## APRS

Die 17 Einträge sind Aktivitätsfrequenzen. Auf Kurzwelle ist die **Abstimmfrequenz** angegeben. Die beiden Töne liegen bei USB 1600 und 1800 Hz darüber und bei LSB entsprechend darunter.

| Band / Gebiet | MHz | Empfang |
|---|---:|---|
| 40 m | 7,0326 | USB · 300 Bd |
| 30 m | 10,1476 | USB · 300 Bd |
| 20 m | 14,103 | LSB · 300 Bd |
| 17 m | 18,102 | LSB · 300 Bd |
| 15 m | 21,117 | LSB · 300 Bd |
| 10 m | 29,250 | FM · 1200 Bd |
| 2 m · Nordamerika, Teile Südamerikas und Südostasiens | 144,390 | FM · 1200 Bd |
| 2 m · Neuseeland | 144,575 | FM · 1200 Bd |
| 2 m · Südkorea | 144,620 | FM · 1200 Bd |
| 2 m · China, Taiwan, Hongkong | 144,640 | FM · 1200 Bd |
| 2 m · Japan | 144,660 | FM · 1200 Bd |
| 2 m · Europa, Südafrika | 144,800 | FM · 1200 Bd |
| 2 m · Argentinien, Uruguay, Paraguay, Panama | 144,930 | FM · 1200 Bd |
| 2 m · Australien | 145,175 | FM · 1200 Bd |
| 2 m · Brasilien | 145,570 | FM · 1200 Bd |
| 2 m · ISS und weitere Satelliten | 145,825 | FM · 1200 Bd |
| 70 cm · Deutschland | 432,500 | FM · 1200 Bd |

Satelliteneinträge mit APRS und 1200-Baud-AFSK im [SatNOGS-Verzeichnis](THIRD_PARTY_NOTICES.md) wählen den Decoder ebenfalls. Ein Eintrag beschreibt die vorgesehene Nutzung. Der tatsächliche Empfang hängt von Aktivität, Standort und bei Satelliten auch vom Überflug ab.

## STANAG 4285

Die 83 Einträge in `src/stanag/channels.js` nennen Abstimmfrequenzen in kHz, Rufzeichen oder Netz, Standort, Seitenband und das dokumentierte Datenformat. Der 3,3 kHz breite Kanal liegt bei USB oberhalb und bei LSB unterhalb der Abstimmfrequenz. Der Tonträger liegt jeweils bei 1.800 Hz im Audio. Die Suche nach **STANAG CTA LSB** findet etwa die portugiesischen LSB-Kanäle.

Aufgenommen sind Frequenzen mit veröffentlichten Klartextempfängen, etwa Testschleifen, Verfügbarkeitsmeldungen (CARB) und nautische Warnungen. Einige Beobachtungen liegen Jahre zurück. Belegung, Textformat und Datenrate können wechseln. Ein Eintrag bestätigt weder gegenwärtige Aktivität noch durchgehend unverschlüsselten Betrieb. Für diese Kanäle liegt kein vollständiger weltweiter Sendeplan vor.

- Das französische Netz mit den vier 5E1-Kanälen von FUJ ist bei [Priyom](https://priyom.org/military-stations/france/navy) beschrieben. Zum Zeichenabstand bei FUE siehe [Antonio, I56578](https://i56578-swl.blogspot.com/2018/02/french-navy-fue-stanag-4285.html).
- Angaben zu ITA2 und CARB stammen aus [Nils Schiffhauers Empfangsnotizen](https://www.udxf.nl/Some-Notes-on-STANAG4285.pdf), [Ary Boenders CARB-Übersicht](https://www.udxf.nl/CARB.pdf) und [Formatbeispielen von I56578](https://i56578-swl.blogspot.com/2018/02/carb-data-formats-in-cta-idr-nss-pbb.html).
- Weitere Empfangsbelege liefern die [UDXF-Frequenzliste](https://www.pd8rsp.nl/UDXF-FrequencyList.pdf), [Radio Monitoring](https://radiomonitoring.wordpress.com/2026/01/02/2025-logs/), [HF Underground](https://www.hfunderground.com/board/index.php?topic=53286.0), [The Spectrum Monitor, März 2017](https://www.thespectrummonitor.com/March2017Final.pdf) und [April 2017](https://www.thespectrummonitor.com/April2017.pdf) sowie [ein archivierter Empfangsbericht, S. 43](https://manuals.plus/m/713fb19d74fd60c31de3bb4560bc09addce3c3c0982f4a806da94b24c06133f4.pdf).

## NAVTEX

Stand 29. Dezember 2026. **See- und Binnenfunk → NAVTEX** umfasst 269 Kombinationen aus Standort, Kanal und Stationskennung B1 in 62 Ländern und Gebieten. Die Bandwahl öffnet 518 kHz. Die fünf Kanäle sind getrennte Frequenzfenster.

| Frequenz | Einträge |
| --- | ---: |
| 424 kHz | 5 |
| 486 kHz | 7 |
| 490 kHz | 82 |
| 518 kHz | 162 |
| 4.209,5 kHz | 13 |

In `src/navtex/stations.json` stehen je Zeile Frequenz in kHz, B1, Rufzeichen, Standort, Ländercode, NAVAREA, Breite, Länge, Sprachen und UTC-Startzeiten (HHMM). Die optionale letzte Spalte kennzeichnet Testbetrieb (`test`, 21 Einträge), unbestätigten Betrieb bzw. Plan (`?`, 17 Einträge) oder die Saison (MMTT–MMTT, einschließlich Endtag). Die [Quellen](THIRD_PARTY_NOTICES.md#weltweite-senderlisten-und-wspr) umfassen die ITU-Liste IV, internationale Empfangsverzeichnisse und nationale Veröffentlichungen. Betreiberangaben haben bei Abweichungen Vorrang. Kurzfristige Ausfälle und Planänderungen werden nicht live abgefragt.

**Zeitplan** berücksichtigt die hinterlegten Starts und die Saison. Das angezeigte Zeitfenster beträgt zehn Minuten, auf 424 kHz siebzehn Minuten. Die tatsächliche Sendedauer kann kürzer sein. Der Zeitfilter beeinflusst ausschließlich die Auswahl der Sender. Die Meldungskennung allein erlaubt keine eindeutige weltweite Ortszuordnung. Die in EiBi als NAVTEX bezeichneten HF-SITOR-Aussendungen laufen mit demselben Decoder und ihren eigenen Zeiten außerhalb der fünf Kanäle.

`node --test test/navtex.test.js` prüft unter anderem die Zeichenfolge, Fehlerkorrektur, Synchronisation, I/Q-Verarbeitung und den Zeitfilter. Zum unabhängigen Gegencheck dienten zwei [518-kHz-Aufnahmen](https://fractaldoctor.github.io/PhosphorTEX/tests.html) mit fünf und neun Meldungen. Die Tonmitten wurden vor der Auswertung um 750 bzw. 695 Hz auf rund 1700 Hz verschoben und die Signale auf 12 kHz abgetastet. Alle 14 Meldungsanfänge und -enden wurden erkannt. Die Aufnahmen werden nicht mitgeliefert.

## WSPR-Empfangswege

In **Einstellungen → Weltkarte…** ist WSPR zunächst ausgeschaltet. Orange Linien verbinden gemeldete Sende- und Empfangsorte als Großkreise. Helle Punkte markieren die Empfänger. Beim Überfahren erscheinen Rufzeichen, Locator, UTC, Frequenz, Signal-Rausch-Abstand und Entfernung. Die Linien veranschaulichen Empfangsmeldungen und bilden keinen gemessenen Strahlverlauf ab.

Bei sichtbarer Karte und aktivem Schalter werden im Abstand von fünf Minuten bis zu 120 unterschiedliche Locator-Paare aus den letzten 15 Minuten abgerufen. Der externe Dienst erhält die IP-Adresse der Verbindung. Eigener Locator, Suchbegriff und eingestellte Frequenz bleiben lokal.

## Radioskala im Signal-Wasserfall

Stand der Zusammenstellung 15. Dezember 2026. **Einstellungen → Radioskala** schaltet die Anzeige. Die Rahmen, Verbindungslinien und Bandgrenzen folgen der HF-Achse beim Abstimmen, Verschieben und Zoomen. Unten bleiben die Zeilen für Band und Betriebsart sowie eine Leerzeile reserviert. Darüber stehen die Signalrahmen mit den zugehörigen Namen. Ein Klick auf den Rahmen oder den Namen übernimmt die zugehörige Frequenz und Betriebsart unabhängig von der gewählten Schrittweite. FT8 stimmt in USB auf den unteren Rand des markierten Fensters ab. Das Ziehen verschiebt den Ausschnitt wie im übrigen Wasserfall. Die kleinen Pfeile an den Bandenden kennzeichnen Fortsetzungen außerhalb des Ausschnitts.

Bandwahl und Skala verwenden pro Profil dieselben Bandgrenzen. Die BOS-Bandrahmen schließen auch Lücken zwischen den Kanalblöcken ein. Nur die einzelnen Kanalrahmen kennzeichnen die hinterlegten Kanäle. Der DAB-Bereich umfasst das Empfängerraster 5A bis 13F. Daraus folgt keine Aussage zur örtlichen Belegung.

Ein Rahmen zeigt eine Sollfrequenz mit typischer Kanalbreite. Die Skala misst keine Signalbreite und identifiziert keine unbekannten Sender. Die türkise Markierung folgt der Abstimmung. Ein dekodierter RDS-Name oder DAB-Ensemblename hat auf der eingestellten Frequenz Vorrang. Überlappende Belegungen stehen je nach Platz in bis zu drei Zeilen übereinander. Bei gleicher Mittenfrequenz gibt es einen Rahmen mit kommagetrennten Namen. Der Rahmen wählt den vorrangigen Eintrag, ein Klick auf einen einzelnen Namen dessen eigenes Abstimmziel. Die Namen stehen bei Bedarf in mehreren Zeilen. Die Skala prüft für jede Gruppe beide Reihenfolgen und beide Seiten der Beschriftung, damit möglichst wenige Namen eine Verbindungslinie verdecken. Über dem Namen oder Rahmen eines nicht gewählten Senders hebt die Maus auch die zugehörige Linie hervor. Der Rahmen zeigt die Senderhinweise aller Treffer, der einzelne Name die Daten des zugehörigen Senders. Bei engem Raster bleiben auch Rahmen ohne Beschriftung anklickbar. Ein größerer Zoom trennt benachbarte Kanäle. Bei gleicher Frequenz hilft die Suche unter **Bandwahl → Skala**, etwa nach `EDDF`, `München` oder `Iffezheim`.

Der Bandplan folgt automatisch dem Land des gewählten KiwiSDR, sofern dessen Koordinaten zu einem unterstützten Länderprofil führen. Andernfalls bestimmt die gesamte Fläche unter **Einstellungen → Locator** die Ortsdaten. Im Grenzfeld JN37SV berücksichtigt die Skala Deutschland und Frankreich. Eine Grenze, die nur die Kante berührt, zählt nicht. Grenzverläufe und Küsten sind vereinfacht, besonders kleine Felder können abweichen. Die Frequenzraster und die Bandwahl verwenden weiterhin ein Grundprofil, bei mehreren Treffern Deutschland, falls enthalten, sonst das erste Land nach ISO-Kürzel. Die Auswahl sagt nichts über die tatsächliche Empfangsreichweite aus.

Ein leeres Feld verwendet die Region der Browsersprache, etwa Österreich bei `de-AT`. Ohne Ländercode dient die Sprache als Näherung. Ohne passendes Land im Locatorfeld gilt ebenfalls die Browserregion. Ein Fragezeichen kennzeichnet eine ungültige Eingabe. OpenSDR fragt keinen Gerätestandort ab. Die Senderliste bleibt unabhängig vom Skalenfilter und vom sichtbaren Frequenzbereich durchsuchbar. Sie enthält neben EiBi und OnAir auch lokale Kanäle, Favoriten, UKW-Sender, Flugplätze und Schleusen. Die Flugplatzsuche akzeptiert die Kennung, den Ort, die Kanalbezeichnung und die Trägerfrequenz. OpenSDR lädt das passende Zusatzpaket beim Öffnen der Senderliste oder bei einem passenden Skalenausschnitt. Die portable KiwiSDR-Datei enthält das Paket bereits. Das Paket kommt aus derselben Installation. Suchtext und Empfangsfrequenz werden dabei nicht übertragen.

### Umkreis um den Locator

**Einstellungen → Umkreis (km)** legt den Radius für VHF und UHF fest. Ein positiver Wert und ein gültiger Locator ermöglichen den Schalter **Umkreis** in der Senderliste. Die Auswahl gilt auch für die Radioskala. Die Luftlinie wird von der Feldmitte zum Senderstandort bzw. zum Bezugspunkt des Flugplatzes berechnet. Der Vergleich nutzt die ungerundete Entfernung. Die Anzeige rundet auf ganze Kilometer. Ein leeres Feld oder 0 deaktiviert die Begrenzung.

Der Kreis umfasst auch Nachbarländer außerhalb des Locatorfeldes. Die übrigen Bänder und die separate Favoritenleiste bleiben unverändert.

- Die weltweiten Flugfunkzeilen enthalten Koordinaten von [OurAirports](https://ourairports.com/data/). Sie beziehen sich auf den Flugplatz. Die tatsächliche Funkanlage kann abweichend platziert sein.
- 4.719 UKW-Einträge enthalten Standortkoordinaten aus den [UKW-Tabellen](THIRD_PARTY_NOTICES.md#ukw-tabellen). Davon entfallen 2.748 auf Deutschland, 1.459 auf Österreich, 443 auf die Schweiz, 45 auf Luxemburg und 24 auf Frankreich (Mulhouse und Mont Pilat). Einträge ohne Koordinaten bleiben im gewählten Länderprofil auch bei aktivem Umkreis sichtbar.
- Bei gleicher Frequenz und gleichem Standort werden bekannte Namensvarianten eines Programms zusammengefasst. Beispielsweise ergänzte die ausführliche deutsche UKW-Tabelle die bisherige Angabe SWR3 am Blauen um eine Regionalbezeichnung. Angezeigt wird der Kurzname. Gleichnamige Sender an unterschiedlichen Standorten sowie unterschiedliche Programme am selben Standort bleiben getrennt.

### Amateurfunk-Relais

OpenSDR enthält 18.554 Einträge in 53 Ländern und Gebieten, davon 1.571 in Deutschland. Der [HearHam-Export](https://hearham.com/repeaters) vom 20. Dezember 2026 lieferte 17.075 Ausgaben, davon 504 in Deutschland. Die [16 Landeslisten von afu.tools](https://afu.tools/relais) vom 19. bis 21. Dezember 2026 ergänzen 1.068 deutsche Einträge. Quellen sind [repeatermap.de](https://repeatermap.de/), [FM-Funknetz](https://fm-funknetz.de/) und für einzelne Standorte die [HamnetDB](https://hamnetdb.net/) über afu.tools. Der lokale Auszug in `scripts/afu-repeaters.json` enthält nur technische Empfangsdaten und Ortsangaben.

Bei **4.434 Einträgen** (davon 573 in Deutschland) enthält die Betriebsartenangabe DMR. Die Wahl der Ausgabe in Senderliste oder Radioskala aktiviert dann den DMR-Decoder mit 12,5 kHz Filterbreite. Relais mit mehreren Betriebsarten bleiben jeweils ein Eintrag. Das Erklärungsfenster nennt auch die weiteren Betriebsarten. Für eine analoge Aussendung lässt sich manuell NFM wählen.

Bei **12.038 Ausgaben** sind Eingabefrequenzen hinterlegt, davon **1.512 in Deutschland**. In Senderliste und Radioskala stehen sie in der letzten Zeile des Erklärungsfensters. Ein Rechtsklick auf das Relais in der Senderliste bietet jede Eingabe einzeln an. **Plus auf dem Ziffernblock** wechselt zwischen der Ausgabe und der zuletzt gewählten Eingabe. Ohne vorherige Auswahl gilt die erste Eingabe. Die Zuordnung bleibt auch beim Wechsel des Empfangsbands bestehen.

Bei **8.491 Einträgen mit FM** ist die Öffnung für mindestens eine Eingabe bekannt. Das Erklärungsfenster nennt den Rufton oder die CTCSS-Frequenz am Ende der Frequenzzeile. Beispiele aus der Region sind **-7.6 MHz : 431.575 MHz · CTCSS 100 Hz** bei DB0DB und **-0.6 MHz : 145.025 MHz · 1750 Hz oder CTCSS 67 Hz** bei F1ZDG. Bei unterschiedlichen Verfahren steht jede Eingabe mit der zugehörigen Öffnung in einer eigenen Zeile. „Träger“ bezeichnet die Öffnung durch das anliegende Signal. Die erforderliche Sendedauer kann variieren. Die Anzeige dient der Information beim Empfang.

Für 427 deutsche, 192 französische und 115 Schweizer Einträge wurden die [Landeslisten von afu.tools](https://afu.tools/relais), [REF](https://www.r-e-f.org/index.php?id=1279&option=com_content&view=article), [USKA über HB9HIT](https://hb9hit.com/relay/en) und Angaben der Betreiber abgeglichen. Der Abgleich mit [IK2ANE](https://www.ik2ane.it/pontipdf.pdf) vom 13. Dezember 2026 lieferte für 306 italienische Ausgaben 307 fehlende Eingaben samt Öffnung. Standort, Rufzeichen und Ausgabefrequenz mussten übereinstimmen.

Der [lokale Auszug](scripts/repeater-access.json) enthält je Zeile Land, Ausgabe, Rufzeichen, Eingabe, Öffnungsarten, Quellenkürzel und bei Bedarf den Locator für den jeweiligen Standort. Der Import ordnet die Verfahren in `meta.access` der absoluten Eingabefrequenz in Hz zu. Weitere Standorte behalten ihre eigenen Angaben. Für ergänzende HearHam-Daten wird nur der Sendeton aus `encode` bei passendem FM-Frequenzpaar verwendet. `decode` betrifft den Empfang. Widersprüchliche Tonangaben, digitale Kennungen und leere Felder begründen keine Annahme über die Öffnung. Eine fehlende Angabe bedeutet daher nicht, dass ein Relais ohne Ton öffnet.

Der Import speichert Eingaben als absolute Hz-Werte in `meta.inputs`. Bei afu.tools ist `rx_mhz` die Ausgabe und `tx_mhz` die Eingabe aus Sicht des Funkgeräts. Bei HearHam gilt `frequency + offset` mit vorzeichenbehafteter Ablage in Hz. Die lokale Liste wurde mit einem [HearHam-Auszug vom November 2026](https://github.com/vyntric-hq/Offset/blob/469171bc201f44f22239b1714482b3f8a6bb51cc/app/src/main/assets/repeaters/hearham.json.gz) abgeglichen. Fehlende Angaben bleiben leer.

- Die gekoppelten Eingaben von [DM0DOS](https://www.amateurfunk-osnabrueck.de/stationen/dm0dos/fm-10m-70cm) und [DF0MOT](https://www.dl3ftz.de/relais/df0mot/) gelten für die jeweils genannten FM-Ausgaben. Zur 10-m-Ausgabe von [DB0BLO](https://www.funkzentrum.de/2025/mai-2025-archiv/22805-neues-vom-10m-fm-relais-db0blo.html) gehört zusätzlich die Eingabe auf 432,525 MHz.
- Für deutsche DMR-Relais ohne Eingabewert ergänzen [DO1JG, BrandMeister Deutschland, August 2026](https://www.spacesupport.de/digitalfunk/dmr-dmr/deutsche-brandmeister-repeater/?pdf=1288) und [DJ1WHV, Juli 2020](https://www.dj1whv.de/pdf/dvrdl.pdf) einzelne Frequenzpaare. Bei den älteren Daten wurde zusätzlich der Standort verglichen. Aktuelle direkte Frequenzangaben der Importquellen haben Vorrang.

Der [Einzelabgleich vom 21. Dezember 2026](scripts/repeater-review.json) dokumentiert die Quellen pro Rufzeichen, Land und Ausgabe. Zu den 120 deutschen Einträgen mit bislang fehlender DMR-Eingabe gehören folgende Gruppen.

- **18 DMR-Paare** und **23 historische DMR-Paare** mit belegtem Versatz oder direkter Eingabe. Die Kennzeichnung als historisch umfasst auch Testbetrieb und ehemalige Standorte.
- **18 Frequenzpaare anderer Betriebsarten** werden mit der jeweils belegten Betriebsart geführt. Planung und Betriebspause sind gesondert gekennzeichnet.
- **39 unbestätigte Hinweise** sind als absolute Hz in `meta.suggestedInput` gespeichert. Der Betrag der Ablage stammt allein aus HearHam. Diese Frequenzen zählen nicht zu den 12.038 Ausgaben mit hinterlegten Eingaben. Sie lassen sich zuerst im Rechtsklickmenü wählen, danach auch mit Plus auf dem Ziffernblock.
- **3 Simplexzugänge** und **17 ungeklärte Zuordnungen** bleiben ohne getrennte Eingabe. Von den ursprünglich 19 Prüffällen ließ sich bei DB0RAB die vertauschte Zeile mit der bestehenden Ausgabe 438,7125 MHz zusammenführen. Bei DB0SEN wurde der D-STAR-Kanal auf 439,54375 / 431,94375 MHz korrigiert. Der DMR-Kanal 438,525 / 430,925 MHz bleibt separat.

Für **F1ZBU** in Uxegney führt der [Réseau des Émetteurs Français](https://www.r-e-f.org/index.php?id=1279&option=com_content&view=article) DMR, D-STAR und C4FM gemeinsam auf 433,025 / 431,425 MHz. Der Eintrag gehört zu Frankreich.

#### Frankreich und Schweiz

Der [Abgleich vom 21. Dezember 2026](scripts/repeaters-fr-ch.json) verwendet die [Relaisliste des REF](https://www.r-e-f.org/index.php?id=1279&option=com_content&view=article) vom 29. November, die [USKA-Sprachrelais](https://uska.ch/en/radio-amateurs/list-of-repeaters-and-band-plans/hb-voice-repeater-list/) im [Auszug von HB9HIT](https://hb9hit.com/relay/en) vom 5. Oktober, [SwissDMR](https://swissdmr.ch/wordpress/?page_id=2) und Angaben der Betreiber. Neue Ausgaben werden nur für Sprachrelais mit belegter Eingabe übernommen.

| Land | Geprüfte Lücken | Paar zugeordnet | Unbestätigt | Simplex | Ungeklärt | Ausgaben nach Abgleich | Davon mit Eingabe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frankreich | 249 | 225 | 20 | 2 | 2 | 741 | 716 |
| Schweiz | 86 | 81 | 3 | 1 | 1 | 248 | 243 |

Die ersten fünf Zahlen beziehen sich jeweils auf die alten Zeilen. Unter den 306 zugeordneten Paaren sind 28 außer Betrieb, 15 historisch und 3 geplant. Bei 92 bisherigen Einträgen wurden die Betriebsarten ergänzt oder korrigiert. 33 doppelte Zeilen wurden zusammengeführt und 445 zusätzliche Ausgaben aufgenommen. Die letzten beiden Spalten zählen jede Kombination aus Land, Rufzeichen und Ausgabe einmal. Zwölf weitere Schweizer Standorte mit gleichem Rufzeichen und Frequenzpaar erscheinen in der Senderliste separat. Der Umkreisfilter berücksichtigt jeden Standort einzeln.

- Bei F1ZDD in Dangolsheim gehören zu 430,2375 MHz die Eingaben 439,6375 MHz, 29,160 MHz und 50,520 MHz. Die Eingabe im selben Band steht zuerst. Bei [F1ZTK](https://www.aran59.fr/relais-f1ztk/) in Lille ist 430,550 MHz die Eingabe zu 439,950 MHz.
- [HB9DD](https://hb9dd.ch/ripetitori-hb9dd/) am Monte Generoso verwendet auf 439,4875 MHz eine Ablage von −7,5 MHz. Auf 1297,100 MHz hat die Betreiberangabe −27 MHz Vorrang vor den −24 MHz der Übersicht. Bei HB9DR auf 438,675 MHz gilt DMR für Rheineck und D-STAR für St. Gallen.
- F6ZBB auf 430,225 MHz, F1ZPN auf 430,430 MHz und HB9DD in Mendrisio auf 439,5125 MHz bleiben ohne zugeordnete Eingabe. Die gemeldeten Ablagen liegen außerhalb des Amateurfunkbands oder sind für den jeweiligen Kanal nicht hinreichend belegt.
- Im lokalen Auszug enthält jede Zeile unter `stations` Ausgabe in Hz, Rufzeichen, Ort, Locator, Betriebsarten, Eingaben in Hz, Status und Quellenkürzel. `sources` enthält die zugehörigen URLs. Für `unconfirmed` wird die einzige Frequenz ausschließlich als Hinweis übernommen. `corrections` enthält alte Ausgabe, altes Rufzeichen, korrigierte Ausgabe und bei Bedarf neues Rufzeichen und bisherigen Ort. Die Ortsprüfung schützt insbesondere die beiden Standorte auf 438,4375 MHz. Bei französischen Locatorangaben werden bis zu acht Stellen verwendet. SvxLink- und EchoLink-Zugänge werden mit ihrer Funkbetriebsart FM geführt.

#### Zuordnung der Relais

Beim Abgleich zählen Rufzeichen, Land und Ausgabefrequenz in Hz. Modul- und Bandkennungen bleiben als Suchbegriffe erhalten, wenn das Grundrufzeichen auf derselben Frequenz vorliegt. Mehrere Betriebsarten erscheinen zusammen. Getrennte Ausgaben bleiben erhalten. Simplexkanäle, ATV und Eingabefrequenzen werden nicht als zusätzliche Relais aufgenommen. Für die Plausibilitätsprüfung dienen unter anderem die [Rufzeichenreihen der ITU](https://www.itu.int/gladapp/Allocation/CallSigns). Ein Eintrag belegt weder den aktuellen Betriebszustand noch die Reichweite.

Genaue Standortdaten haben Vorrang vor Locator-Mittelpunkten. Liegt eine HearHam-Position mehr als 10 km vom Mittelpunkt eines mindestens sechsstelligen Vergleichslocators entfernt, wird für den Abgleich der Standort aus afu.tools verwendet. „≈“ kennzeichnet aus dem Locator abgeleitete Koordinaten. Umkreis, Peilung, Entfernung und Kartenlink verwenden dieselbe Position.

Betreiber und Quellen sind getrennt gespeichert. Ist der Ortsverband bekannt, steht er anstelle des Landes im Senderhinweis. Die Suche berücksichtigt beide Angaben. DB0ZF ist beim VFDB Z06 für 2 m, 70 cm und 23 cm verzeichnet. Für DB0FRG auf dem Schauinsland siehe auch den [Baden-Rundspruch 49/2024](https://www.darc.de/fileadmin/filemounts/distrikte/a/Badenrundspruch/Archiv/2024/BRS202449.pdf).

Bestätigte Korrekturen in `scripts/repeater-import.mjs` werden bei jeder Aktualisierung zuletzt angewandt.

- [DARC A47](https://www.a47.de/projekt-aus-db0ye-wir-db0db-439-175-mhz-statusbericht.htm) nennt DB0DB als Nachfolger von DB0YE auf 439,175 MHz. Das Relais befindet sich seit Mai 2026 auf dem [Aussichtsturm am Hochblauen](https://www.a47.de/db0db-ist-wieder-in-betrieb.htm). Der Suchalias gilt nur für diese Ausgabe.
- [VFDB Z06](https://z06.vfdb.org/reltab.html) und [DARC Freiburg A05](https://www.dk0fr.de/) ergänzen regionale Frequenzen. [DARC A34](https://www.ov-a34.de/sample-page/db0fb/) bestätigt den Feldberg sowie die Betriebsarten von [DB0WBD](https://www.ov-a34.de/sample-page/db0wbd/) und [DB0TIT](https://www.ov-a34.de/sample-page/db0tit/). Die [APRS-Angabe von DB0TN](https://aprs.fi/info/a/DB0TN) nennt FM und C4FM. Die [Bremer Funkfreunde](https://www.bremerfunkfreunde.de/Html/Tables/repeater-liste.html) bestätigen DM0RLB auf 438,7625 MHz.
- Einzelne Standorte lassen sich über die Rufzeichenseite von afu.tools prüfen, etwa [DB0DB](https://afu.tools/db0db), [DB0ZF](https://afu.tools/db0zf) und [DB0FB](https://afu.tools/db0fb).

Mit `npm run update:repeaters` im App-Ordner wird HearHam neu abgerufen und mit dem lokalen afu.tools-Auszug und den gespeicherten Abgleichen für Deutschland, Frankreich und die Schweiz kombiniert. Ist die Umgebungsvariable `AFU_TOOLS_API_KEY` gesetzt, aktualisiert das Skript auch den deutschen Auszug über die [JSON-API](https://afu.tools/api). Den Schlüssel nur im Importprozess bereitstellen. `npm run update:repeaters -- /Pfad/v1.json /Pfad/afu.json` verarbeitet lokale Exporte beider Anbieter. Die zweite Datei ist optional und enthält die vollständige JSON-Antwort einschließlich Quellenangabe. `npm run build` bindet das Ergebnis in die Browserdateien ein. Beim Empfang werden weder API-Zugang noch Netzverbindung zu den Verzeichnissen benötigt.

### Europäische Profile vom 16. Dezember 2026

Das Paket `public/radio-dial-eu.json` ergänzt Deutschland um 57 Länder und Gebiete einschließlich transkontinentaler Staaten. Die Anwendung lädt `assets/radio-dial-eu.js` bei Bedarf und liest nur die aktiven Länderprofile aus. Die portable KiwiSDR-Datei enthält beide Pakete.

Die folgenden Zahlen beziehen sich auf beide Pakete einschließlich Deutschland. Sie zählen Zuordnungen zu Frequenzen und Standorten. Ein Programm kann mehrfach vertreten sein.

- 9.665 UKW-Einträge in 57 Profilen. Die Listen kombinieren [regionale Wikipedia-Tabellen](THIRD_PARTY_NOTICES.md#ukw-tabellen), benannte [OnAir-Beobachtungen](https://github.com/adswill/OnAir-channels/tree/main/fm) und einzelne Frequenzangaben für ausgewählte Städte aus [Radiomap](https://radiomap.eu/), [Radio Van](https://mediainitiatives.am/en/radio-en/), [Bakı](https://tuningaradio.com/en/stations/azerbaijan/baku/), [Minsk](https://radio1.by/), [Tbilisi](https://1tv.ge/lang/en/news/frequency-of-georgian-radio-will-be-move-from-102-4-mhz-to-102-3-mhz-in-tbilisi/) und [Astana](https://izdatel.kz/media/radio/frequencies-astana/). Ortsangaben bezeichnen auch Beobachtungsorte. RDS-Kürzel können unvollständig sein.
- Die bisherigen 5.019 Flugfunkangaben in 53 regionalen Profilen stammen aus [OurAirports](https://ourairports.com/data/). Enthalten sind ausgewählte Platz-, Anflug- und Fluginformationsdienste mit gültigem 25- oder 8,33-kHz-Kanal im Bereich 118 bis unter 137 MHz. Keine Navigationsunterlage.
- Für DAB Band III liegen 540 Netz- und Frequenzzuordnungen in 19 Profilen mit 6.688 Programmnennungen vor. Bei DVB-T/T2 sind es 60 Zuordnungen in 14 Profilen mit 651 Programmnennungen. Die Namen stammen aus [OnAir](https://github.com/adswill/OnAir-channels), jeweils aus einer Beobachtung des Netzes auf dem Kanal. Der Beobachtungsort kann im Nachbarland des Senders liegen. Beim Anklicken wird auf das Ensemble bzw. die Kanalmitte abgestimmt. Eine Programmauswahl per Service-ID setzt den Live-Empfang voraus. Die Betriebsart DVB erkennt DVB-T und DVB-T2 automatisch.
- DAB Band III und UHF-Kanäle 21–48 bleiben auch ohne örtlichen Nachweis als Raster verfügbar. Ohne dokumentierte nationale Abweichungen gilt das Grundprofil der ITU-Region 1. Die Senderlisten sind unvollständig. Für Svalbard und Jan Mayen liegen Flugfunkdaten vor, aber keine benannte UKW-Belegung. Auch sonst sind die Daten regional unterschiedlich dicht. Veraltete Namen und weiterhin eingetragene ehemalige Belegungen sind möglich. Die deutschen Schleusen, BOS-Kanäle und CB-Kanäle 41–80 werden nicht auf andere Länder übertragen.

### Umfang und Quellen der Skala

- **CB-Funk** zeigt im Profil Deutschland die Kanäle 1–80, in den übrigen Profilen das Grundraster 1–40. Die deutschen Kanalmitten und Betriebsarten folgen den [Tabellen 1 und 2 der Verfügung 88/2026 der Bundesnetzagentur](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Allgemeinzuteilungen/_DL/MobilfunkDectWlanCBFunk/vfg88_2026.pdf?__blob=publicationFile&v=3). Bei Kanal 1–40 zeigt die Erklärung AM, FM und SSB (USB/LSB). Die Abstimmung wählt dort AM, bei Kanal 41–80 NFM. Andere Länderprofile behalten NFM als Empfangsvorgabe.
- **DVB-T/T2 Deutschland** zeigt das UHF-Raster der Kanäle 21–48 mit je 8 MHz Breite. Maßgeblich ist die [Verwaltungsvorschrift Rundfunk der Bundesnetzagentur](https://www.bundesnetzagentur.de/SharedDocs/Downloads/DE/Sachgebiete/Telekommunikation/Unternehmen_Institutionen/Frequenzen/Verwaltungsvorschriften/VV_RuFu.pdf?__blob=publicationFile#page=11). Kanal 38 ist als Teil des Rasters dargestellt. Die Anzeige beschreibt keine lokale Senderbelegung. Bei Teilansicht bleibt der sichtbare Kanalabschnitt anklickbar. Ein Klick stellt die Kanalmitte und die Betriebsart DVB für den Empfang von DVB-T oder DVB-T2 ein.
- **Kurzwelle** umfasst im deutschen Profil 15 Rundfunkabschnitte von 120 m bis 11 m einschließlich der beiden 60-m-Teilbereiche. Der lokale [EiBi-Plan](https://www.eibispace.de/) B26 enthält 8.970 Zeilen auf 1.962 Frequenzen einschließlich anderer Funkdienste. Mit **Zeitplan** prüfen Liste und Radioskala dieselbe UTC-Uhrzeit und denselben Wochentag. Auch bei überlappenden Sendungen erscheinen alle Sendezeiten eines Programms je Standort, Betriebsart und Frequenz gemeinsam im Erklärungsfenster. Die Standorttabelle aus Abschnitt D.IV des [EiBi-Verzeichnisses](https://www.eibispace.de/dx/README.TXT) kann mit `node scripts/eibi-sites.mjs` oder `node scripts/eibi-sites.mjs README.TXT` aktualisiert werden. Die Standortcodes unterscheiden Groß- und Kleinschreibung. Für ein Relais gilt der Standort nach dem Schrägstrich, z. B. `/D-n` für Nauen. Fehlt das Kürzel, wird nur ein ausdrücklich ohne Kürzel verzeichneter Standort verwendet. Die Genauigkeit richtet sich nach den veröffentlichten Koordinaten, die oft auf Bogenminuten gerundet sind. Saisonwechsel, einzelne Start- und Enddaten, Ausfälle, Zielgebiet und Ausbreitung können zu Abweichungen führen.
- **Senderdetails** lösen die ITU-Kennung des Programmlandes aus Spalte 4 auf. Bei Relais kann der Standort in einem anderen Land liegen. Die Sprache steht an der jeweiligen UTC-Sendezeit. Der letzte Hörbericht in eckigen Klammern und die Saisonkennung aus Feld 9 bleiben ausgeblendet. Der [HFCC-Abgleich](public/shortwave/README.md) ergänzt fehlende Leistungen, Standorte und Sendezeiten. Die geplante Leistung einer Sendung hat Vorrang vor der Nennleistung des Standorts. Angaben direkt im Sendernamen bleiben vorrangig. Die tatsächliche Leistung kann abweichen.
- **CW-Baken** erhalten eine 50 Hz breite Markierung. Die Radioskala ordnet dicht benachbarte Namen in Frequenzreihenfolge auf einer oder beiden Seiten der Gruppe an. Bei wenig Platz kann sie wiederholte Rufzeichen wie in **OK0EU Beacon D, M, U** zusammenfassen. Die einzelnen Namen bleiben anklickbar. So bleiben die [Einbuchstabenbaken](https://ominous-valve.com/mx.html) im Abstand von 100 Hz um 7039 kHz unterscheidbar. Auf 7039,4 kHz teilt sich die Bake M den Rahmen mit der [Pendelbake OK0EPB](https://www.hisvoice.cz/radiovy-koutek-majak-a-kyvadlo/). Die Rahmenbreite ist eine Zeichenhilfe. Der Empfangsfilter bleibt unabhängig davon einstellbar.
- **Amateurfunk** zeigt typische Nutzungen für Region 1 von 160 m bis 10 m sowie ausgewählte Bereiche auf 6 m, 2 m und 70 cm. CW, DIG, SSB und weitere Kurzzeichen vereinfachen überlappende Nutzungen. Ein FT8-Fenster bezeichnet den üblichen 3-kHz-Ausschnitt oberhalb der USB-Abstimmfrequenz. Es ist keine exklusive Zuweisung und kein einzelnes FT8-Signal. Andere Regionen erhalten nur ausgewählte FT8-Marken innerhalb der jeweiligen Bandgrenzen. Grundlagen sind der [IARU-KW-Bandplan](https://www.iaru-r1.org/wp-content/uploads/2021/06/hf_r1_bandplan.pdf), das [VHF-Handbuch](https://www.iaru-r1.org/wp-content/uploads/2024/11/VHF_Handbook_V10_02.pdf), DARC-Tabellen für [2 m](https://mods-ham.darc.de/05_Bandplaene/Bandplan-2m_Tabelle.htm) und [70 cm](https://mods-ham.darc.de/05_Bandplaene/Bandplan-70cm_Tabelle.htm) sowie [WSJT-X](https://wsjt.sourceforge.io/wsjtx-doc/wsjtx-main-2.7.0.pdf) und [FT8-Frequenzen](https://dl2rpn.darc.de/files/4_Wochen_FT8.pdf).
- **UKW Deutschland** kombiniert Beobachtungen aus [OnAir-channels](https://github.com/adswill/OnAir-channels) mit 2.827 Frequenz- und Standortangaben aus allen 16 Bundesländern. Quellen sind [DLF](https://www.deutschlandfunk.de/frequenzsuche), [BR](https://www.br.de/unternehmen/inhalt/technik/ukw-frequenzen100.html), [Bremen](https://www.bremische-landesmedienanstalt.de/medienaufsicht/radio/programmuebersicht-ukw), [hr](https://www.hr3.de/service/hr3-frequenzen-fuer-ganz-hessen-v1%2Cfrequenzen-110.html), [MDR](https://www.mdr.de/radio/frequenzen/frequenzen-mdr-jump-102.html), [NDR](https://www.ndr.de/kultur/service/frequenzen), [rbb](https://www.rbb-online.de/radio/frequenzen/), [SR](https://www.sr.de/sr/sr3/programm/frequenzen/sr3_frequenzen100.html), [SWR](https://www.swr3.de/empfang/index.html), [WDR](https://www1.wdr.de/unternehmen/der-wdr/empfang-technik/ukw-senderstandorte-100.html) und [Bandscan Rheinland-Pfalz/Saarland](https://www.bandscan.de/listen/rpsaar.php). Die Einträge sind eine Auswahl. Beobachtungsort und Senderstandort können voneinander abweichen. Unbenannte Beobachtungen stehen in der Erklärung und erhalten nur bei fehlendem Programmnamen eine eigene UKW-Beschriftung.
- Das bisherige Teilprofil **Flugfunk Deutschland** enthält 1.580 VHF-Einträge an 502 Plätzen. [OurAirports](https://ourairports.com/data/) stellt die Daten als Public Domain bereit. Offene Plätze einschließlich Hubschrauberlandeplätzen sowie weitere Dienste im Bereich 118 bis unter 137 MHz werden berücksichtigt. Die Skala rechnet die 8,33-kHz-Kanalbezeichnung nach dem [EUROCONTROL-Handbuch](https://www.eurocontrol.int/sites/default/files/publication/files/201707-8.33-vcs-user-handbook%201.1.pdf) in die tatsächliche Trägerfrequenz um. Beispielsweise liegt der Kanal 119.905 bei 119,900 MHz. Keine Navigations- oder Betriebsunterlage.
- **BOS Deutschland** zeigt analoge Kanalblöcke auf 8 m, 4 m, 2 m und 70 cm nach [VV BOS](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Firmennetze/BOS-Funk/VV_BOS.pdf?__blob=publicationFile&v=4). Die uneindeutigen Unterbandangaben 867–870 auf 8 m sind ausgespart. Die [Landesfeuerwehrschule Baden-Württemberg](https://www.lfs-bw.de/fileadmin/LFS-BW/themen/funk/fernmeldetaktik/dokumente/Fuehrungs_Fernmeldeskizze_ausfuellbar.pdf) nennt im 2-m-Band die Kanäle für Feuerwehr, Rettungsdienst, THW, Führung und Großschadenslagen. Die Zuordnung gilt nur für die dort genannte Bandseite. Die [Gebäudefunkrichtlinie der Feuerwehr Freiburg vom September 2017](https://www.bara-funk.de/images/Objektfunk/Downloads/Gebaeudefunk_Richtlinie_Freiburg_09-2017.pdf) nennt Kanal 46 und bei Bedarf zusätzlich 42. Das sind historische Planungsangaben. Andere Orte können dieselben Frequenzen verwenden. TETRA erscheint als Bereich ohne Entschlüsselung.
- **See- und Binnenfunk** zeigt ein vereinfachtes internationales UKW-Kanalraster mit getrennten Schiff- und Landfrequenzen bei Duplex, DSC und AIS. Regionale Kanalvarianten und Datenkanäle sind nur teilweise berücksichtigt. Das deutsche Paket ergänzt 205 Orts- und Kanalzuordnungen für Schleusen und Hebewerke einschließlich Grenzgewässern. Grundlagen sind die [Bundesnetzagentur](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Allgemeinzuteilungen/_DL/MobilfunkDectWlanCBFunk/vfg522023.pdf?__blob=publicationFile&v=1), das [Handbuch Binnenschifffahrtsfunk Deutschland vom 15.02.2025](https://www.yachtschule-meissen.de/images/Handbuch_BSF-Deutschland_2025-02-15.pdf) und die [Zentralkommission für die Rheinschifffahrt](https://www.ccr-zkr.org/files/documents/reglementRP/rp41de_pr_032026.pdf). Angaben vor einer betrieblichen Verwendung anhand aktueller amtlicher Unterlagen prüfen.

### Standorte im See- und Binnenfunk

Der Umkreisfilter bezieht sich bei Schiff und Land auf dieselbe Anlage. „≈“ markiert den Bezugspunkt an der Schleuse oder am Hebewerk. Ein Kanal allein erlaubt keine Bestimmung von Schiffsposition oder Antennenmast. Fehlt im Umkreis eine bekannte Anlage, bleibt der allgemeine Kanal ohne Ortsangabe erhalten.

- Die Anlagenpositionen und Gewässer basieren auf dem [Schleusenverzeichnis von Nautik-Trainer](https://nautik-trainer.de/schleusen/). Ergänzungen stammen aus [BoatView für Hanekenfähr](https://www.boatview.io/de/poi/19501/sperrschleuse-hanekenfaehr) und dem Eintrag zur [Schleuse Neukölln](https://de.wikipedia.org/wiki/Schleuse_Neukölln). Für Rhinau gilt die Position der EDF-Schleusen bei [NavShip](https://waterways.navship.org/infos/Rhine/), für Minden die [Weserschleuse](https://de.wikipedia.org/wiki/Weserschleuse_Minden).
- Für die Schleusenzufahrten an beiden Enden des Nord-Ostsee-Kanals gelten die Angaben der [Verkehrszentralen bei ELWIS](https://elwis.de/DE/Seeschifffahrt/Verkehrs-und-Sicherheitsmanagement/Verkehrszentralen/Verkehrszentralen-node). Bezugspunkte sind [Brunsbüttel](https://de.wikivoyage.org/wiki/Brunsbüttel) und [Kiel-Holtenau](https://de.wikivoyage.org/wiki/Nord-Ostsee-Kanal).
- Das [Hansestadt Bremische Hafenamt](https://www.hbh.bremen.de/sixcms/media.php/13/PORT-INFORMATION-GUIDE-Bremerhaven.pdf) nennt die drei Schleusenfunkstellen in [Bremerhaven](https://de.wikivoyage.org/wiki/Bremerhaven). [Niedersachsen Ports](https://www.nports.de/en/haefen/emden/hafenrundgang/historie/nesserlander-schleuse) nennt die [Nesserlander Schleuse](https://de.wikipedia.org/wiki/Nesserlander_Schleuse) in Emden.
- Die Senderliste zeigt den Empfangsmodus, die Details nennen die Sendeart. Für AIS gilt GMSK nach [ITU-R M.1371](https://www.itu.int/rec/R-REC-M.1371/en), für UKW-DSC auf Kanal 70 G2B. Für DSC bleibt NFM zur Hörkontrolle. Beide AIS-Einträge wählen die Betriebsart AIS und die gemeinsame Mittenfrequenz 162,000 MHz für 161,975 und 162,025 MHz.

### Standortkoordinaten

EiBi liefert Standortkennungen und Koordinaten mit unterschiedlicher Auflösung. Der Google-Maps-Link zentriert die Satellitenansicht auf dieselbe Position, die OpenSDR für Richtung und Entfernung verwendet. Eine Bogenminute entspricht in Nord-Süd-Richtung rund 1,85 km. Für auf Minuten gerundete KW-Angaben verwendet die Karte daher Zoom 14, sonst Zoom 17. Eine Anlage kann mehrere Antennen umfassen.

Für folgende Anlagen sind die Koordinaten der jeweiligen Standortartikel in Dezimalgrad übernommen. Die KW-Korrekturen bleiben beim erneuten Import des EiBi-Verzeichnisses erhalten.

| Standort | Quelle | Breite | Länge |
| --- | --- | ---: | ---: |
| Datteln, Europa 24 (`D-dt`) | [Sendeanlagen in Nordrhein-Westfalen](https://de.wikipedia.org/wiki/Liste_von_Sendeanlagen_in_Nordrhein-Westfalen) | 51,643333 | 7,330278 |
| Woofferton (`G-w`) | [Woofferton transmitting station](https://en.wikipedia.org/wiki/Woofferton_transmitting_station) | 52,3098 | −2,7204 |
| Yamata (`J-y`) | [八俣发射台](https://zh.wikipedia.org/wiki/%E5%85%AB%E4%BF%A3%E5%8F%91%E5%B0%84%E5%8F%B0) | 36,17222 | 139,825 |
| Blauen (UKW) | [Sender Blauen](https://de.wikipedia.org/wiki/Sender_Blauen) | 47,777806 | 7,701556 |
| Freiburg-Lehen (UKW) | [Sender Freiburg-Lehen](https://de.wikipedia.org/wiki/Sender_Freiburg-Lehen) | 48,013389 | 7,793667 |

### Datenpflege

`public/radio-dial-de.json` enthält UKW-Einträge als Frequenz in 100-kHz-Schritten und Name mit Ort. Flugfunkzeilen enthalten Kanalbezeichnung in kHz, Platzkennung, Ort und Dienst. Bei beiden Datentypen folgen, soweit bekannt, Breitengrad und Längengrad in Dezimalgrad. `locks` ordnet Kanalnummern den Ortsnamen zu. Zu jedem Namen enthält „lockSites“ Gewässer, Breite, Länge und Land. „coast“ enthält je Küstenanlage Kanal, Funknamen, Standort, Breite und Länge. `npm run build` erstellt daraus `assets/radio-dial-de.js` für die Web- und Offline-Fassung. Das Paket wird gemeinsam mit der Anwendung aktualisiert. Die Quellen der separaten Senderliste stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Regionen und Länderprofile

Das automatisch ermittelte Länderprofil legt die ITU-Region fest. Ohne unterstütztes Profil gilt der allgemeine Plan für Region 1.

| Profil | Enthaltene nationale Abweichungen im erreichbaren Empfangsbereich |
| --- | --- |
| Deutschland · Region 1 | Deutscher Ausgangskatalog, 6 m bis 52 MHz, BOS, Freenet, DAB und DVB-T2 |
| Österreich · Region 1 | 6 m bis 52 MHz, kein allgemeiner 4-m-Eintrag |
| Frankreich (europäisches Gebiet) · Region 1 | 160 m nur 1,81–1,85 MHz, 6 m bis 52 MHz, kein 4-m-Eintrag |
| Niederlande · Region 1 | 160 m nur 1,81–1,88 MHz, 6 m bis 52 MHz, 4 m 70–70,5 MHz |
| Schweiz · Region 1 | 6 m bis 52 MHz; 4 m in zwei getrennten Teilbereichen |
| Vereinigtes Königreich · Region 1 | Elf getrennte 60-m-Teilbereiche, 6 m bis 52 MHz, 23 cm bis 1325 MHz |
| USA · Region 2 | Region-2-Grenzen, 1,25 m und 33 cm; zusätzlich zum 60-m-Bereich vier USB-Kanäle mit korrekter Abstimmfrequenz |
| Kanada · Region 2 | 70 cm 430–450 MHz; 219–220 und 222–225 MHz, 220–222 MHz als Sonderbereich; 33 cm 902–928 MHz; vier 60-m-USB-Kanäle zusätzlich zu 5351,5–5366,5 kHz |
| Neuseeland · Region 3 | LF 130–190 kHz, 160 m 1,8–1,95 MHz, 80 m bis 3,9 MHz, 40 m bis 7,3 MHz; 26,95–27,3 MHz als Sonderbereich, 33 cm 915–928 MHz |
| Australien · Region 3 | 160 m bis 1,875 MHz, getrennte 80-m-Teilbereiche, 40 m bis 7,3 MHz, 70 cm bis 450 MHz; kein 60-m-Eintrag |

Die neuen Länderprofile ergänzen HAM-Empfangsbereiche bis 1766 MHz. Frankreich bezieht sich auf das europäische Gebiet, nicht auf Überseegebiete anderer ITU-Regionen. Österreichs befristeter Forschungsbereich 52–54 MHz wird nicht als allgemein verfügbarer Amateurfunkbereich geführt; 439,1–440 MHz bleibt für Empfang enthalten. Sonderbereiche in Kanada und Neuseeland sind ausdrücklich gekennzeichnet. Bei kanadischen 60-m-Kanälen wird wie bei den USA 1,5 kHz unter der Kanalmitte in USB abgestimmt.

Regionale Unterschiede betreffen unter anderem 160/80/40/6/2 m und 70 cm sowie LW, MW, UKW und einzelne KW-Rundfunkbänder. Nationale Leistungsvorgaben und Lizenzklassen werden nicht abgebildet. Lücken bleiben als getrennte Teilbereiche erhalten. BOS und Freenet bleiben auf das deutsche Profil beschränkt. DAB und DVB-T2 zeigen in Europa das gemeinsame Raster. Die Auswahl ist kein weltweites Verzeichnis aller Funkdienste. PMR/LPD und die ausgewählten 433-/868-MHz-SRD-Bereiche bleiben auf Region 1 beschränkt.

Die nationalen Anpassungen gelten bis 1766 MHz. Höhere HAM-Einträge stammen weiterhin aus dem deutschen Ausgangskatalog und bleiben ausgeblendet. Vor einer Erweiterung der Hardwaregrenzen müssen auch diese national angepasst werden. Die Senderliste bleibt unabhängig davon EiBi weltweit und OnAir-UKW Deutschland.

## Primärquellen

| Inhalt | Quelle |
| --- | --- |
| Deutsche HAM-Bandgrenzen | [AFuV Anlage 1](https://www.gesetze-im-internet.de/afuv_2005/anlage_1.html) |
| 4 m, allgemeine Funkdienste, Satelliten- und SRD-Bereiche | [Frequenzverordnung, Anlage](https://www.gesetze-im-internet.de/freqv/anlage.html) und [BNetzA-Frequenzplan](https://www.bundesnetzagentur.de/Frequenzplan) |
| Internationale und tropische Rundfunkbänder | [ITU: Frequency Bands allocated to Terrestrial Broadcasting Services](https://www.itu.int/en/ITU-R/terrestrial/broadcast/Pages/bands.aspx) |
| Deutsche Rundfunkbereiche | [BNetzA: VV Rundfunk](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Grundlagen/Verwaltungsvorschriften/_DL/VV_RuFu.pdf?__blob=publicationFile&v=1) |
| Analoge BOS-Bereichshüllen | [BNetzA: VV BOS](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Firmennetze/BOS-Funk/VV_BOS.pdf?__blob=publicationFile&v=3) |
| Digitalfunk BOS / DMO | [BNetzA: BOS-Funk](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Firmennetze/BOS-Funk/start.html) |
| CB, Freenet, PMR, Seefunk, SRD | [BNetzA: Allgemeinzuteilungen](https://www.bundesnetzagentur.de/Allgemeinzuteilungen) |
| Regionale HAM-Bereiche | [IARU Region 1](https://www.iaru-r1.org/wp-content/uploads/2021/06/hf_r1_bandplan.pdf), [Region 2](https://www.iaru.org/wp-content/uploads/2020/10/IARU-Region-2-Band-plan.pdf), [Region 3](https://www.iaru-r3.org/wp-content/uploads/2025/01/R3-004-Band-Plans-IARU-Region-3.pdf) |
| Österreich | [RIS: Frequenznutzungsverordnung, Anlage 4](https://www.ris.bka.gv.at/Dokumente/Bundesnormen/NOR40251381/II_61_2023_Anlage_4.pdf), [ÖVSV: 4 m](https://wiki.oevsv.at/wiki/4m-Band/70MHz) |
| Frankreich | [ARCEP-Entscheidung 2019-1412 mit vollständiger HAM-Tabelle](https://www.legifrance.gouv.fr/jorf/id/JORFSCTA000041567603) |
| Niederlande | [VERON: Frequenzbereiche](https://veron.nl/vereniging/radioamateur/frequentiegebruik/), [amtliche Änderung 2024](https://zoek.officielebekendmakingen.nl/stcrt-2024-18998.html), [RDI: Frequenzverfügbarkeit](https://www.rdi.nl/onderwerpen/vergunningen-en-registraties/radiozendamateurs/beschikbaarheid-frequenties) |
| Kanada | [ISED: RBR-4, Schedule I](https://www.ised-isde.canada.ca/site/spectrum-management-telecommunications/en/licences-and-certificates/regulations-reference-rbr/rbr-4-standards-operation-radio-stations-amateur-radio-service), [RAC: 60-m-Betrieb](https://www.rac.ca/60metres/) |
| Neuseeland | [RSM: General User Radio Licence, Notice 2025](https://www.rsm.govt.nz/assets/Uploads/documents/gazette/radiocommunications-regulations-general-user-radio-licence-for-amateur-radio-operators-notice-2025.pdf) |
| Schweiz | [BAKOM: Hilfstabellen Frequenzbänder](https://www.bakom.admin.ch/dam/de/sd-web/NMOiPhk4y4w5/hilfstabellen_frequenzbaender.pdf) |
| Vereinigtes Königreich | [Ofcom: Amateur Radio Licence, Schedule 1](https://www.ofcom.org.uk/siteassets/resources/documents/spectrum/emf/emf-amateur-licence-terms-and-conditions.pdf?v=386197) |
| USA | [ARRL: Frequency Allocations](https://www.arrl.org/frequency-allocations) |
| Australien | [ACMA: Amateur Stations Class Licence, Schedule 2, Table C](https://www.legislation.gov.au/F2023L01648/asmade/2023-12-12/text/original/pdf), abgeglichen mit [WIA Band Plans](https://www.wia.org.au/members/bandplans/about/) |

Es wurden keine fremden Grafiken oder kompletten Bandplantabellen übernommen. Die strukturierte Zusammenstellung und ihre Beschreibung sind eigener Projektcode unter MIT. Verlinkte amtliche Dokumente und externe Webseiten gehören nicht zum kopierten Webpaket.
