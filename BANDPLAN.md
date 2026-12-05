# Bandwahl

Die Listen in `src/bands.js` und `src/band-plans.js` ist eine eigene Zusammenstellung öffentlicher Frequenzangaben, Stand der Recherche **05.12.2026**. Der Ausgangskatalog gilt für Deutschland / ITU-Region 1. Regionale und nationale Profile ändern die relevanten Grenzen; Tropenrundfunk ist als solcher gekennzeichnet. Die Auswahl ist eine Orientierung zum Empfang und kein vollständiger Frequenznutzungsplan oder Nachweis einer Sendeberechtigung.

## Inhalt und Grenzen

- Deutschland / Amateurfunk: alle 26 zusammenhängenden Bänder mit festen Grenzen aus AFuV Anlage 1, zusätzlich 4 m nach FreqV NB 12. Teilbereiche mit verschiedenen Nutzungsbedingungen sind für die Bandwahl zusammengefasst. Für den Bereich oberhalb 275 GHz gibt es dort keine feste obere Bandgrenze; er ist nicht als abstimmbare Auswahl enthalten.
- Kurzwellenrundfunk: 120 m bis 11 m einschließlich Tropenbändern. Die Lücke um 5 MHz bleibt getrennt; die Bezeichnung 60 m wird bei HAM und Rundfunk jeweils in der passenden Gruppe verwendet.
- Zusätzlich LW/MW/UKW, DAB+/DVB-T2, analoge BOS-Bereichshüllen und TETRA, Flugfunk, See-/Binnenfunk, CB/Freenet/PMR/LPD sowie ausgewählte Satelliten-, Wetter- und SRD-Bereiche.
- BOS-, Flugfunk- und Seefunkbereichshüllen enthalten teilweise andere Nutzungen oder Lücken. Einträge mit einzelnen Datenfrequenzen (NAVTEX, ADS-B) enthalten einen kleinen Anzeigeausschnitt um die Mittenfrequenz, keine eigene Bandzuweisung.
- Grenzen und Bandnamen sind keine Kanalraster. Die Dezimalstelle der Frequenzanzeige bestimmt weiterhin die Abstimmschritte. Flugfunk zeigt echte Frequenzen, keine 8,33-kHz-Kanalbezeichnungen.

Alle Einträge liegen lokal vor. Außerhalb der Anwendungsgrenzen **100 kHz–1766 MHz** liegende Bänder werden ausgeblendet. Die vollständigen HAM-Daten bleiben im Katalog für eine spätere Erweiterung des Empfängerbereichs enthalten. Web RTL-SDR 3.0.7 stellt über die öffentliche `RtlDevice`-Schnittstelle keine tatsächlichen Modellgrenzen bereit; deshalb wird keine automatische Stick-Erkennung vorgetäuscht. Insbesondere tiefe Frequenzen benötigen einen geeigneten HF-Eingang, einen passenden Tuner oder Direct Sampling.

Ein Klick stimmt auf die Bandmitte ab und setzt einen zur Bandbreite passenden Zoom. Übersteigt das Band die Abtastrate, bleibt nur ein Ausschnitt sichtbar. Die voreingestellte analoge Betriebsart ist eine praktische Empfangsvorgabe, kein vollständiger Betriebsartenplan. Bei digitalen Einträgen bleibt die bisherige Betriebsart erhalten und der fehlende Decoder wird angezeigt; insbesondere werden TETRA, DAB, DVB-T2, AIS, ADS-B und GNSS damit nicht dekodiert.

## Regionen und Länderprofile

Alle drei ITU-Regionen sind wählbar. Die allgemeine Regionsauswahl ist eine Orientierung, kein vollständiger nationaler Plan. Ein Land setzt die passende Region; ein Wechsel der Region entfernt eine unpassende Länderauswahl.

| Profil | Enthaltene nationale Abweichungen im erreichbaren Empfangsbereich |
| --- | --- |
| Deutschland · Region 1 | Deutscher Ausgangskatalog, 6 m bis 52 MHz, BOS, Freenet, DAB und DVB-T2 |
| Schweiz · Region 1 | 6 m bis 52 MHz; 4 m in zwei getrennten Teilbereichen |
| Vereinigtes Königreich · Region 1 | Elf getrennte 60-m-Teilbereiche, 6 m bis 52 MHz, 23 cm bis 1325 MHz |
| USA · Region 2 | Region-2-Grenzen, 1,25 m und 33 cm; zusätzlich zum 60-m-Bereich vier USB-Kanäle mit korrekter Abstimmfrequenz |
| Australien · Region 3 | 160 m bis 1,875 MHz, getrennte 80-m-Teilbereiche, 40 m bis 7,3 MHz, 70 cm bis 450 MHz; kein 60-m-Eintrag |

Regionale Unterschiede betreffen unter anderem 160/80/40/6/2 m und 70 cm sowie LW, MW, UKW und einzelne KW-Rundfunkbänder. Nationale Leistungsvorgaben und Lizenzklassen werden nicht abgebildet. Lücken bleiben als getrennte Teilbereiche erhalten. Deutsche BOS-, Freenet-, DAB- und DVB-T2-Einträge werden außerhalb Deutschlands ausgeblendet: Für diese Dienste fehlen noch weitere nationale Profile; das bedeutet nicht, dass es sie dort nicht gibt. Die Auswahl ist kein weltweites Verzeichnis aller Funkdienste. PMR/LPD und die ausgewählten 433-/868-MHz-SRD-Bereiche bleiben auf Region 1 beschränkt.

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
| Schweiz | [BAKOM: Hilfstabellen Frequenzbänder](https://www.bakom.admin.ch/dam/de/sd-web/NMOiPhk4y4w5/hilfstabellen_frequenzbaender.pdf) |
| Vereinigtes Königreich | [Ofcom: Amateur Radio Licence, Schedule 1](https://www.ofcom.org.uk/siteassets/resources/documents/spectrum/emf/emf-amateur-licence-terms-and-conditions.pdf?v=386197) |
| USA | [ARRL: Frequency Allocations](https://www.arrl.org/frequency-allocations) |
| Australien | [ACMA: Amateur Stations Class Licence, Schedule 2, Table C](https://www.legislation.gov.au/F2023L01648/asmade/2023-12-12/text/original/pdf), abgeglichen mit [WIA Band Plans](https://www.wia.org.au/members/bandplans/about/) |

Es wurden keine fremden Grafiken oder kompletten Bandplantabellen übernommen. Die strukturierte Zusammenstellung und ihre Beschreibung sind eigener Projektcode unter MIT. Verlinkte amtliche Dokumente und externe Webseiten gehören nicht zum kopierten Webpaket.
