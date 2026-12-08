# RDS/TMC in OpenSDR

Seit Release **2.2.1** wird unverschlüsseltes **RDS-TMC / ALERT-C** lokal dekodiert.

## Bedienung

Neben der Programm-ID steht die **ECC** des Senders als Hexadezimalwert, beispielsweise **E0**. Sie wird aus RDS-Gruppe **1A, Variante 0** übernommen, auch ohne aktiven TMC-Dienst. **—** bedeutet, dass noch keine ECC empfangen wurde; der Hinweis beim Darüberfahren erklärt dies. Nach Frequenz- oder Senderwechsel wird die Anzeige zurückgesetzt. OpenSDR kann eine vom Sender nicht übertragene Kennung nicht ergänzen.

Eine ausdrücklich übertragene TMC-Länderkennung (**LTECC** aus 3A) wird getrennt berücksichtigt und kann von der Sender-ECC abweichen. Die Zuordnung erfolgt aus den empfangenen Kennungen, unabhängig von der Bandwahl.

1. Einen UKW-Sender abstimmen, **WFM** wählen und den Empfang starten.
2. **TMC** aufklappen. Das eigene Fenster liegt standardmäßig eingeklappt direkt unter **RDS**; auch bestehende Layouts erhalten es dort. TMC benötigt keine separate Aktivierung.
3. Die erste Meldung erscheint nach Empfang der Dienstinformationen und einer vollständigen Nutzmeldung. Die zusätzliche TMC-Statuszeile, der allgemeine RT+-Erklärungstext und der Zähler empfangener RDS-Gruppen werden nicht angezeigt.

TMC hat einen eigenen Verlauf mit dem Label **Regionen** vor der Auswahl. Die Landauswahl und die Checkbox für nicht zugeordnete Meldungen entfallen. RT+-Verkehrsmeldungen bleiben im RDS-Fenster. Dessen Abschnitte **Titel / Interpret**, **Wetter** und **Verkehrsmeldungen** erscheinen nur, wenn für den Sender entsprechende empfangene Meldungen vorliegen; gespeicherte Musiktitel zählen ebenfalls. Radiotext, Wetter und RT+-Verkehr zeigen jeweils die letzten zehn Meldungen des laufenden Empfangs und werden beim Senderwechsel geleert. RDS-Meldungen stehen mit dem neuesten Eintrag oben; erkannte RT+-Musiktexte werden aus dem allgemeinen Radiotext entfernt, auch bei verspäteten Kennungen. Beim Darüberfahren erscheinen bei TMC ausschließlich Empfangsdatum und Uhrzeit. RT+-Meldungen behalten zusätzlich **Quelle: RT+**. Straßen und Orte erscheinen direkt im Meldungstext, beispielsweise **A5 · Freiburg-Süd: Stau**. Ortsabschnitte werden ohne eine daraus erfundene Fahrtrichtungsangabe dargestellt. Technische Kennungen und die Herkunft der Ortstabelle bleiben nur im Arbeitsspeicher erhalten.

Fehlt die erweiterte Länderkennung (ECC), verwendet OpenSDR die deutsche Tabelle vorläufig anhand des empfangenen Länder- und Tabellencodes: **Land ?/D** bzw. **?/1** und **Tabelle 1**. Die Bandwahl und deren Ländereinstellung haben keinen Einfluss auf TMC. So erscheint **Ortscode 28995** als **L423 · Mainz-Mombach**, **30748** als **A861 · Rheinfelden** und **39233** als **B521 · Büdingen-Düdelsheim**. Eine tatsächlich empfangene abweichende ECC wird nicht überschrieben.

TMC-Meldungen sind **nicht auf zehn Einträge begrenzt**. Die Liste zeigt zuerst bekannte Orte des empfangenen TMC-Landes, danach bekannte Orte anderer Länder. Bei Auslandsmeldungen steht der Ländername in der Oberflächensprache davor, beispielsweise **Schweiz · A2 · Liestal** oder **Frankreich · A35 · …**, soweit die Ortsdaten verfügbar sind. Beide Gruppen sind nach A-, B-, K- und L-Straßen und deren Nummer sortiert, anschließend folgen weitere Straßen und benannte Gebiete. **Unbekannte Ortscodes stehen ganz am Ende**, auch wenn ihr Land bekannt ist. Länder werden nur anhand der empfangenen Kennungen bzw. einer eindeutig passenden Tabelle zugeordnet. Die zuletzt neu empfangene sichtbare Meldung ist unabhängig von der Straßenposition grün. Maßgeblich ist die Empfangsreihenfolge, auch wenn die Systemuhr korrigiert wird. Neue Inhalte ersetzen den älteren Stand desselben Vorfalls. Bereits empfangene Fassungen werden sofort verworfen, auch wenn zwischenzeitlich eine andere Fassung eingetroffen ist; Wiederholungen ändern weder Empfangszeit noch grüne Markierung. Die Zuordnung berücksichtigt Dienst, Ort, Richtung und Ereignis-Aktualisierungsklasse. Liste und Wiederholungserkennung gelten ausschließlich für den laufenden Empfang und werden bei Frequenz-/Senderwechsel oder Neustart geleert. TMC-Meldungen und Wiederholungsdaten werden weder lokal noch in Einstellungssicherungen gespeichert.

