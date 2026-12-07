# RDS/TMC in OpenSDR

Im aktuellen Entwicklungsstand nach 2.1.2 wird unverschlüsseltes **RDS-TMC / ALERT-C** lokal dekodiert. Die Versionsnummer bleibt bis zum nächsten beauftragten Release unverändert; das bestehende Release 2.1.2 enthält diese Erweiterung noch nicht.

## Bedienung

Neben der Programm-ID steht die **ECC** des Senders als Hexadezimalwert, beispielsweise **E0**. Sie wird aus RDS-Gruppe **1A, Variante 0** übernommen, auch ohne aktiven TMC-Dienst. **—** bedeutet, dass noch keine ECC empfangen wurde; der Hinweis beim Darüberfahren erklärt dies. Nach Frequenz- oder Senderwechsel wird die Anzeige zurückgesetzt. OpenSDR kann eine vom Sender nicht übertragene Kennung nicht ergänzen.

Eine ausdrücklich übertragene TMC-Länderkennung (**LTECC** aus 3A) wird getrennt berücksichtigt und kann von der Sender-ECC abweichen. Bei passender deutscher Ortstabelle zeigt der TMC-Status die tatsächlich für TMC verwendete ECC. Gespeicherte Meldungen behalten ihre ursprünglichen Empfangskennungen.

1. Einen UKW-Sender abstimmen, **WFM** wählen und den Empfang starten.
2. **RDS/TMC → Verkehrsmeldungen** aufklappen. TMC benötigt keine separate Aktivierung.
3. Die Statuszeile zeigt, ob die Dienstkennung empfangen wurde, eine passende Ortstabelle vorhanden ist oder der Dienst verschlüsselt ist. Die erste Meldung kann erst nach Empfang der Dienstinformationen und einer vollständigen Nutzmeldung erscheinen.

TMC und RT+ teilen sich den Verkehrsmeldungsverlauf. Neue Meldungen stehen oben. Beim Darüberfahren erscheinen Empfangsdatum/-zeit, **Quelle: TMC** bzw. **Quelle: RT+** und bei TMC zusätzlich der empfangene Anbietername sowie Dienst-, Ereignis- und Ortscodes. Straßen und Orte erscheinen direkt im Meldungstext, beispielsweise **A5 · Freiburg-Süd: Stau**. Die TMC-Ortsrichtung (+/−) und Ausdehnung stehen im Hinweis; Ortsabschnitte werden ohne eine daraus erfundene Fahrtrichtungsangabe dargestellt.

Fehlt die erweiterte Länderkennung (ECC), verwendet OpenSDR die deutsche Tabelle vorläufig anhand des empfangenen Länder- und Tabellencodes: **Land ?/D** bzw. **?/1** und **Tabelle 1**. Die Bandwahl und deren Ländereinstellung haben keinen Einfluss auf TMC. So erscheint **Ortscode 28995** als **L423 · Mainz-Mombach**, **30748** als **A861 · Rheinfelden** und **39233** als **B521 · Büdingen-Düdelsheim**. Status und Hinweis kennzeichnen die Zuordnung ohne ECC. Eine tatsächlich empfangene abweichende ECC wird nicht überschrieben.

Auch bereits gespeicherte TMC-Meldungen werden aus ihren ursprünglichen Codes neu dargestellt. Empfangszeit, Reihenfolge und Anbieter bleiben erhalten. Die ursprünglichen Empfangsdaten im Verlauf und in JSON-Sicherungen bleiben unverändert.

Je bestätigtem Sendernamen bleiben die letzten **zehn Meldungen** des gemeinsamen Verkehrsbereichs gespeichert, einschließlich ursprünglicher Empfangszeit, Quelle und Zusatzinformationen. Für TMC werden zusätzlich die letzten Inhalte von bis zu **1.024 Meldungskennungen für 24 Stunden** gespeichert. Damit erzeugen auch Sendezyklen mit mehr als zehn Meldungen keine neuen Einträge. Neue oder geänderte Inhalte erscheinen weiterhin, auch bei einer Änderung zurück auf einen früheren Inhalt. Alle Regionen bleiben sichtbar; es gibt keinen geografischen Filter. Die Zuordnung berücksichtigt Dienst, Ort, Richtung und Ereignis-Aktualisierungsklasse. Frequenzwechsel und JSON-Sicherungen stellen Verlauf und Wiederholungsspeicher wieder her. Ein unverändert weitergesendeter RT+-Text wird durch dazwischen empfangene TMC-Gruppen nicht mehrfach eingetragen. Ältere JSON-Dateien bleiben kompatibel, importierte Einstellungen behalten ihren Vorrang.

