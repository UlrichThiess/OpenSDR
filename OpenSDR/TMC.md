# RDS/TMC in OpenSDR

Im aktuellen Entwicklungsstand nach 2.1.2 wird unverschlüsseltes **RDS-TMC / ALERT-C** lokal dekodiert. Die Versionsnummer bleibt bis zum nächsten beauftragten Release unverändert; das bestehende Release 2.1.2 enthält diese Erweiterung noch nicht.

## Bedienung

Neben der Programm-ID steht die **ECC** des Senders als Hexadezimalwert, beispielsweise **E0**. Sie wird aus RDS-Gruppe **1A, Variante 0** übernommen, auch ohne aktiven TMC-Dienst. **—** bedeutet, dass noch keine ECC empfangen wurde; der Hinweis beim Darüberfahren erklärt dies. Nach Frequenz- oder Senderwechsel wird die Anzeige zurückgesetzt. OpenSDR kann eine vom Sender nicht übertragene Kennung nicht ergänzen.

Eine ausdrücklich übertragene TMC-Länderkennung (**LTECC** aus 3A) wird getrennt berücksichtigt und kann von der Sender-ECC abweichen. Gespeicherte Meldungen behalten ihre ursprünglichen Empfangskennungen.

1. Einen UKW-Sender abstimmen, **WFM** wählen und den Empfang starten.
2. **TMC** aufklappen. Das eigene Fenster liegt standardmäßig eingeklappt direkt unter **RDS**; auch bestehende Layouts erhalten es dort. TMC benötigt keine separate Aktivierung.
3. Die erste Meldung erscheint nach Empfang der Dienstinformationen und einer vollständigen Nutzmeldung. Die zusätzliche TMC-Statuszeile, der allgemeine RT+-Erklärungstext und der Zähler empfangener RDS-Gruppen werden nicht angezeigt.

TMC hat einen eigenen Verlauf mit Länder- und Regionalfilter. RT+-Verkehrsmeldungen bleiben im RDS-Fenster. Dessen Abschnitte **Titel / Interpret**, **Wetter** und **Verkehrsmeldungen** erscheinen nur, wenn für den Sender entsprechende empfangene Meldungen vorliegen; gespeicherte Meldungen zählen ebenfalls. Neue Meldungen stehen oben. Beim Darüberfahren erscheinen bei TMC ausschließlich Empfangsdatum und Uhrzeit. RT+-Meldungen behalten zusätzlich **Quelle: RT+**. Straßen und Orte erscheinen direkt im Meldungstext, beispielsweise **A5 · Freiburg-Süd: Stau**. Ortsabschnitte werden ohne eine daraus erfundene Fahrtrichtungsangabe dargestellt. Technische Kennungen und die Herkunft der Ortstabelle bleiben intern und in den gespeicherten Daten erhalten.

Fehlt die erweiterte Länderkennung (ECC), verwendet OpenSDR die deutsche Tabelle vorläufig anhand des empfangenen Länder- und Tabellencodes: **Land ?/D** bzw. **?/1** und **Tabelle 1**. Die Bandwahl und deren Ländereinstellung haben keinen Einfluss auf TMC. So erscheint **Ortscode 28995** als **L423 · Mainz-Mombach**, **30748** als **A861 · Rheinfelden** und **39233** als **B521 · Büdingen-Düdelsheim**. Eine tatsächlich empfangene abweichende ECC wird nicht überschrieben.

Auch bereits gespeicherte TMC-Meldungen werden aus ihren ursprünglichen Codes neu dargestellt. Empfangszeit, Reihenfolge und Anbieter bleiben erhalten. Die ursprünglichen Empfangsdaten bleiben erhalten; aufgehobene Meldungen werden entfernt. Alte gemeinsame Verläufe werden beim Laden anhand ihrer Quelle auf RDS und TMC aufgeteilt.

