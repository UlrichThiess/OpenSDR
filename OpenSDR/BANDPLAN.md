# Bandwahl

Die Listen in `src/bands.js` und `src/band-plans.js` sind eine eigene Zusammenstellung öffentlicher Frequenzangaben, Stand der Recherche **05.12.2026**. Der Ausgangskatalog gilt für Deutschland / ITU-Region 1. Regionale und nationale Profile ändern die relevanten Grenzen; Tropenrundfunk ist als solcher gekennzeichnet. Die Auswahl ist eine Orientierung zum Empfang und kein vollständiger Frequenznutzungsplan oder Nachweis einer Sendeberechtigung.

## Inhalt und Grenzen

- Deutschland / Amateurfunk: alle 26 zusammenhängenden Bänder mit festen Grenzen aus AFuV Anlage 1, zusätzlich 4 m nach FreqV NB 12. Teilbereiche mit verschiedenen Nutzungsbedingungen sind für die Bandwahl zusammengefasst. Für den Bereich oberhalb 275 GHz gibt es dort keine feste obere Bandgrenze; er ist nicht als abstimmbare Auswahl enthalten.
- Kurzwellenrundfunk: 120 m bis 11 m einschließlich Tropenbändern. Die Bandwahl fasst die beiden 60-m-Rundfunkabschnitte zusammen. Das 60-m-Amateurfunkband bleibt separat.
- Zusätzlich LW/MW/UKW, DAB+/DVB-T2, analoge BOS-Bereichshüllen und TETRA, Flugfunk, See-/Binnenfunk, CB/Freenet/PMR/LPD sowie ausgewählte Satelliten-, Wetter- und SRD-Bereiche.
- BOS-, Flugfunk- und Seefunkbereichshüllen enthalten teilweise andere Nutzungen oder Lücken. Einträge mit einzelnen Datenfrequenzen (NAVTEX, ADS-B) enthalten einen kleinen Anzeigeausschnitt um die Mittenfrequenz, keine eigene Bandzuweisung.
- Grenzen und Bandnamen sind keine Kanalraster. Die Dezimalstelle der Frequenzanzeige bestimmt weiterhin die Abstimmschritte. Die Frequenzachse zeigt die Trägerfrequenz. Die Radioskala ergänzt im Flugfunk die Kanalbezeichnung im Detailfenster.

Alle Einträge liegen lokal vor. Außerhalb der Anwendungsgrenzen **100 kHz–1766 MHz** liegende Bänder werden ausgeblendet. Die vollständigen HAM-Daten bleiben im Katalog für eine spätere Erweiterung des Empfängerbereichs enthalten. Web RTL-SDR 3.0.7 stellt über die öffentliche `RtlDevice`-Schnittstelle keine tatsächlichen Modellgrenzen bereit; deshalb wird keine automatische Stick-Erkennung vorgetäuscht. Insbesondere tiefe Frequenzen benötigen einen geeigneten HF-Eingang, einen passenden Tuner oder Direct Sampling.

Im Fenster **Bandwahl / Senderliste** zeigt jede Zeile im Menü **Band** beim Überfahren die Bandgrenzen bis einschließlich 1.000 kHz in kHz und darüber in MHz. Die Bereichswahl öffnet das Menü mit den zugehörigen Bändern. Erst die Wahl eines Bands schaltet den Listenfilter **Spektrum** aus und übernimmt die Bandmitte, die Betriebsart mit ihrer Filterbreite und den passenden Zoom. Bei den USB-Kanälen im 60-m-Band gilt die hinterlegte Trägerfrequenz. Übersteigt das Band die Abtastrate, bleibt nur ein Ausschnitt sichtbar. Die voreingestellte analoge Betriebsart ist eine praktische Empfangsvorgabe, kein vollständiger Betriebsartenplan. Für DAB und DVB lässt sich anschließend der konkrete Kanal auswählen. Für TETRA, AIS, ADS-B und GNSS zeigt die Bandwahl den fehlenden Decoder an.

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

## Radioskala im Signal-Wasserfall