Die Liste ist ein **Empfangsverlauf**, keine Liste garantiert noch gültiger Verkehrsstörungen. Aufhebungsmeldungen werden als eigene Einträge angezeigt. Die Empfangszeit ist keine vom Anbieter zugesicherte Aktualitäts- oder Ablaufzeit; Dauercodes werden im Hinweis erhalten und nicht in erfundene Ablaufzeitpunkte umgerechnet.

## Unterstützte Daten

- ODA-Ankündigung **3A, AID 0xCD46**, anschließend die angekündigte A-Gruppe (üblicherweise **8A**).
- Dienstinformationen, TMC-Anbietername, Land-/Tabellenkennung und RDS-ECC aus 1A. Länderinformationen des TMC-Dienstes werden berücksichtigt; die deutsche Tabelle wird bei passenden Kennungen verwendet. Fehlt nur die ECC, erfolgt die Zuordnung vorläufig anhand von Länder- und Tabellencode.
- Einzelgruppenmeldungen und vollständig zusammengesetzte Mehrgruppenmeldungen mit bis zu fünf Gruppen. Kontinuitätskennungen werden getrennt geführt; fehlende, vertauschte, widersprüchliche oder veraltete Fragmente sowie abgebrochene Zusatzfelder werden verworfen. Ein PI-, Dienst-, Länder- oder Tabellenwechsel verwirft angefangene Meldungen.
- Ereignisse, Zusatzereignisse, Mengenangaben, Zusatztexte, Abschnittslänge, Geschwindigkeit, Umleitungsempfehlung, explizite Anfangs-/Endzeitangaben, Umleitungsorte und Ziele. Informationsblöcke bleiben getrennt. Unbekannte Ereignisse, reservierte Zusatzfelder und Querverweise erscheinen als Codes.
- **INTER-ROAD:** Werte von 64512 bis 65532 verweisen auf eine andere Länder-/Ortstabelle. **64777 = 0xFD09** bedeutet Länderkennung **4**, Tabelle **9**. Der tatsächliche Ortscode steht in den ersten 16 Nutzbits der Folgegruppe; erst danach beginnen Zusatzfelder. Die Sender-ECC wird nicht auf dieses Zielland übertragen. Fehlt die passende Zieltabelle, erscheint der tatsächliche Ortscode mit der Zielkennung. Alte, fehlerhaft dekodierte Verläufe zeigen den Tabellenverweis und warten auf erneuten Empfang; ihre vermeintlichen Zeit-/Längenangaben werden nicht mehr angezeigt.
- **BASt LCL 22.0**: 51.902 Orte einschließlich Straßen, Abschnitten, Gebieten und 38.387 Punkten; positive/negative Nachbarn zur Auflösung der Ausdehnung.
- **BASt ECL 4.01**: 1.552 Ereignisse und 233 Zusatztexte. Meldungstexte sind Deutsch bzw. Englisch; die französische und italienische Oberfläche verwendet für diese externen Ereignis-/Zusatztexte Englisch. Namen aus der deutschen Ortstabelle bleiben unverändert.

Die Tabellen sind bereits in `assets/tmc.js` enthalten. Es gibt keine TMC-Serverabfrage, kein Nachladen von Karten und keine Übertragung empfangener Meldungen. Der Start über `file://` benötigt deshalb ebenfalls keine zusätzliche Datenverbindung.

## Grenzen und Prüfung

