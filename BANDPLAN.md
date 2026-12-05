# Bandwahl

Die Liste in `src/bands.js` ist eine eigene Zusammenstellung öffentlicher Frequenzangaben, Stand der Recherche **05.12.2026**. Schwerpunkt ist Deutschland / ITU-Region 1; Tropenrundfunk ist als solcher gekennzeichnet. Die Auswahl ist eine Orientierung zum Empfang und kein vollständiger Frequenznutzungsplan oder Nachweis einer Sendeberechtigung.

## Inhalt und Grenzen

- Amateurfunk: alle 26 zusammenhängenden Bänder mit festen Grenzen aus AFuV Anlage 1, zusätzlich 4 m nach FreqV NB 12. Teilbereiche mit verschiedenen Nutzungsbedingungen sind für die Bandwahl zusammengefasst. Für den Bereich oberhalb 275 GHz gibt es dort keine feste obere Bandgrenze; er ist nicht als abstimmbare Auswahl enthalten.
- Kurzwellenrundfunk: 120 m bis 11 m einschließlich Tropenbändern. Die Lücke um 5 MHz bleibt getrennt; die Bezeichnung 60 m wird bei HAM und Rundfunk jeweils in der passenden Gruppe verwendet.
- Zusätzlich LW/MW/UKW, DAB+/DVB-T2, analoge BOS-Bereichshüllen und TETRA, Flugfunk, See-/Binnenfunk, CB/Freenet/PMR/LPD sowie ausgewählte Satelliten-, Wetter- und SRD-Bereiche.
- BOS-, Flugfunk- und Seefunkbereichshüllen enthalten teilweise andere Nutzungen oder Lücken. Einträge mit einzelnen Datenfrequenzen (NAVTEX, ADS-B) enthalten einen kleinen Anzeigeausschnitt um die Mittenfrequenz, keine eigene Bandzuweisung.
- Grenzen und Bandnamen sind keine Kanalraster. Die Dezimalstelle der Frequenzanzeige bestimmt weiterhin die Abstimmschritte. Flugfunk zeigt echte Frequenzen, keine 8,33-kHz-Kanalbezeichnungen.

Alle Einträge liegen lokal vor. Außerhalb der Anwendungsgrenzen **100 kHz–1766 MHz** liegende Bänder werden ausgeblendet. Die vollständigen HAM-Daten bleiben im Katalog für eine spätere Erweiterung des Empfängerbereichs enthalten. Web RTL-SDR 3.0.7 stellt über die öffentliche `RtlDevice`-Schnittstelle keine tatsächlichen Modellgrenzen bereit; deshalb wird keine automatische Stick-Erkennung vorgetäuscht. Insbesondere tiefe Frequenzen benötigen einen geeigneten HF-Eingang, einen passenden Tuner oder Direct Sampling.

Ein Klick stimmt auf die Bandmitte ab und setzt einen zur Bandbreite passenden Zoom. Übersteigt das Band die Abtastrate, bleibt nur ein Ausschnitt sichtbar. Die voreingestellte analoge Betriebsart ist eine praktische Empfangsvorgabe, kein vollständiger Betriebsartenplan. Bei digitalen Einträgen bleibt die bisherige Betriebsart erhalten und der fehlende Decoder wird angezeigt; insbesondere werden TETRA, DAB, DVB-T2, AIS, ADS-B und GNSS damit nicht dekodiert.

## Primärquellen

| Inhalt | Quelle |
| --- | --- |
| HAM-Bandgrenzen | [AFuV Anlage 1](https://www.gesetze-im-internet.de/afuv_2005/anlage_1.html) |
| 4 m, allgemeine Funkdienste, Satelliten- und SRD-Bereiche | [Frequenzverordnung, Anlage](https://www.gesetze-im-internet.de/freqv/anlage.html) und [BNetzA-Frequenzplan](https://www.bundesnetzagentur.de/Frequenzplan) |
| Internationale und tropische Rundfunkbänder | [ITU: Frequency Bands allocated to Terrestrial Broadcasting Services](https://www.itu.int/en/ITU-R/terrestrial/broadcast/Pages/bands.aspx) |
| Deutsche Rundfunkbereiche | [BNetzA: VV Rundfunk](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Grundlagen/Verwaltungsvorschriften/_DL/VV_RuFu.pdf?__blob=publicationFile&v=1) |
| Analoge BOS-Bereichshüllen | [BNetzA: VV BOS](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Firmennetze/BOS-Funk/VV_BOS.pdf?__blob=publicationFile&v=3) |
| Digitalfunk BOS / DMO | [BNetzA: BOS-Funk](https://www.bundesnetzagentur.de/DE/Fachthemen/Telekommunikation/Frequenzen/Firmennetze/BOS-Funk/start.html) |
| CB, Freenet, PMR, Seefunk, SRD | [BNetzA: Allgemeinzuteilungen](https://www.bundesnetzagentur.de/Allgemeinzuteilungen) |

Es wurden keine fremden Grafiken oder kompletten Bandplantabellen übernommen. Die strukturierte Zusammenstellung und ihre Beschreibung sind eigener Projektcode unter MIT. Verlinkte amtliche Dokumente und externe Webseiten gehören nicht zum kopierten Webpaket.
