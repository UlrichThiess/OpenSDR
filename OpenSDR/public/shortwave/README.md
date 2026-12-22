# Kurzwellenpläne im Vergleich

Die [Statistik](comparison.json) vergleicht den lokalen EiBi-Stand vom 3. Dezember 2026 mit den am 18. Dezember 2026 abgerufenen B26-Plänen von HFCC und NDXC. Erfasst sind Frequenzen von 3.000 bis unter 30.000 kHz. Die Anzahl der Einträge ist kein Maß für die Zahl empfangbarer Sender.

| Quelle | Namen bzw. Kürzel | Frequenzen | Nutzbare Zeilen | Neue Frequenzen gegenüber EiBi |
| --- | ---: | ---: | ---: | ---: |
| EiBi | 475 | 1.763 | 7.677 | – |
| [HFCC](https://new.hfcc.org/data/b26/) | 73 | 655 | 3.155 | 54 |
| [Aoki / NDXC](https://ndxc.info/freqdb/) | 565 | 800 | 4.217 | 80 |

Bei EiBi und NDXC zählen unterschiedliche Bezeichnungen nach dem Entfernen äußerer Leerzeichen. Mehrere Programme einer Anstalt können verschiedene Namen tragen. HFCC nennt dagegen Rundfunkveranstalter über das Feld BRC und verwendet 112 Standortcodes. Namen und Codes lassen sich daher nicht direkt vergleichen. Gezählt wird pro Saison, unabhängig von der momentanen Uhrzeit.

Die Frequenzen werden exakt in kHz verglichen. 11 zusätzliche Frequenzen kommen in beiden Vergleichsquellen vor. Insgesamt kommen 123 Frequenzen hinzu. Identische Frequenzen können zu anderen Zeiten oder an anderen Standorten belegt sein.

## Aussagekraft und Verwendung

- **EiBi** enthält neben Rundfunk auch andere Funkdienste. Die Liste eignet sich für die breite Frequenzsuche. Ein Eintrag mit identischer Start- und Endzeit entfällt. Über alle Frequenzbereiche enthält `public/eibi.csv` 8.970 nutzbare Einträge mit 548 Namen auf 1.962 Frequenzen.
- **HFCC** eignet sich für die Analyse der koordinierten Sendepläne mit Senderstandort, Leistung, Antennenrichtung und Zielgebiet. Eine Anmeldung belegt keinen tatsächlichen Empfang. Ausgewertet wurde die Datei B26ALL00 aus dem ZIP im ITU-Standardformat.
- **Aoki / NDXC** bietet zahlreiche Stations- und Programmnamen. Die Auswertung nutzt den CSV-Export für FDM-SW2 und HDSDR. [Short-Wave.info](https://www.short-wave.info/index.php?feature=instructions) nennt Aoki als Grundlage. Die dort angezeigte Fassung kann einen anderen Stand haben.

EiBi bildet die Grundlage der Senderliste und der Radioskala. Die [Nutzungsbedingungen von Eike Bierwirth](http://www.eibispace.de/dx/README.TXT) erlauben die Weitergabe seiner Listen und die Verwendung in Software. Der Wortlaut wurde anhand einer [archivierten Kopie, Abschnitt A](https://github.com/m4dpir4t3r4g3/hf-classifier/blob/27db8639d351acf488df45f84c36d230424b3201/catalogue/eibi/README.TXT) geprüft. EiBi berücksichtigt selbst unter anderem Daten von HFCC und Aoki. OpenSDR nutzt den [öffentlichen Frequenzabgleich der HFCC](https://new.hfcc.org/data/public_access_HFCC_database.phtml). Das vollständige HFCC-Archiv und die vollständige NDXC-Liste werden nicht mitgeliefert. Der ergänzende Abgleich vom 22. Dezember 2026 enthält 86 Sendezeiten auf 69 weiteren Frequenzen zwischen 3 und 30 MHz. Eine eigene `sked.csv` lässt sich unter „Einstellungen → Senderlisten…“ einlesen. Der Browser ruft keine Daten von diesen Anbietern ab.

## Abgleich für OpenSDR

Die Datei [hfcc.json](hfcc.json) enthält Ergänzungen zur lokalen EiBi-Fassung und zusätzliche Sendeplätze. Die 3.156 HFCC-Anmeldungen umfassen auch 2.485 kHz unterhalb der Grenze der obigen Statistik. Die Zahlen beziehen sich auf Sendetermine und können mehrere Programme je Anmeldung enthalten.

- 2.296 bestehende Einträge haben eine eindeutige technische Zuordnung. Davon erhalten 2.137 eine bisher fehlende Leistung. 139 Leistungsangaben stimmen überein, 20 weichen ab. 126 Einträge erhalten einen zuvor fehlenden Standort.
- 1.013 zusätzliche Planzeilen enthalten auch Sendezeiten auf schon bekannten Frequenzen. Insgesamt kommen 55 Frequenzen hinzu, davon 54 im Bereich von 3 bis unter 30 MHz.
- Der Abgleich prüft Frequenz, UTC-Zeitfenster, Wochentage, Gültigkeit, Betriebsart, Veranstalter und Sendestandort einschließlich Relais. Bekannte Sprachcodes grenzen die Auswahl ein. Zeitabweichungen bis zwei Minuten sind bei der Zuordnung zu einem umfassenden Sendeplatz möglich. Bei mehreren verbleibenden Standorten oder Leistungen bleibt die bisherige Angabe erhalten. Zehn Zuordnungen blieben mehrdeutig.
- Vorhandene Koordinaten haben Vorrang. HFCC kann als Position eine Stadt angeben. Die Senderichtung ist der Antennenazimut, unabhängig von der Peilung vom Empfänger aus. Die Zielregion neuer Einträge ist eine grobe Zuordnung der [ITU-CIRAF-Zonen](https://www.itu.int/en/ITU-R/terrestrial/brific/BRIFIC/Preface/PREFACE_EN.pdf#page=368).
- Die zusätzlichen Anmeldungen können auch Reserven enthalten. Eine Anmeldung allein bestätigt keine Aussendung. Für DRM zeigt die Anwendung die Modulation an. Sie enthält keinen DRM-Decoder.

Nach einem Wechsel des EiBi-Stands dient das [Archiv derselben Saison](https://new.hfcc.org/data/) als Eingabe. Im Ordner OpenSDR mit Node.js und Info-ZIP ausführen.

```sh
npm run update:hfcc -- ~/Downloads/b26allx2.zip
npm run build
node --test test/hfcc.test.js
```

Der Import liest die Textdateien direkt aus dem ZIP. Die Ausgabe enthält den Datenstand, die Zähler, die Zuordnungen und ausgewählte Referenzdaten. Der Build bindet diese Angaben in das lokale Stationspaket ein.

## Weitere Senderlisten in OpenSDR

Die deutschen UKW-Beobachtungen von [OnAir](https://github.com/adswill/OnAir-channels#license) in `public/fm-de.csv` stehen unter CC0 1.0. Von 528 Beobachtungen aus 23 Orten auf 181 Frequenzen tragen 201 einen Programmnamen. Es gibt 101 verschiedene Bezeichnungen, darunter verkürzte RDS-Namen. Eine Beobachtung belegt den Empfang am gemeldeten Ort.

Die [Länderprofile für die Radioskala](https://github.com/UlrichThiess/OpenSDR/blob/develop/OpenSDR/BANDPLAN.md) ergänzen 9.665 UKW-Zuordnungen aus mehreren Quellen. Sie überschneiden sich teilweise mit den OnAir-Daten. Die Zahlen lassen sich daher nicht addieren.

## Vergleich wiederholen

Im Ordner `OpenSDR` genügt Python 3.9 oder neuer. Ohne Argumente wird nur die lokale EiBi-Datei ausgewertet. Für den Onlinevergleich werden HFCC und NDXC im Arbeitsspeicher verarbeitet.

```sh
python3 scripts/compare-schedules.py --online
```

Alternativ lassen sich bereits heruntergeladene Originale einlesen.

```sh
python3 scripts/compare-schedules.py --hfcc ~/Downloads/b26allx2.zip --ndxc ~/Downloads/sked.csv
```

Mit `--save` wird nur bei drei lesbaren Quellen die Statistik in diesem Ordner aktualisiert. Die Saison der Vergleichsdaten sowie den Text dieser Seite vor der Veröffentlichung prüfen.