Stand der Zusammenstellung 15. Dezember 2026. **Einstellungen → Radioskala** schaltet die Anzeige. Die Rahmen, Verbindungslinien und Bandgrenzen folgen der HF-Achse beim Abstimmen, Verschieben und Zoomen. Unten bleiben die Zeilen für Band und Betriebsart sowie eine Leerzeile reserviert. Darüber stehen die Signalrahmen mit den zugehörigen Namen. Ein Klick auf den Rahmen oder den Namen übernimmt die zugehörige Frequenz und Betriebsart unabhängig von der gewählten Schrittweite. FT8 stimmt in USB auf den unteren Rand des markierten Fensters ab. Das Ziehen verschiebt den Ausschnitt wie im übrigen Wasserfall. Die kleinen Pfeile an den Bandenden kennzeichnen Fortsetzungen außerhalb des Ausschnitts.

Bandwahl und Skala verwenden pro Profil dieselben Bandgrenzen. Die BOS-Bandrahmen schließen auch Lücken zwischen den Kanalblöcken ein. Nur die einzelnen Kanalrahmen kennzeichnen die hinterlegten Kanäle. Der DAB-Bereich umfasst das Empfängerraster 5A bis 13F. Daraus folgt keine Aussage zur örtlichen Belegung.

Ein Rahmen zeigt eine Sollfrequenz mit typischer Kanalbreite. Die Skala misst keine Signalbreite und identifiziert keine unbekannten Sender. Die türkise Markierung folgt der Abstimmung. Ein dekodierter RDS-Name oder DAB-Ensemblename hat auf der eingestellten Frequenz Vorrang. Überlappende Belegungen stehen je nach Platz in bis zu drei Zeilen übereinander. Bei gleicher Mittenfrequenz gibt es einen Rahmen mit kommagetrennten Namen. Der Rahmen wählt den vorrangigen Eintrag, ein Klick auf einen einzelnen Namen dessen eigenes Abstimmziel. Die Namen stehen bei Bedarf in mehreren Zeilen. Die Skala prüft für jede Gruppe beide Reihenfolgen und beide Seiten der Beschriftung, damit möglichst wenige Namen eine Verbindungslinie verdecken. Über dem Namen oder Rahmen eines nicht gewählten Senders hebt die Maus auch die zugehörige Linie hervor. Das Erklärungsfenster führt alle Treffer einzeln auf. Darunter stehen die genaue Abstimmfrequenz und die Betriebsart für das jeweilige Klickziel. Bei engem Raster bleiben auch Rahmen ohne Beschriftung anklickbar. Ein größerer Zoom trennt benachbarte Kanäle. Bei gleicher Frequenz hilft die Suche unter **Bandwahl → Skala**, etwa nach `EDDF`, `München` oder `Iffezheim`.

Der Bandplan folgt automatisch dem Land des gewählten KiwiSDR, sofern dessen Koordinaten zu einem unterstützten Länderprofil führen. Andernfalls bestimmt die gesamte Fläche unter **Einstellungen → Locator** die Ortsdaten. Im Grenzfeld JN37SV berücksichtigt die Skala Deutschland und Frankreich. Eine Grenze, die nur die Kante berührt, zählt nicht. Grenzverläufe und Küsten sind vereinfacht, besonders kleine Felder können abweichen. Die Frequenzraster und die Bandwahl verwenden weiterhin ein Grundprofil, bei mehreren Treffern Deutschland, falls enthalten, sonst das erste Land nach ISO-Kürzel. Die Auswahl sagt nichts über die tatsächliche Empfangsreichweite aus.

Ein leeres Feld verwendet die Region der Browsersprache, etwa Österreich bei `de-AT`. Ohne Ländercode dient die Sprache als Näherung. Ohne passendes Land im Locatorfeld gilt ebenfalls die Browserregion. Ein Fragezeichen kennzeichnet eine ungültige Eingabe. OpenSDR fragt keinen Gerätestandort ab. Die Senderliste bleibt unabhängig vom Skalenfilter und vom sichtbaren Frequenzbereich durchsuchbar. Sie enthält neben EiBi und OnAir auch lokale Kanäle, Favoriten, UKW-Sender, Flugplätze und Schleusen. Die Flugplatzsuche akzeptiert die Kennung, den Ort, die Kanalbezeichnung und die Trägerfrequenz. OpenSDR lädt das passende Zusatzpaket beim Öffnen der Senderliste oder bei einem passenden Skalenausschnitt. Die portable KiwiSDR-Datei enthält das Paket bereits. Das Paket kommt aus derselben Installation. Suchtext und Empfangsfrequenz werden dabei nicht übertragen.

### Umkreis um den Locator

