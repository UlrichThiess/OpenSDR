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

Je bestätigtem Sendernamen bleiben die letzten **zehn Meldungen** des gemeinsamen Verkehrsbereichs gespeichert, einschließlich ursprünglicher Empfangszeit, Quelle und Zusatzinformationen. Wiederholungen eines noch gespeicherten TMC-Eintrags verändern weder Zeit noch Reihenfolge. Frequenzwechsel und JSON-Sicherungen stellen den Verlauf wieder her. Ein unverändert weitergesendeter RT+-Text wird durch dazwischen empfangene TMC-Gruppen nicht mehrfach eingetragen. Ältere JSON-Dateien bleiben kompatibel, importierte Einstellungen behalten ihren Vorrang.

Die Liste ist ein **Empfangsverlauf**, keine Liste garantiert noch gültiger Verkehrsstörungen. Aufhebungsmeldungen werden als eigene Einträge angezeigt. Die Empfangszeit ist keine vom Anbieter zugesicherte Aktualitäts- oder Ablaufzeit; Dauercodes werden im Hinweis erhalten und nicht in erfundene Ablaufzeitpunkte umgerechnet.

## Unterstützte Daten

- ODA-Ankündigung **3A, AID 0xCD46**, anschließend die angekündigte A-Gruppe (üblicherweise **8A**).
- Dienstinformationen, TMC-Anbietername, Land-/Tabellenkennung und RDS-ECC aus 1A. Länderinformationen des TMC-Dienstes werden berücksichtigt; die deutsche Tabelle wird bei passenden Kennungen verwendet. Fehlt nur die ECC, erfolgt die Zuordnung vorläufig anhand von Länder- und Tabellencode.
- Einzelgruppenmeldungen und vollständig zusammengesetzte Mehrgruppenmeldungen mit bis zu fünf Gruppen. Kontinuitätskennungen werden getrennt geführt; fehlende, vertauschte, widersprüchliche oder veraltete Fragmente sowie abgebrochene Zusatzfelder werden verworfen. Ein PI-, Dienst-, Länder- oder Tabellenwechsel verwirft angefangene Meldungen.
- Ereignisse, Zusatzereignisse, Mengenangaben, Zusatztexte, Abschnittslänge, Geschwindigkeit, Umleitungsempfehlung, explizite Anfangs-/Endzeitangaben, Umleitungsorte und Ziele. Informationsblöcke bleiben getrennt. Unbekannte Ereignisse, reservierte Zusatzfelder und Querverweise erscheinen als Codes.
- **BASt LCL 22.0**: 51.902 Orte einschließlich Straßen, Abschnitten, Gebieten und 38.387 Punkten; positive/negative Nachbarn zur Auflösung der Ausdehnung.
- **BASt ECL 4.01**: 1.552 Ereignisse und 233 Zusatztexte. Meldungstexte sind Deutsch bzw. Englisch; die französische und italienische Oberfläche verwendet für diese externen Ereignis-/Zusatztexte Englisch. Namen aus der deutschen Ortstabelle bleiben unverändert.

Die Tabellen sind bereits in `assets/tmc.js` enthalten. Es gibt keine TMC-Serverabfrage, kein Nachladen von Karten und keine Übertragung empfangener Meldungen. Der Start über `file://` benötigt deshalb ebenfalls keine zusätzliche Datenverbindung.

## Grenzen und Prüfung

- Verschlüsselte Dienste werden erkannt und **nicht entschlüsselt**. Es werden keine Schlüssel verwendet. Das betrifft insbesondere entsprechend gekennzeichnete kommerzielle Dienste.
- Für abweichende Länderkennungen oder unbekannte Tabellen werden Ortscodes samt Land und Tabelle angezeigt. Ohne ECC ist die Zuordnung nicht weltweit eindeutig: Länder- und Tabellencodes können sich in anderen Ländern wiederholen. Die deutsche Zuordnung ist dann eine ausdrücklich gekennzeichnete Annahme. Unbekannte Ortscodes wie **64777** bleiben auch bei passender Tabelle als Codes sichtbar.
- LCL 22.0 ist der letzte von der BASt veröffentlichte deutsche Stand. Spätere Änderungen am Straßennetz sind darin nicht enthalten. RDS überträgt hier keine zuverlässig prüfbare Editionsnummer; im Hinweis ist deshalb der verwendete Tabellenstand genannt.
- RT+ bleibt für die vorhandenen Titel- und Wetterbereiche zuständig. TMC-Warnungen zu Glätte, Nebel usw. sind Verkehrsmeldungen, keine allgemeinen Wettervorhersagen. **DAB/TPEG** wird durch diese Erweiterung nicht implementiert.
- Tests prüfen unter anderem CRC-Weitergabe, Einzel-/Mehrgruppen, unabhängige Empfangsvektoren aus redsea, Verschlüsselung, Senderwechsel, Ortszuordnung, Wiederholungen und die JSON-Wiederherstellung. Ein Live-Test mit einem angeschlossenen Empfänger steht aus. Das vorhandene Testsignal enthält weiterhin RDS/RT, keine TMC-Verkehrslage.

Quellen, Lizenznachweise und reproduzierbare Datenkonvertierung: [third_party/tmc/README.md](third_party/tmc/README.md).