Dauerhaft gespeichert werden nur die letzten **zehn Titel/Interpreten je bestätigtem Sendernamen**, einschließlich Empfangszeit und Frequenzzuordnung. Alte lokale Verläufe und JSON-Sicherungen übernehmen ebenfalls nur die Musiktitel; enthaltene TMC-, Radiotext-, Wetter- und Verkehrsdaten werden verworfen. Importierte Einstellungen behalten ihren Vorrang.

Die Liste ist ein **Empfangsverlauf**, keine Liste garantiert noch gültiger Verkehrsstörungen. Stille Aufhebungen („Meldung aufgehoben“) entfernen alle älteren Versionen des zugehörigen Vorfalls anhand von Dienst, Ort, Richtung und Ereignis-Aktualisierungsklasse. Die Aufhebung wird sofort angewendet, auch bei wiederholter Ausstrahlung, und selbst nicht angezeigt. Bereits empfangene Fassungen bleiben im Wiederholungsspeicher und können den entfernten Vorfall nicht wieder einblenden. Bislang unbekannte Inhalte werden weiterhin als neue Meldung angenommen. Wird die grüne Meldung aufgehoben, wird die zuletzt neu empfangene verbliebene sichtbare Meldung grün. Die Empfangszeit ist keine vom Anbieter zugesicherte Aktualitäts- oder Ablaufzeit; Dauercodes werden intern erhalten und nicht in erfundene Ablaufzeitpunkte umgerechnet.

## Regionalfilter

Im **TMC-Fenster** steht nur noch **Region**. Die Auswahl zeigt automatisch die Regionen des empfangenen TMC-Landes. Das Land stammt aus ECC/LTECC, Länderkennung und gegebenenfalls einer eindeutig passenden Ortstabelle, niemals aus der Bandwahl. Solange das Land unbekannt ist oder regionale Daten fehlen, bleibt die Auswahl gesperrt und alle Meldungen sichtbar. Bei später empfangener ECC wird sie automatisch aktualisiert.

Standard ist **Alle Regionen**. Bei Auswahl einer Region werden ausschließlich Meldungen anderer bekannter Regionen desselben Landes ausgeblendet. **Ausländische Meldungen sowie Meldungen ohne zugeordnetes Land oder ohne Regionszuordnung bleiben immer sichtbar.** RT+-Verkehrsmeldungen im RDS-Fenster sind davon unabhängig. Die Regionspräferenz wird je Land lokal und in Einstellungssicherungen gespeichert. Ein Senderwechsel leert die Meldungen und bestimmt das Land neu.

Bei INTER-ROAD wird das Zielland der einzelnen Meldung berücksichtigt, ohne das Land der Regionsauswahl zu ändern. Die ECC des Senders wird nicht auf ein fremdes Ziel übertragen; nicht eindeutig bestimmbare Zuordnungen bleiben unbekannt und sichtbar.

Regionen stammen aus den Gebietsverweisen der Ortstabelle: in Deutschland die 16 Bundesländer (A7), in Finnland die 20 Regionen des Tabellenstands (A8) und in der Schweiz die 26 Kantone (A8). Straßen und Abschnitte können mehreren Regionen zugeordnet sein; eine auflösbare Ausdehnung über eine Regionsgrenze berücksichtigt beide Seiten. Fehlende Gebietsverweise werden nicht anhand von Ortsnamen oder Koordinaten geraten.

## Unterstützte Daten