**Einstellungen → Umkreis (km)** legt den Radius für VHF und UHF fest. Ein positiver Wert und ein gültiger Locator ermöglichen den Schalter **Umkreis** in der Senderliste. Die Auswahl gilt auch für die Radioskala. Die Luftlinie wird von der Feldmitte zum Senderstandort bzw. zum Bezugspunkt des Flugplatzes berechnet. Der Vergleich nutzt die ungerundete Entfernung. Die Anzeige rundet auf ganze Kilometer. Ein leeres Feld oder 0 deaktiviert die Begrenzung.

Der Kreis umfasst auch Nachbarländer außerhalb des Locatorfeldes. Die übrigen Bänder und die separate Favoritenleiste bleiben unverändert.

- Alle 5.019 Flugfunkzeilen enthalten Koordinaten von [OurAirports](https://ourairports.com/data/). Sie beziehen sich auf den Flugplatz. Die tatsächliche Funkanlage kann abweichend platziert sein.
- 4.719 UKW-Einträge enthalten Standortkoordinaten aus den [UKW-Tabellen](THIRD_PARTY_NOTICES.md#ukw-tabellen). Davon entfallen 2.748 auf Deutschland, 1.459 auf Österreich, 443 auf die Schweiz, 45 auf Luxemburg und 24 auf Frankreich (Mulhouse und Mont Pilat). Einträge ohne Koordinaten bleiben im gewählten Länderprofil auch bei aktivem Umkreis sichtbar.
- Bei gleicher Frequenz und gleichem Standort werden bekannte Namensvarianten eines Programms zusammengefasst. Beispielsweise ergänzte die ausführliche deutsche UKW-Tabelle die bisherige Angabe SWR3 am Blauen um eine Regionalbezeichnung. Angezeigt wird der Kurzname. Gleichnamige Sender an unterschiedlichen Standorten sowie unterschiedliche Programme am selben Standort bleiben getrennt.

### Amateurfunk-Relais

Der [HearHam-Export](https://hearham.com/repeaters) vom 20. Dezember 2026 liefert 17.075 Ausgaben in 53 unterstützten Ländern und Gebieten, davon 504 in Deutschland. Erfasst sind als betriebsbereit gemeldete Relais mit Frequenzversatz im Empfangsbereich. Der Eintrag verwendet die Ausgabefrequenz in Hz. Die Eingabe des Relais wird nicht als zweiter Sender angelegt. Mehrere Betriebsarten eines Rufzeichens auf einer Frequenz im selben Land werden zusammengefasst. Für die Plausibilitätsprüfung dienen unter anderem die [Rufzeichenreihen der ITU](https://www.itu.int/gladapp/Allocation/CallSigns). Die Ortsangaben sind Näherungswerte. Sie erlauben keine Aussage über die tatsächliche Reichweite.

Zur Aktualisierung aus dem Projektordner „OpenSDR“ mit „npm run update:repeaters“ den Export neu abrufen oder mit „npm run update:repeaters -- /Pfad/zur/v1.json“ eine lokale Kopie verarbeiten. „npm run build“ bindet die Daten in das lokale Senderpaket ein. Eine Verbindung zu HearHam ist beim Empfang nicht erforderlich.

### Europäische Profile vom 16. Dezember 2026

Das Paket `public/radio-dial-eu.json` ergänzt Deutschland um 57 Länder und Gebiete einschließlich transkontinentaler Staaten. Die Anwendung lädt `assets/radio-dial-eu.js` bei Bedarf und liest nur die aktiven Länderprofile aus. Die portable KiwiSDR-Datei enthält beide Pakete.

Die folgenden Zahlen beziehen sich auf beide Pakete einschließlich Deutschland. Sie zählen Zuordnungen zu Frequenzen und Standorten. Ein Programm kann mehrfach vertreten sein.

- 9.665 UKW-Einträge in 57 Profilen. Die Listen kombinieren [regionale Wikipedia-Tabellen](THIRD_PARTY_NOTICES.md#ukw-tabellen), benannte [OnAir-Beobachtungen](https://github.com/adswill/OnAir-channels/tree/main/fm) und einzelne Frequenzangaben für ausgewählte Städte aus [Radiomap](https://radiomap.eu/), [Radio Van](https://mediainitiatives.am/en/radio-en/), [Bakı](https://tuningaradio.com/en/stations/azerbaijan/baku/), [Minsk](https://radio1.by/), [Tbilisi](https://1tv.ge/lang/en/news/frequency-of-georgian-radio-will-be-move-from-102-4-mhz-to-102-3-mhz-in-tbilisi/) und [Astana](https://izdatel.kz/media/radio/frequencies-astana/). Ortsangaben bezeichnen auch Beobachtungsorte. RDS-Kürzel können unvollständig sein.
- 5.019 Flugfunkangaben in 53 Profilen stammen aus [OurAirports](https://ourairports.com/data/). Enthalten sind ausgewählte Platz-, Anflug- und Fluginformationsdienste mit gültigem 25- oder 8,33-kHz-Kanal im Bereich 118 bis unter 137 MHz. Keine Navigationsunterlage.
- Für DAB Band III liegen 540 Netz- und Frequenzzuordnungen in 19 Profilen mit 6.688 Programmnennungen vor. Bei DVB-T/T2 sind es 60 Zuordnungen in 14 Profilen mit 651 Programmnennungen. Die Namen stammen aus [OnAir](https://github.com/adswill/OnAir-channels), jeweils aus einer Beobachtung des Netzes auf dem Kanal. Der Beobachtungsort kann im Nachbarland des Senders liegen. Beim Anklicken wird auf das Ensemble bzw. die Kanalmitte abgestimmt. Eine Programmauswahl per Service-ID setzt den Live-Empfang voraus. Die Betriebsart DVB erkennt DVB-T und DVB-T2 automatisch.
- DAB Band III und UHF-Kanäle 21–48 bleiben auch ohne örtlichen Nachweis als Raster verfügbar. Ohne dokumentierte nationale Abweichungen gilt das Grundprofil der ITU-Region 1. Die Senderlisten sind unvollständig. Für Svalbard und Jan Mayen liegen Flugfunkdaten vor, aber keine benannte UKW-Belegung. Auch sonst sind die Daten regional unterschiedlich dicht. Veraltete Namen und weiterhin eingetragene ehemalige Belegungen sind möglich. Die deutschen Schleusen, BOS-Kanäle und CB-Kanäle 41–80 werden nicht auf andere Länder übertragen.

### Umfang und Quellen der Skala

- **CB-Funk** zeigt im Profil Deutschland die Kanäle 1–80, in den übrigen Profilen das Grundraster 1–40. Die deutschen Kanalmitten und Betriebsarten folgen den [Tabellen 1 und 2 der Verfügung 88/2026 der Bundesnetzagentur](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Allgemeinzuteilungen/_DL/MobilfunkDectWlanCBFunk/vfg88_2026.pdf?__blob=publicationFile&v=3). Bei Kanal 1–40 zeigt die Erklärung AM, FM und SSB (USB/LSB). Die Abstimmung wählt dort AM, bei Kanal 41–80 NFM. Andere Länderprofile behalten NFM als Empfangsvorgabe.
- **DVB-T/T2 Deutschland** zeigt das UHF-Raster der Kanäle 21–48 mit je 8 MHz Breite. Maßgeblich ist die [Verwaltungsvorschrift Rundfunk der Bundesnetzagentur](https://www.bundesnetzagentur.de/SharedDocs/Downloads/DE/Sachgebiete/Telekommunikation/Unternehmen_Institutionen/Frequenzen/Verwaltungsvorschriften/VV_RuFu.pdf?__blob=publicationFile#page=11). Kanal 38 ist als Teil des Rasters dargestellt. Die Anzeige beschreibt keine lokale Senderbelegung. Bei Teilansicht bleibt der sichtbare Kanalabschnitt anklickbar. Ein Klick stellt die Kanalmitte und die Betriebsart DVB für den Empfang von DVB-T oder DVB-T2 ein.
- **Kurzwelle** umfasst im deutschen Profil 15 Rundfunkabschnitte von 120 m bis 11 m einschließlich der beiden 60-m-Teilbereiche. Der lokale [EiBi-Plan](https://www.eibispace.de/) B26 enthält 8.970 Zeilen auf 1.962 Frequenzen einschließlich anderer Funkdienste. Mit **Zeitplan** prüfen Liste und Radioskala dieselbe UTC-Uhrzeit und denselben Wochentag. Auch bei überlappenden Sendungen erscheinen alle Sendezeiten eines Programms je Standort, Betriebsart und Frequenz gemeinsam im Erklärungsfenster. Die Standorttabelle aus Abschnitt D.IV des [EiBi-Verzeichnisses](https://www.eibispace.de/dx/README.TXT) kann mit `node scripts/eibi-sites.mjs` oder `node scripts/eibi-sites.mjs README.TXT` aktualisiert werden. Die Standortcodes unterscheiden Groß- und Kleinschreibung. Für ein Relais gilt der Standort nach dem Schrägstrich, z. B. `/D-n` für Nauen. Fehlt das Kürzel, wird nur ein ausdrücklich ohne Kürzel verzeichneter Standort verwendet. Die Genauigkeit richtet sich nach den veröffentlichten Koordinaten, die oft auf Bogenminuten gerundet sind. Saisonwechsel, einzelne Start- und Enddaten, Ausfälle, Zielgebiet und Ausbreitung können zu Abweichungen führen.
- **Senderdetails** lösen die ITU-Kennung des Programmlandes aus Spalte 4 auf. Bei Relais kann der Standort in einem anderen Land liegen. Die Sprache steht an der jeweiligen UTC-Sendezeit. Der letzte Hörbericht in eckigen Klammern und die Saisonkennung aus Feld 9 bleiben ausgeblendet. Der [HFCC-Abgleich](public/shortwave/README.md) ergänzt fehlende Leistungen, Standorte und Sendezeiten. Die geplante Leistung einer Sendung hat Vorrang vor der Nennleistung des Standorts. Bei einer Abweichung sind beide Werte sichtbar. Angaben direkt im Sendernamen bleiben vorrangig. Die tatsächliche Leistung kann abweichen.
- **CW-Baken** erhalten eine 50 Hz breite Markierung. Die Radioskala ordnet dicht benachbarte Namen in Frequenzreihenfolge auf einer oder beiden Seiten der Gruppe an. Bei wenig Platz kann sie wiederholte Rufzeichen wie in **OK0EU Beacon D, M, U** zusammenfassen. Die einzelnen Namen bleiben anklickbar. So bleiben die [Einbuchstabenbaken](https://ominous-valve.com/mx.html) im Abstand von 100 Hz um 7039 kHz unterscheidbar. Auf 7039,4 kHz teilt sich die Bake M den Rahmen mit der [Pendelbake OK0EPB](https://www.hisvoice.cz/radiovy-koutek-majak-a-kyvadlo/). Die Rahmenbreite ist eine Zeichenhilfe. Der Empfangsfilter bleibt unabhängig davon einstellbar.
- **Amateurfunk** zeigt typische Nutzungen für Region 1 von 160 m bis 10 m sowie ausgewählte Bereiche auf 6 m, 2 m und 70 cm. CW, DIG, SSB und weitere Kurzzeichen vereinfachen überlappende Nutzungen. Ein FT8-Fenster bezeichnet den üblichen 3-kHz-Ausschnitt oberhalb der USB-Abstimmfrequenz. Es ist keine exklusive Zuweisung und kein einzelnes FT8-Signal. Andere Regionen erhalten nur ausgewählte FT8-Marken innerhalb der jeweiligen Bandgrenzen. Grundlagen sind der [IARU-KW-Bandplan](https://www.iaru-r1.org/wp-content/uploads/2021/06/hf_r1_bandplan.pdf), das [VHF-Handbuch](https://www.iaru-r1.org/wp-content/uploads/2024/11/VHF_Handbook_V10_02.pdf), DARC-Tabellen für [2 m](https://mods-ham.darc.de/05_Bandplaene/Bandplan-2m_Tabelle.htm) und [70 cm](https://mods-ham.darc.de/05_Bandplaene/Bandplan-70cm_Tabelle.htm) sowie [WSJT-X](https://wsjt.sourceforge.io/wsjtx-doc/wsjtx-main-2.7.0.pdf) und [FT8-Frequenzen](https://dl2rpn.darc.de/files/4_Wochen_FT8.pdf).
- **UKW Deutschland** kombiniert Beobachtungen aus [OnAir-channels](https://github.com/adswill/OnAir-channels) mit 2.827 Frequenz- und Standortangaben aus allen 16 Bundesländern. Quellen sind [DLF](https://www.deutschlandfunk.de/frequenzsuche), [BR](https://www.br.de/unternehmen/inhalt/technik/ukw-frequenzen100.html), [Bremen](https://www.bremische-landesmedienanstalt.de/medienaufsicht/radio/programmuebersicht-ukw), [hr](https://www.hr3.de/service/hr3-frequenzen-fuer-ganz-hessen-v1%2Cfrequenzen-110.html), [MDR](https://www.mdr.de/radio/frequenzen/frequenzen-mdr-jump-102.html), [NDR](https://www.ndr.de/kultur/service/frequenzen), [rbb](https://www.rbb-online.de/radio/frequenzen/), [SR](https://www.sr.de/sr/sr3/programm/frequenzen/sr3_frequenzen100.html), [SWR](https://www.swr3.de/empfang/index.html), [WDR](https://www1.wdr.de/unternehmen/der-wdr/empfang-technik/ukw-senderstandorte-100.html) und [Bandscan Rheinland-Pfalz/Saarland](https://www.bandscan.de/listen/rpsaar.php). Die Einträge sind eine Auswahl. Beobachtungsort und Senderstandort können voneinander abweichen. Unbenannte Beobachtungen stehen in der Erklärung und erhalten nur bei fehlendem Programmnamen eine eigene UKW-Beschriftung.
- **Flugfunk Deutschland** enthält 1.580 VHF-Einträge an 502 Plätzen. [OurAirports](https://ourairports.com/data/) stellt die Daten als Public Domain bereit. Offene Plätze einschließlich Hubschrauberlandeplätzen sowie weitere Dienste im Bereich 118 bis unter 137 MHz werden berücksichtigt. Die Skala rechnet die 8,33-kHz-Kanalbezeichnung nach dem [EUROCONTROL-Handbuch](https://www.eurocontrol.int/sites/default/files/publication/files/201707-8.33-vcs-user-handbook%201.1.pdf) in die tatsächliche Trägerfrequenz um. Beispielsweise liegt der Kanal 119.905 bei 119,900 MHz. Keine Navigations- oder Betriebsunterlage.
- **BOS Deutschland** zeigt analoge Kanalblöcke auf 8 m, 4 m, 2 m und 70 cm nach [VV BOS](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Firmennetze/BOS-Funk/VV_BOS.pdf?__blob=publicationFile&v=4). Die uneindeutigen Unterbandangaben 867–870 auf 8 m sind ausgespart. Die Skala enthält keine örtlichen Einsatzzuordnungen. TETRA erscheint als Bereich ohne Entschlüsselung.
- **See- und Binnenfunk** zeigt ein vereinfachtes internationales UKW-Kanalraster mit getrennten Schiff- und Landfrequenzen bei Duplex, DSC und AIS. Regionale Kanalvarianten und Datenkanäle sind nur teilweise berücksichtigt. Das deutsche Paket ergänzt 205 Orts- und Kanalzuordnungen für Schleusen und Hebewerke einschließlich Grenzgewässern. Grundlagen sind die [Bundesnetzagentur](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Allgemeinzuteilungen/_DL/MobilfunkDectWlanCBFunk/vfg522023.pdf?__blob=publicationFile&v=1), das [Handbuch Binnenschifffahrtsfunk Deutschland vom 15.02.2025](https://www.yachtschule-meissen.de/images/Handbuch_BSF-Deutschland_2025-02-15.pdf) und die [Zentralkommission für die Rheinschifffahrt](https://www.ccr-zkr.org/files/documents/reglementRP/rp41de_pr_032026.pdf). Angaben vor einer betrieblichen Verwendung anhand aktueller amtlicher Unterlagen prüfen.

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

`public/radio-dial-de.json` enthält UKW-Einträge als Frequenz in 100-kHz-Schritten und Name mit Ort. Flugfunkzeilen enthalten Kanalbezeichnung in kHz, Platzkennung, Ort und Dienst. Bei beiden Datentypen folgen, soweit bekannt, Breitengrad und Längengrad in Dezimalgrad. `locks` ordnet Kanalnummern den Ortsnamen zu. `npm run build` erstellt daraus `assets/radio-dial-de.js` für die Web- und Offline-Fassung. Das Paket wird gemeinsam mit der Anwendung aktualisiert. Die Quellen der separaten Senderliste stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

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

Die nationalen Anpassungen gelten für den aktuellen Anwendungsbereich bis 1766 MHz. Höhere HAM-Einträge stammen weiterhin aus dem deutschen Ausgangskatalog und bleiben ausgeblendet. Vor einer Erweiterung der Hardwaregrenzen müssen auch diese national angepasst werden. Die Senderliste bleibt unabhängig davon EiBi weltweit und OnAir-UKW Deutschland.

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
