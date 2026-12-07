# TMC-Daten und Referenzen

## BASt: Location Code List 22.0 / Event Code List 4.01

**Namensnennung:** Bundesanstalt für Straßen- und Verkehrswesen (BASt), LCL 22.0 und ECL 4.01. Lizenz: [Creative Commons Namensnennung 4.0 International](https://creativecommons.org/licenses/by/4.0/), [Lizenztext](https://creativecommons.org/licenses/by/4.0/legalcode.de).

- [Originalveröffentlichung mit Lizenz und Nutzungshinweisen](https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/location-code-list.html)
- [Originalarchiv](https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/lcl-download.zip?__blob=publicationFile)
- [Offizieller GovData-Katalogeintrag](https://data.gov.de/suche/daten/location-code-list-lcl-event-code-list-ecl)
- [Maschinenlesbarer Katalogeintrag](https://www.govdata.de/ckan/api/3/action/package_show?id=location-code-list-lcl-event-code-list-ecl): beide Ressourcen sind mit `http://dcat-ap.de/def/licenses/cc-by/4.0` ausgezeichnet. Abruf-/Versions-/Lizenznachweis und ergänzende Nutzungshinweise stehen in `provenance.json`.

Änderungen für OpenSDR: Auswahl der benötigten Spalten aus DAT-/XLSX-Dateien, Verknüpfung von Namen, Straßen und Nachbarcodes sowie Konvertierung in UTF-8-JSON. Die Ereignistexte werden für die Anzeige um Mengen-/Längenplatzhalter bereinigt bzw. mit empfangenen Angaben ergänzt. Es wurden keine neuen Ortscodes oder Ereignisbedeutungen erfunden. Die Darstellung bedeutet keine Unterstützung von OpenSDR durch die BASt. Die Daten bleiben unabhängig von der Softwarelizenz unter CC BY 4.0.

BASt/BMDV geben keine Gewähr für Richtigkeit, Vollständigkeit, Fehlerfreiheit oder zeitliche Gültigkeit. Der Gültigkeitszeitraum von LCL 22.0 / ECL 4.01 ist nicht zugesichert. Die vollständigen ergänzenden Nutzungshinweise der Quelle stehen in `provenance.json`.

Reproduktion (Python 3, nur Standardbibliothek):

```sh
curl -L 'https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/lcl-download.zip?__blob=publicationFile' -o /tmp/lcl-download.zip
python3 scripts/import-tmc.py /tmp/lcl-download.zip
npm run build
```

Der Import prüft den SHA-256-Wert des Originalarchivs: `b2aca5b53d663526568696ff2e9b2d7ffdf27be6ddd5fb991824804dacd107e2`. Er erzeugt `public/tmc-de.json`; der Build erzeugt daraus `assets/tmc.js`. Keine Netzwerkverbindung zur Laufzeit.

## redsea-Protokollreferenz

[windytan/redsea](https://github.com/windytan/redsea), Copyright Oona Räisänen und Mitwirkende. Referenzstand `b16943e17f6b954c87a70a35307691fc1bf5b735`. Dateien: `src/tmc/tmc.cc`, `message.cc`, `eventdb.hh`, `src/tables.cc` und `test/components-tmc.cc`. Projektlizenz MIT; `tmc.cc` enthält zusätzlich einen ISC-Hinweis. Beide Texte stehen in `LICENSE-redsea.txt` und werden in der OpenSDR-Lizenzseite wiedergegeben.

Die JavaScript-Implementierung verwendet die dort dokumentierte Bitbelegung und Quantifier-Umrechnung, ergänzt eine strikt vollständige und begrenzte Fragmentverarbeitung, gesicherte Länderzuordnung und lokale Verlaufsspeicherung. Einige kurze Testvektoren aus `components-tmc.cc` dienen als unabhängige Referenz. Die dort genannte Herkunft sind RDS-Spy-Logs aus Dänemark (2019) und Österreich (2017); vollständige Empfangsaufnahmen werden nicht mitgeliefert. Die Ereignistabelle aus redsea wurde nicht übernommen, stattdessen wird das offizielle BASt-Archiv verwendet.

Die BASt-ECL enthält außerdem die Tabellenblätter „Quantifier Codes“, „OptionalMessageContent“ und „Specs“, die für die Prüfung der Zusatzfelder verwendet wurden.

## INTER-ROAD-Referenz und weitere Ländertabellen

Die INTER-ROAD-Bitbelegung wurde zusätzlich mit [RdsSurveyor, AlertC.java](https://github.com/ChristopheJacquet/RdsSurveyor/blob/1c784a47a6dbaec29bde2013c4872c7cddcf67a7/RDSSurveyor/src/eu/jacquet80/rds/app/oda/AlertC.java) abgeglichen (Christophe Jacquet und Mitwirkende, LGPL-3.0-or-later). Relevant sind `setLcid()` und die Verarbeitung der ersten 16 Nutzbits der zweiten Gruppe: 0xFC00–0xFFFC sind Tabellenverweise, Länderkennung in Bits 9–6, Tabellennummer in Bits 5–0. Der eigentliche Ort folgt vor den optionalen Feldern. Es wird kein Java-Code ausgeliefert.

`scripts/import-tmc-locations.py` konvertiert weitere lokal vorhandene ISO-DAT-Archive. Originalquelle, Weitergabebedingungen, Namensnennung und SHA-256 werden in der Ausgabe hinterlegt. Der Import wurde mit dem vorhandenen BASt-Archiv geprüft: alle 51.902 Ortszeilen stimmen mit dem bisherigen Import überein. Das ist keine Prüfung fremder Archive und keine Aussage über deren Lizenz. Zusätzliche reale Ländertabellen sind noch nicht mitgeliefert; siehe [TMC.md](../../TMC.md).