Je bestätigtem Sendernamen bleiben jeweils die letzten **zehn Meldungen** des TMC- und des RT+-Verkehrsbereichs gespeichert, einschließlich ursprünglicher Empfangszeit, Quelle und Zusatzinformationen. Für TMC werden zusätzlich die letzten Inhalte von bis zu **1.024 Meldungskennungen für 24 Stunden** gespeichert. Damit erzeugen auch Sendezyklen mit mehr als zehn Meldungen keine neuen Einträge. Neue oder geänderte Inhalte erscheinen weiterhin, auch bei einer Änderung zurück auf einen früheren Inhalt. Standardmäßig bleiben alle Regionen sichtbar. Der Filter begrenzt nur die Anzeige innerhalb dieses Verlaufs, nicht den Empfang und die Speicherung. Es bleiben insgesamt zehn TMC-Einträge pro Sender, nicht zehn pro ausgewählter Region. Die Zuordnung berücksichtigt Dienst, Ort, Richtung und Ereignis-Aktualisierungsklasse. Frequenzwechsel und JSON-Sicherungen stellen Verlauf und Wiederholungsspeicher wieder her. Ein unverändert weitergesendeter RT+-Text wird durch dazwischen empfangene TMC-Gruppen nicht mehrfach eingetragen. Ältere JSON-Dateien bleiben kompatibel, importierte Einstellungen behalten ihren Vorrang.

Die Liste ist ein **Empfangsverlauf**, keine Liste garantiert noch gültiger Verkehrsstörungen. Stille Aufhebungen („Meldung aufgehoben“) entfernen alle älteren Versionen des zugehörigen Vorfalls anhand von Dienst, Ort, Richtung und Ereignis-Aktualisierungsklasse. Die Aufhebung selbst wird nicht angezeigt. Auch alte gespeicherte Aufhebungen und zugehörige ältere Einträge werden bereinigt; ein später erneut gemeldeter Vorfall bleibt sichtbar. Die Empfangszeit ist keine vom Anbieter zugesicherte Aktualitäts- oder Ablaufzeit; Dauercodes werden intern erhalten und nicht in erfundene Ablaufzeitpunkte umgerechnet.

## Länder- und Regionalfilter

Im **TMC-Fenster** stehen **Land**, **Region** und **Ohne Ortszuordnung anzeigen**. Standard ist **Alle Länder / Alle Regionen** mit eingeschalteten unzugeordneten Meldungen. Beim Länderwechsel wird die Region zurückgesetzt. Die Auswahl wird lokal und in Einstellungssicherungen gespeichert; bereits gespeicherte Meldungen werden sofort entsprechend angezeigt. Zeiten, Reihenfolge und Wiederholungserkennung bleiben erhalten. RT+-Verkehrsmeldungen im RDS-Fenster bleiben von diesem Filter unabhängig.

Das Land stammt aus den empfangenen TMC-Länderkennungen (ECC/LTECC und Länderkennung), niemals aus Bandwahl oder eingestelltem Empfangsland. Damit lassen sich auch Meldungen eines Landes filtern, dessen Ortsnamen noch nicht eingebunden sind. Fehlt die ECC, wird nur eine eindeutig passende lokale Tabelle vorläufig verwendet. Bei INTER-ROAD zählt die Zielkennung; die ECC des Senders wird dafür nicht übernommen. Ein nicht eindeutig ermittelbares Land bleibt unbekannt.

Regionen werden aus den Gebietsverweisen der jeweiligen Ortstabelle übernommen: in Deutschland die 16 Bundesländer (A7), in Finnland die 20 Regionen des Tabellenstands (A8). Straßen und Abschnitte können mehreren Regionen zugeordnet sein; eine auflösbare Ausdehnung über eine Regionsgrenze berücksichtigt beide Seiten. Fehlende Gebietsverweise werden nicht anhand von Ortsnamen oder Koordinaten geraten. Für Länder ohne lokale Gebietsdaten bleibt die Regionsauswahl gesperrt.

**Ohne Ortszuordnung anzeigen** erhält unbestimmte Meldungen auch bei aktivem Filter. Ein bekanntes anderes Land wird dabei nicht eingeblendet. Innerhalb des gewählten Landes bleiben Meldungen ohne bestimmbaren Regionalbezug sichtbar, solange die Option eingeschaltet ist.

## Unterstützte Daten