- Verschlüsselte Dienste werden erkannt und **nicht entschlüsselt**. Es werden keine Schlüssel verwendet. Das betrifft insbesondere entsprechend gekennzeichnete kommerzielle Dienste.
- Für abweichende Länderkennungen oder unbekannte Tabellen werden Ortscodes samt Land und Tabelle angezeigt. Ohne ECC ist die Zuordnung nicht weltweit eindeutig: Länder- und Tabellencodes können sich in anderen Ländern wiederholen. Nur eine einzige passende lokale Tabelle wird dann vorläufig verwendet. Mehrdeutige Zuordnungen bleiben als Codes sichtbar. **64777 ist kein deutscher Ortscode**, sondern der oben beschriebene Tabellenverweis.
- LCL 22.0 ist der letzte von der BASt veröffentlichte deutsche Stand. Spätere Änderungen am Straßennetz sind darin nicht enthalten. RDS überträgt hier keine zuverlässig prüfbare Editionsnummer; im Hinweis ist deshalb der verwendete Tabellenstand genannt.
- RT+ bleibt für die vorhandenen Titel- und Wetterbereiche zuständig. TMC-Warnungen zu Glätte, Nebel usw. sind Verkehrsmeldungen, keine allgemeinen Wettervorhersagen. **DAB/TPEG** wird durch diese Erweiterung nicht implementiert.
- Tests prüfen unter anderem CRC-Weitergabe, Einzel-/Mehrgruppen, unabhängige Empfangsvektoren aus redsea, Verschlüsselung, Senderwechsel, Ortszuordnung, Wiederholungen und die JSON-Wiederherstellung. Ein Live-Test mit einem angeschlossenen Empfänger steht aus. Das vorhandene Testsignal enthält weiterhin RDS/RT, keine TMC-Verkehrslage.

Quellen, Lizenznachweise und reproduzierbare Datenkonvertierung: [third_party/tmc/README.md](third_party/tmc/README.md).

## Weitere europäische Ortstabellen

Der Decoder und Build unterstützen mehrere Ortstabellen mit getrennter ECC, Länderkennung, Tabellennummer und Datenversion. **Mitgeliefert wird derzeit weiterhin ausschließlich Deutschland.** Die technische Unterstützung für weitere Tabellen ersetzt weder die Originaldaten noch deren Weitergaberechte. Frankreich, Schweiz und die übrigen europäischen Länder sind noch nicht vollständig eingebunden.

Offizielle Anlaufstellen für weitere Daten:

| Land | Datenquelle | Stand der Einbindung |
| --- | --- | --- |
| Deutschland | [BASt](https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/location-code-list.html) | LCL 22.0 mitgeliefert, CC BY 4.0 |
| Frankreich | [Bison Futé](https://www.bison-fute.gouv.fr/imprimer,article11462.html) | Originalarchiv und Weitergabebedingungen noch einzubinden |
| Schweiz | [opentransportdata.swiss](https://data.opentransportdata.swiss/dataset/rds-tmc) | Datenzugriff nicht erfolgt; [Nutzungsbedingungen](https://opentransportdata.swiss/en/tac-fedro/) vor Weitergabe prüfen |
| Finnland | [Fintraffic/Digitraffic](https://www.digitraffic.fi/tieliikenne/paikannusnimisto/) | Originalarchiv und Lizenznachweis noch einzubinden |
| Schweden | [Trafikverket](https://bransch.trafikverket.se/en/startpage/operations/Operations-road/Traffic-information/The-Swedish-Location-Table-for-TMC/) | Originalarchiv und Lizenznachweis noch einzubinden |
| Italien | [CCISS](https://www.cciss.it/web/cciss/database-rds-tmc) | Originalarchiv und Weitergabebedingungen noch einzubinden |

Lokale ISO-DAT-Archive können mit `scripts/import-tmc-locations.py` konvertiert werden. Das Skript liest ECC, Länderkennung, Tabellennummer und Version aus `COUNTRIES.DAT` und `LOCATIONDATASETS.DAT`; es fordert Quelle, Lizenzangabe und Namensnennung ausdrücklich als Parameter. Bei mehreren Datensätzen oder Sprachen müssen `--directory`, `--table` bzw. `--language` die Auswahl eindeutig machen. `--encoding` unterstützt etwa ältere Windows-1252-Dateien. Der Import erteilt keine Nutzungsrechte.

Ausgaben unter `public/tmc-xx.json` oder `public/tmc-xx-9.json` werden beim nächsten `npm run build` lokal eingebunden. `xx` ist der zweibuchstabige Ländercode. Die deutsche Ereignistabelle bleibt für alle Länder gemeinsam. Bei sich überschneidenden ECC-/Länder-/Tabellenkennungen bricht der Build ab. Für ein tatsächlich zusätzlich ausgeliefertes Archiv sind auch die Lizenznachweise in `THIRD_PARTY_NOTICES.md` zu ergänzen. `python3 scripts/import-tmc-locations.py --help` zeigt alle Parameter.
