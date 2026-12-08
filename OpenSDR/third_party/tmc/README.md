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

`scripts/import-tmc-locations.py` konvertiert weitere lokal vorhandene ISO-DAT-Archive. Originalquelle, Weitergabebedingungen, Namensnennung und SHA-256 werden in der Ausgabe hinterlegt. Der Import wurde mit dem vorhandenen BASt-Archiv geprüft: die ersten vier Spalten aller 51.902 Ortszeilen stimmen mit dem bisherigen Import überein. Die fünfte Spalte enthält nun eine Liste der zugehörigen Regionscodes; `regions` ordnet diese Codes den Namen zu. Das ist keine Prüfung fremder Archive und keine Aussage über deren Lizenz. Die finnische und die Schweizer Tabelle sind inzwischen zusätzlich enthalten; weitere Archive bleiben offen; siehe [TMC.md](../../TMC.md).


## Finnland: Fintraffic TMC 3.5

Namensnennung: **Fintraffic Road Ltd / Digitraffic — TMC Finland 3.5**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Quelle und Beschreibung](https://www.digitraffic.fi/tieliikenne/paikannusnimisto/), [Lizenz im Downloadverzeichnis](https://tie.digitraffic.fi/tmc/LICENSE.txt). Ohne Gewähr für Richtigkeit, Vollständigkeit oder Aktualität; keine Unterstützung von OpenSDR durch Fintraffic. Finnische Originalnamen (LID 1); 41.260 Orte einschließlich Straßen und Gebieten. Ausgabe: `public/tmc-fi.json`. Die Ausgabe wurde für OpenSDR in JSON konvertiert und mit Namens-, Straßen-, Nachbar- und Gebietsverweisen verknüpft. Herkunft, Originaldatum, Lizenz und Prüfsumme stehen in `europe.json`.

```sh
curl -L 'https://tie.digitraffic.fi/tmc/certified/FI_118_E1_6_17_3.5_LTEF.zip' -o /tmp/tmc-fi-3.5.zip
python3 scripts/import-tmc-locations.py /tmp/tmc-fi-3.5.zip --country FI --language 1 --region-type 8 --source 'https://tie.digitraffic.fi/tmc/certified/FI_118_E1_6_17_3.5_LTEF.zip' --license CC-BY-4.0 --attribution 'Fintraffic / Digitraffic — TMC Finland 3.5, CC BY 4.0; converted for OpenSDR' --output public/tmc-fi.json
python3 scripts/test-tmc-regions.py
npm test
npm run build
```

## Schweiz: ASTRA TMC 7.5

Datenquelle: **Verkehrsdatenplattform (VDP) des Bundesamts für Strassen (ASTRA)**. Datenstand laut `README.DAT`: 30. August 2025; Tabelle 9, ECC E1, Länderkennung 4. Die [Ressource 7.5](https://data.opentransportdata.swiss/dataset/rds-tmc/resource/b1fb7993-6e2b-4825-b386-4e32d79405c1) erlaubt ausdrücklich nichtkommerzielle und kommerzielle Nutzung ohne verpflichtende Quellenangabe. Der konkrete Wortlaut, Abrufdatum und die Prüfsumme sind in `europe.json` festgehalten. Die Quelle wird dennoch genannt. Diese Angabe gilt ausschließlich für 7.5; die anders lizenzierte Version 7.6 wird nicht eingebunden.

Ausgabe: `public/tmc-ch.json`, 21.124 Einträge einschließlich 14.689 Punkten und 26 Kantonen (A8). Originalnamen aus `NAMES.DAT`, LID 4; keine Übersetzung oder Ableitung aus Koordinaten. Für OpenSDR wurden die benötigten Spalten ausgewählt, Namen, Straßen, Nachbarcodes und Gebietsbezüge verknüpft und in UTF-8-JSON konvertiert. Daten ohne Gewähr; keine Unterstützung von OpenSDR durch ASTRA.

```sh
curl -L 'https://data.opentransportdata.swiss/dataset/70c603be-92c8-4581-bab7-d97ab06bb490/resource/b1fb7993-6e2b-4825-b386-4e32d79405c1/download/tmc_location_codes_v7-5.zip' -o /tmp/tmc-ch-7.5.zip
python3 scripts/import-tmc-locations.py /tmp/tmc-ch-7.5.zip --country CH --table 9 --language 4 --region-type 8 --source 'https://data.opentransportdata.swiss/dataset/70c603be-92c8-4581-bab7-d97ab06bb490/resource/b1fb7993-6e2b-4825-b386-4e32d79405c1/download/tmc_location_codes_v7-5.zip' --license 'Non-commercial Allowed / Commercial Allowed / Reference Not Required (resource 7.5)' --attribution 'Datenquelle: Verkehrsdatenplattform (VDP) des Bundesamts fuer Strassen (ASTRA) — TMC Schweiz 7.5; fuer OpenSDR konvertiert' --output public/tmc-ch.json
npm test
npm run build
```

SHA-256 des Originalarchivs: `5ee65aa3ec357a6766c833bc4f04a0e46ff3fde5d25565b837257ba9f47d3379`.

Die Länderkennung ohne Ortstabelle verwendet die E0–E4-Zeilen aus redsea `src/tables.cc` des oben genannten Referenzstands (MIT). Eine bekannte Länderkennung ersetzt keine Ortstabelle. Ohne ECC sind Länderkennungen mehrdeutig; INTER-ROAD übernimmt keine Sender-ECC. Der Regionalfilter verwendet ausschließlich die Gebietsbezüge der Originaldaten, keine Textsuche oder externes Geocoding.