- ODA-Ankündigung **3A, AID 0xCD46**, anschließend die angekündigte A-Gruppe (üblicherweise **8A**).
- Dienstinformationen, TMC-Anbietername, Land-/Tabellenkennung und RDS-ECC aus 1A. Länderinformationen des TMC-Dienstes werden berücksichtigt; die deutsche Tabelle wird bei passenden Kennungen verwendet. Fehlt nur die ECC, erfolgt die Zuordnung vorläufig anhand von Länder- und Tabellencode.
- Einzelgruppenmeldungen und vollständig zusammengesetzte Mehrgruppenmeldungen mit bis zu fünf Gruppen. Kontinuitätskennungen werden getrennt geführt; fehlende, vertauschte, widersprüchliche oder veraltete Fragmente sowie abgebrochene Zusatzfelder werden verworfen. Ein PI-, Dienst-, Länder- oder Tabellenwechsel verwirft angefangene Meldungen.
- Ereignisse, Zusatzereignisse, Mengenangaben, Zusatztexte, Abschnittslänge, Geschwindigkeit, Umleitungsempfehlung, explizite Anfangs-/Endzeitangaben, Umleitungsorte und Ziele. Informationsblöcke bleiben getrennt. Unbekannte Ereignisse, reservierte Zusatzfelder und Querverweise erscheinen als Codes.
- **INTER-ROAD:** Werte von 64512 bis 65532 verweisen auf eine andere Länder-/Ortstabelle. **64777 = 0xFD09** bedeutet Länderkennung **4**, Tabelle **9**. Der tatsächliche Ortscode steht in den ersten 16 Nutzbits der Folgegruppe; erst danach beginnen Zusatzfelder. Die Sender-ECC wird nicht auf dieses Zielland übertragen. Fehlt die passende Zieltabelle, erscheint der tatsächliche Ortscode mit der Zielkennung. Alte, fehlerhaft dekodierte Verläufe zeigen den Tabellenverweis und warten auf erneuten Empfang; ihre vermeintlichen Zeit-/Längenangaben werden nicht mehr angezeigt.
- **BASt LCL 22.0**: 51.902 Orte einschließlich Straßen, Abschnitten, Gebieten und 38.387 Punkten; positive/negative Nachbarn zur Auflösung der Ausdehnung.
- **Fintraffic Finland 3.5**: 41.260 Orte, Straßen, Abschnitte und Gebiete; finnische Originalnamen, Kennungen E1/6 und Tabelle 17.
- **BASt ECL 4.01**: 1.552 Ereignisse und 233 Zusatztexte. Meldungstexte sind Deutsch bzw. Englisch; die französische und italienische Oberfläche verwendet für diese externen Ereignis-/Zusatztexte Englisch. Namen aus der deutschen Ortstabelle bleiben unverändert.

Die Tabellen sind bereits in `assets/tmc.js` enthalten. Es gibt keine TMC-Serverabfrage, kein Nachladen von Karten und keine Übertragung empfangener Meldungen. Der Start über `file://` benötigt deshalb ebenfalls keine zusätzliche Datenverbindung.

## Grenzen und Prüfung

- Verschlüsselte Dienste werden erkannt und **nicht entschlüsselt**. Es werden keine Schlüssel verwendet. Das betrifft insbesondere entsprechend gekennzeichnete kommerzielle Dienste.
- Für abweichende Länderkennungen oder unbekannte Tabellen werden Ortscodes samt Land und Tabelle angezeigt. Ohne ECC ist die Zuordnung nicht weltweit eindeutig: Länder- und Tabellencodes können sich in anderen Ländern wiederholen. Nur eine einzige passende lokale Tabelle wird dann vorläufig verwendet. Mehrdeutige Zuordnungen bleiben als Codes sichtbar. **64777 ist kein deutscher Ortscode**, sondern der oben beschriebene Tabellenverweis.
- Die finnische zertifizierte Tabelle 3.5 stammt vom 31. Juli 2024; spätere Straßenänderungen sind nicht enthalten. Die Länderwahl des Filters ist keine Zusage, dass für jedes Land Ortsnamen verfügbar sind.
- LCL 22.0 ist der letzte von der BASt veröffentlichte deutsche Stand. Spätere Änderungen am Straßennetz sind darin nicht enthalten. RDS überträgt hier keine zuverlässig prüfbare Editionsnummer; der verwendete Tabellenstand wird intern erhalten.
- RT+ bleibt für die vorhandenen Titel- und Wetterbereiche zuständig. TMC-Warnungen zu Glätte, Nebel usw. sind Verkehrsmeldungen, keine allgemeinen Wettervorhersagen. **DAB/TPEG** wird durch diese Erweiterung nicht implementiert.
- Tests prüfen unter anderem CRC-Weitergabe, Einzel-/Mehrgruppen, unabhängige Empfangsvektoren aus redsea, Verschlüsselung, Senderwechsel, Ortszuordnung, Wiederholungen und die JSON-Wiederherstellung. Ein Live-Test mit einem angeschlossenen Empfänger steht aus. Das vorhandene Testsignal enthält weiterhin RDS/RT, keine TMC-Verkehrslage.