- ODA-Ankündigung **3A, AID 0xCD46**, anschließend die angekündigte A-Gruppe (üblicherweise **8A**).
- Dienstinformationen, TMC-Anbietername, Land-/Tabellenkennung und RDS-ECC aus 1A. Länderinformationen des TMC-Dienstes werden berücksichtigt; die deutsche Tabelle wird bei passenden Kennungen verwendet. Fehlt nur die ECC, erfolgt die Zuordnung vorläufig anhand von Länder- und Tabellencode.
- Einzelgruppenmeldungen und vollständig zusammengesetzte Mehrgruppenmeldungen mit bis zu fünf Gruppen. Kontinuitätskennungen werden getrennt geführt; fehlende, vertauschte, widersprüchliche oder veraltete Fragmente sowie abgebrochene Zusatzfelder werden verworfen. Ein PI-, Dienst-, Länder- oder Tabellenwechsel verwirft angefangene Meldungen.
- Ereignisse, Zusatzereignisse, Mengenangaben, Zusatztexte, Abschnittslänge, Geschwindigkeit, Umleitungsempfehlung, explizite Anfangs-/Endzeitangaben, Umleitungsorte und Ziele. Informationsblöcke bleiben getrennt. Unbekannte Ereignisse, reservierte Zusatzfelder und Querverweise erscheinen als Codes.
- **INTER-ROAD:** Werte von 64512 bis 65532 verweisen auf eine andere Länder-/Ortstabelle. **64777 = 0xFD09** bedeutet Länderkennung **4**, Tabelle **9**. Der tatsächliche Ortscode steht in den ersten 16 Nutzbits der Folgegruppe; erst danach beginnen Zusatzfelder. Die Sender-ECC wird nicht auf dieses Zielland übertragen. Fehlt die passende Zieltabelle, erscheint der tatsächliche Ortscode mit der Zielkennung. Alte gespeicherte TMC-Verläufe werden nicht übernommen; ein unvollständiger Tabellenverweis wartet auf erneuten Empfang.
- **BASt LCL 22.0**: 51.902 Orte einschließlich Straßen, Abschnitten, Gebieten und 38.387 Punkten; positive/negative Nachbarn zur Auflösung der Ausdehnung.
- **Fintraffic Finland 3.5**: 41.260 Orte, Straßen, Abschnitte und Gebiete; finnische Originalnamen, Kennungen E1/6 und Tabelle 17.
- **ASTRA Schweiz 7.5**: 21.124 Orte, Straßen, Abschnitte und Gebiete; Originalnamen aus NAMES.DAT (LID 4), Kennungen E1/4 und Tabelle 9. Auch ohne ECC und bei INTER-ROAD-Ziel 64777 werden beispielsweise **10425 = A2 · Liestal** und **10083 = A3 · Verzweigung Wiese** aufgelöst. Bei direktem Schweizer Empfang zeigt die Regionsauswahl die 26 Kantone; bei einer Schweizer Meldung über einen deutschen Sender bleibt sie beim Empfangsland.
- **BASt ECL 4.01**: 1.552 Ereignisse und 233 Zusatztexte. Meldungstexte sind Deutsch bzw. Englisch; die französische und italienische Oberfläche verwendet für diese externen Ereignis-/Zusatztexte Englisch. Namen aus der deutschen Ortstabelle bleiben unverändert.

Die Tabellen sind bereits in `assets/tmc.js` enthalten. Es gibt keine TMC-Serverabfrage, kein Nachladen von Karten und keine Übertragung empfangener Meldungen. Der Start über `file://` benötigt deshalb ebenfalls keine zusätzliche Datenverbindung.

## Grenzen und Prüfung

- Verschlüsselte Dienste werden erkannt und **nicht entschlüsselt**. Es werden keine Schlüssel verwendet. Das betrifft insbesondere entsprechend gekennzeichnete kommerzielle Dienste.
- Für abweichende Länderkennungen oder unbekannte Tabellen werden Ortscodes samt Land und Tabelle angezeigt. Ohne ECC ist die Zuordnung nicht weltweit eindeutig: Länder- und Tabellencodes können sich in anderen Ländern wiederholen. Nur eine einzige passende lokale Tabelle wird dann vorläufig verwendet. Mehrdeutige Zuordnungen bleiben als Codes sichtbar. **64777 ist kein deutscher Ortscode**, sondern der oben beschriebene Tabellenverweis.
- Die finnische zertifizierte Tabelle 3.5 stammt vom 31. Juli 2024; spätere Straßenänderungen sind nicht enthalten. Die automatische Ländererkennung bedeutet nicht, dass für jedes Land Ortsnamen verfügbar sind.
- Die Schweizer Tabelle 7.5 hat den Datenstand 30. August 2025. Version 7.6 wird wegen abweichender Nutzungsbedingungen nicht mitgeliefert. Endet eine Nachbarkette, bleibt die Ausdehnung ausdrücklich unvollständig; fehlende Streckenabschnitte werden nicht ergänzt.
- LCL 22.0 ist der letzte von der BASt veröffentlichte deutsche Stand. Spätere Änderungen am Straßennetz sind darin nicht enthalten. RDS überträgt hier keine zuverlässig prüfbare Editionsnummer; der verwendete Tabellenstand wird intern erhalten.
- RT+ bleibt für die vorhandenen Titel- und Wetterbereiche zuständig. TMC-Warnungen zu Glätte, Nebel usw. sind Verkehrsmeldungen, keine allgemeinen Wettervorhersagen. **DAB/TPEG2-TEC** wird durch den separaten [TPEG-Decoder](TPEG.md) im selben Fenster angezeigt.
- Tests prüfen unter anderem CRC-Weitergabe, Einzel-/Mehrgruppen, unabhängige Empfangsvektoren aus redsea, Verschlüsselung, Senderwechsel, Ortszuordnung, Wiederholungen, 1.100 Meldungen ohne Begrenzung sowie die Speicherung ausschließlich von Musiktiteln. Ein Live-Test mit einem angeschlossenen Empfänger steht aus. Das vorhandene Testsignal enthält weiterhin RDS/RT, keine TMC-Verkehrslage.

Quellen, Lizenznachweise und reproduzierbare Datenkonvertierung: [third_party/tmc/README.md](third_party/tmc/README.md).

## Weitere europäische Ortstabellen

Der Decoder und Build unterstützen mehrere Ortstabellen mit getrennter ECC, Länderkennung, Tabellennummer und Datenversion. **Mitgeliefert werden Deutschland, Finnland und die Schweiz.** Die technische Unterstützung für weitere Tabellen ersetzt weder die Originaldaten noch deren Weitergaberechte. Frankreich und die übrigen europäischen Länder sind noch nicht vollständig eingebunden.

Offizielle Anlaufstellen für weitere Daten:

| Land | Datenquelle | Stand der Einbindung |
| --- | --- | --- |
| Deutschland | [BASt](https://www.bast.de/DE/Themen/Digitales/HF_1/Massnahmen/LCL/location-code-list.html) | LCL 22.0 mitgeliefert, CC BY 4.0 |
| Frankreich | [Bison Futé](https://www.bison-fute.gouv.fr/imprimer,article11462.html) | Version 12.1 nur auf E-Mail-Anfrage; nicht enthalten |
| Schweiz | [ASTRA / opentransportdata.swiss, Ressource 7.5](https://data.opentransportdata.swiss/dataset/rds-tmc/resource/b1fb7993-6e2b-4825-b386-4e32d79405c1) | Version 7.5 mitgeliefert: Ressource erlaubt nichtkommerzielle und kommerzielle Nutzung ohne verpflichtende Quellenangabe; OpenSDR nennt die Quelle trotzdem. Version 7.6 hat abweichende Bedingungen und ist nicht enthalten |
| Finnland | [Fintraffic/Digitraffic](https://www.digitraffic.fi/tieliikenne/paikannusnimisto/) | Zertifizierte Tabelle 3.5 mitgeliefert, CC BY 4.0 |
| Schweden | [Trafikverket](https://bransch.trafikverket.se/en/startpage/operations/Operations-road/Traffic-information/The-Swedish-Location-Table-for-TMC/) | Registrierung vor Datenbereitstellung; nicht enthalten |
| Italien | [CCISS](https://www.cciss.it/web/cciss/database-rds-tmc) | Version 4.8 verlinkt; Archiv/Lizenzprüfung noch offen, nicht enthalten |
| Norwegen | [Statens vegvesen](https://dataut.vegvesen.no/en/dataset/rds-tmc-lokasjonstabell-og-hendelsesliste) | Version 6.0 unter NLOD gelistet; Archivabruf nicht abgeschlossen, nicht enthalten |

Lokale ISO-DAT-Archive können mit `scripts/import-tmc-locations.py` konvertiert werden. Das Skript liest ECC, Länderkennung, Tabellennummer und Version aus `COUNTRIES.DAT` und `LOCATIONDATASETS.DAT`; es fordert Quelle, Lizenzangabe und Namensnennung ausdrücklich als Parameter. Bei mehreren Datensätzen oder Sprachen müssen `--directory`, `--table` bzw. `--language` die Auswahl eindeutig machen. `--encoding` unterstützt etwa ältere Windows-1252-Dateien. `--region-type` wählt den Gebietstyp der Regionsauswahl (Standard A7, Finnland A8). Der Import erteilt keine Nutzungsrechte.

Ausgaben unter `public/tmc-xx.json` oder `public/tmc-xx-9.json` werden beim nächsten `npm run build` lokal eingebunden. `xx` ist der zweibuchstabige Ländercode. Die deutsche Ereignistabelle bleibt für alle Länder gemeinsam. Bei sich überschneidenden ECC-/Länder-/Tabellenkennungen bricht der Build ab. Für ein tatsächlich zusätzlich ausgeliefertes Archiv sind auch die Lizenznachweise in `THIRD_PARTY_NOTICES.md` zu ergänzen. `python3 scripts/import-tmc-locations.py --help` zeigt alle Parameter.