Quellen, Lizenznachweise und reproduzierbare Datenkonvertierung: [third_party/tmc/README.md](third_party/tmc/README.md).

## Weitere europäische Ortstabellen

Der Decoder und Build unterstützen mehrere Ortstabellen mit getrennter ECC, Länderkennung, Tabellennummer und Datenversion. **Mitgeliefert werden Deutschland und Finnland.** Die technische Unterstützung für weitere Tabellen ersetzt weder die Originaldaten noch deren Weitergaberechte. Frankreich, Schweiz und die übrigen europäischen Länder sind noch nicht vollständig eingebunden.

Offizielle Anlaufstellen für weitere Daten:

| Land | Datenquelle | Stand der Einbindung |
| --- | --- | --- |
| Deutschland | [BASt](https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/location-code-list.html) | LCL 22.0 mitgeliefert, CC BY 4.0 |
| Frankreich | [Bison Futé](https://www.bison-fute.gouv.fr/imprimer,article11462.html) | Version 12.1 nur auf E-Mail-Anfrage; nicht enthalten |
| Schweiz | [opentransportdata.swiss](https://data.opentransportdata.swiss/dataset/rds-tmc/resource/92268dac-e915-48e6-9b4e-8b7ca61192b6) | Version 7.6: Ressource kennzeichnet kommerzielle Nutzung als genehmigungspflichtig und verlangt Quellenangabe. Keine uneingeschränkte Weitergabe angenommen; nicht enthalten |
| Finnland | [Fintraffic/Digitraffic](https://www.digitraffic.fi/tieliikenne/paikannusnimisto/) | Zertifizierte Tabelle 3.5 mitgeliefert, CC BY 4.0 |
| Schweden | [Trafikverket](https://bransch.trafikverket.se/en/startpage/operations/Operations-road/Traffic-information/The-Swedish-Location-Table-for-TMC/) | Registrierung vor Datenbereitstellung; nicht enthalten |
| Italien | [CCISS](https://www.cciss.it/web/cciss/database-rds-tmc) | Version 4.8 verlinkt; Archiv/Lizenzprüfung noch offen, nicht enthalten |
| Norwegen | [Statens vegvesen](https://dataut.vegvesen.no/en/dataset/rds-tmc-lokasjonstabell-og-hendelsesliste) | Version 6.0 unter NLOD gelistet; Archivabruf nicht abgeschlossen, nicht enthalten |

Lokale ISO-DAT-Archive können mit `scripts/import-tmc-locations.py` konvertiert werden. Das Skript liest ECC, Länderkennung, Tabellennummer und Version aus `COUNTRIES.DAT` und `LOCATIONDATASETS.DAT`; es fordert Quelle, Lizenzangabe und Namensnennung ausdrücklich als Parameter. Bei mehreren Datensätzen oder Sprachen müssen `--directory`, `--table` bzw. `--language` die Auswahl eindeutig machen. `--encoding` unterstützt etwa ältere Windows-1252-Dateien. `--region-type` wählt den Gebietstyp der Regionsauswahl (Standard A7, Finnland A8). Der Import erteilt keine Nutzungsrechte.

Ausgaben unter `public/tmc-xx.json` oder `public/tmc-xx-9.json` werden beim nächsten `npm run build` lokal eingebunden. `xx` ist der zweibuchstabige Ländercode. Die deutsche Ereignistabelle bleibt für alle Länder gemeinsam. Bei sich überschneidenden ECC-/Länder-/Tabellenkennungen bricht der Build ab. Für ein tatsächlich zusätzlich ausgeliefertes Archiv sind auch die Lizenznachweise in `THIRD_PARTY_NOTICES.md` zu ergänzen. `python3 scripts/import-tmc-locations.py --help` zeigt alle Parameter.
