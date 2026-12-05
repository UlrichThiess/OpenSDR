# WebSDR

Deutschsprachiger RTL-SDR-Empfänger im Browser: Spektrum, Wasserfall, WFM/NFM/AM/USB/LSB/CW, öffentliche Senderlisten mit UTC-Zeitfilter und experimentelles RDS. Die Oberfläche ist eine eigene Implementierung; sie enthält keine Dateien von Richy Schley oder ICOM.

## Starten

```sh
git clone https://github.com/UlrichThiess/websdr.git
cd websdr
open -a "Google Chrome" index.html
```

**Die startfertige `index.html` liegt direkt im Hauptverzeichnis.** `assets/` und `vendor/` zusammen mit ihr kopieren. Die Bibliotheken, Senderlisten und Schriftarten brauchen keine externen Downloads. Kein npm für die Benutzung nötig. [Kurze Installationsanleitung](INSTALLATION.md).

Ohne Stick **Testsignal (ohne Stick)** wählen und **Empfang starten** drücken: auf 99,5 MHz wird ein künstliches FM-Signal mit 440-Hz-Ton und RDS **TESTFM / PI 1234** erzeugt. Die echten Demodulatoren und der RDS-Decoder verarbeiten diese Testdaten.

Für USB einen kompatiblen RTL2832U-Stick verwenden. Falls der Browser USB beim Datei-Aufruf sperrt: `zsh Start.command` (Python 3.9+) öffnet dieselbe fertige Seite lokal. SDRplay RSPduo wird nicht unterstützt. Ein Test mit echter Hardware steht noch aus.

## Oberfläche

| Grundspalten | Standardbelegung |
| --- | --- |
| 1 | Fünf eigene Fenster: Abstimmung, Betriebsart, Bandwahl, Empfänger und Favoriten |
| 2–4 | Spektrum, Wasserfall und RDS untereinander, jeweils ein eigenes Live-Fenster |
| 5 | Senderliste mit Suche und aufklappbaren Band-/UTC-Filtern |

- **Favoriten:** Das **+** rechts in der Kopfzeile speichert die aktuelle Frequenz samt Betriebsart unter einem Namen. Das Fenster passt seine Höhe dem Inhalt an und benötigt keinen Höhengriff. Bestehende Einträge bleiben erhalten.
- Fenster am **Titel** ziehen: ein türkisfarbener Rahmen reserviert den Zielplatz. Die übrigen Fenster rücken bereits während des Ziehens um. **Escape** oder Loslassen außerhalb der Bereiche bricht ab.
- Fenster lassen sich links, mittig, rechts sowie ganz oben oder unten über die volle Breite anordnen. Am fokussierten Fenstertitel verschiebt Alt + ← / → zwischen Spalten, Alt + ↑ / ↓ innerhalb des Bereichs und Alt + Pos1/Ende nach ganz oben/unten.
- Abstimmung, Betriebsart, Empfänger und Favoriten sind automatisch so hoch wie ihr Inhalt. Alle neun Fenster lassen sich mit dem großen Pfeil vor dem Titel auf die Titelzeile einklappen. Beim Aufklappen kehrt die zuvor eingestellte Höhe zurück.
- Spektrum, Wasserfall, RDS, Bandwahl und Senderliste haben unten einen Höhengriff. Ziehen oder den Griff mit Tab fokussieren und ↑ / ↓ drücken; Pos1/Home stellt die Standardhöhe wieder her.
- Leere Außenspalten klappen automatisch ein und geben ihren Platz an die Mitte ab. Beim Ziehen an den linken oder rechten Außenrand öffnet sich die jeweilige Spalte mit ihrer gespeicherten Breite wieder, bereits während der Vorschau.
- Ganz oben/unten am Rand entsteht eine Ablage über die volle Breite. Innerhalb der Mitte, unter dem letzten Fenster, bleibt die Ablage auf Mittelbreite. Leere Andockbereiche werden nicht dauerhaft eingeblendet.
- Standard sind fünf gleich breite Grundspalten; die mittleren Fenster belegen jeweils drei davon. Die linke und rechte Trennlinie verändern die beiden Seitenbreiten unabhängig voneinander.
- Fensterpositionen, beide Spaltenbreiten, variable Fensterhöhen, eingeklappte Fenster und aufgeklappte Filter bleiben automatisch lokal gespeichert. **Layout zurücksetzen** stellt die Standardanordnung her; Empfangsparameter bleiben erhalten.
- Frequenz, markierte Ziffer/Schrittweite, Betriebsart, Bandbreite, Quelle, Empfangsregler, Lautstärke, Zoom, Glättung, Wasserfallkontrast, beide Spektrumskalen, Bandfilter und Senderfilter werden beim erneuten Öffnen wiederhergestellt. Den Empfang anschließend per Klick starten.
- Unter 1001 Pixel Fensterbreite werden die Bereiche lesbar untereinander angeordnet.
- Eigene Wasserfallpalette im Stil der ICOM-Bandanzeige: dunkles Blau, Blau, Cyan, Grün, Gelb bis Rot. Keine übernommenen ICOM-Grafiken.
- Spektrum und Wasserfall haben identische Diagrammbreiten. Rechts am Wasserfall steht die verschiebbare Farbskala: nach oben ziehen erhöht den Kontrast, nach unten ziehen verringert ihn. Die weiße Markierung und der Prozentwert zeigen die Einstellung; Doppelklick setzt sie auf 100 %. Separate Zoom- und Kontrastregler entfallen.
- Beide Frequenzachsen zeigen runde Hauptschritte und feinere Zwischenstriche. Die Beschriftung passt sich an Zoom und Fensterbreite an; die Empfangsfrequenz bleibt hervorgehoben.
- Zeitbasierte Spektrumglättung mit drei Geschwindigkeiten; Pegelskala mit langsamer Nachführung.
- **Spektrumachsen:** Links steht der relative FFT-Pegel in dB. Ziehen an der linken Y-Achse verschiebt die Pegelskala und damit den weißen Verlauf. Rechts steht das S/N-Maximum: nach oben ziehen erhöht es, nach unten verringert es. Die grüne Linie zeigt die S/N-Schätzung für jeden Frequenzpunkt des sichtbaren Bandes und bleibt beim Zoomen und Abstimmen frequenzgleich mit dem Spektrum. Grundlage ist die geglättete FFT-Leistung nach Abzug des geschätzten Rauschens; Werte unter 0 dB werden bei 0 dargestellt. Der Verlauf ähnelt deshalb dem Pegelspektrum: beide verwenden dieselben FFT-Punkte, S/N setzt diese zum Rauschen ins Verhältnis. Der Rauschboden stammt aus dem 30. Perzentil des gesamten Empfangsausschnitts und folgt langsam. Dies ist eine HF-Näherung je FFT-Bin, kein kalibrierter Audio- oder Kanal-S/N-Wert. Bei einem vollständig belegten Band ist der Rauschboden nur eingeschränkt schätzbar. **Doppelklick / Pos1** setzt die jeweilige Achse zurück; **↑ / ↓** verändert sie fein, **Bild ↑ / ↓** in größeren Schritten. Beide Einstellungen bleiben lokal gespeichert.
- UTC und lokale Systemzeit stehen gleichzeitig im Kopfbereich; die lokale Uhr folgt der Systemzeitzone einschließlich Sommerzeit.
- **Bandwahl:** Eigenes verschiebbares, einklappbares Fenster mit Suchfeld und Gruppen für HAM, KW-Rundfunk, LW/MW/UKW, BOS, Flugfunk, See-/Binnenfunk, CB/Freenet/PMR und Datenfunk. Ein Klick stellt Bandmitte, passende analoge Betriebsart und Zoom ein; die markierte Frequenzziffer bleibt unverändert. Breite Bänder werden als Empfangsausschnitt gezeigt und können durch Ziehen erkundet werden. Digitale Bereiche kennzeichnen fehlende Decoder. Bereiche außerhalb der bekannten Anwendungsgrenzen (0,1–1766 MHz) werden ausgeblendet. Die konkrete untere Hardwaregrenze ist über die Bibliothek nicht auslesbar; KW setzt einen geeigneten HF-Eingang bzw. Direct Sampling voraus. Suchtext und Gruppe bleiben gespeichert. [Bandbereiche und Quellen](BANDPLAN.md).
- Ein erster Klick auf eine andere Frequenzziffer markiert nur diese Stelle. Weitere Klicks auf die aktive Ziffer erhöhen in der oberen Hälfte und verringern in der unteren Hälfte die Stelle mit Übertrag. Die markierte Ziffer bestimmt die Schrittweite, auch nach einem Wechsel der Betriebsart.
- Diagrammklick wählt eine Frequenz; Ziehen mit linker Maustaste verschiebt das Band mit Handzeiger. Beides rastet in der gewählten Schrittweite ein. Mausrad: ruhiger Zoom 1× bis 32× in kleineren Stufen (jeweils Faktor √2), mit gesammelten Impulsen und begrenzter Wiederholrate. Alternativ +/− im fokussierten Diagramm, Pos1/Home setzt auf 1×. Beide Ansichten bleiben synchron.
- **Direkte MHz-Eingabe:** Rechtsklick auf die Frequenzziffern (oder **F2**) ersetzt diese durch das Eingabefeld. **Enter** oder Verlassen des Felds übernimmt eine gültige Frequenz; **Escape** verwirft die Eingabe. Danach erscheinen wieder die Ziffern. Komma und Punkt werden als Dezimalzeichen angenommen; Pfeiltasten ↑ / ↓ an der Ziffer stimmen ab, ← / → wählen die Stelle. Diagramme lassen sich auch mit ← / → abstimmen.
- EiBi B26 mit UTC-Datum/Uhrzeit und Wochentagen; UKW-Beobachtungen aus OnAir-channels. UKW-Daten sind regional lückenhaft und haben keinen Zeitplan.
- Experimenteller RDS-Decoder mit CRC-Prüfung, Sendername, PI und Radiotext.

RDS verwendet eine Kanalfilterung vor der Abtastratenreduktion und eine gefilterte Umsetzung des 57-kHz-Unterträgers. Zuvor konnten stärkere Nachbarsender durch ungefiltertes Überspringen von IQ-Abtastwerten die Dekodierung verhindern. Das RDS-Fenster zeigt jetzt die Zahl gültiger Gruppen und die verarbeitete Empfangsdauer. Nur WFM unterstützt RDS; nach Frequenzwechsel und Empfangsstart beginnt die Suche neu.

Die Speicherung gilt für dasselbe Browserprofil und dieselbe Adresse. Für einen zuverlässigen lokalen Betrieb mit gespeicherten Einstellungen `zsh Start.command` verwenden und stets `http://127.0.0.1:4173/` öffnen. Beim direkten Datei-Aufruf ist das Speicherverhalten browserabhängig. Details: [Lokale Einstellungen](INSTALLATION.md#lokale-einstellungen).

## Aufbau und Entwicklung

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Fertige Startseite |
| `assets/` | Eigene Anwendung, CSS und lokale Senderdaten |
| `vendor/runtime.js` | Separates Browser-Bundle von Web RTL-SDR und Signals |
| `vendor/webrtlsdr-3.0.7/` | Vollständiges installiertes npm-Paket, unverändert mit Lizenz, README, JavaScript und Typdefinitionen |
| `vendor/signals-0.10.3/` | Vollständiges installiertes npm-Paket, unverändert mit Lizenz, README und allen Distributionsdateien |
| `vendor/types-w3c-web-usb-1.0.14/` | Mitgelieferte WebUSB-Typdefinitionen samt Lizenz |
| `src/` | Eigene Quellen und HTML-Vorlage |

```sh
npm ci
npm test
npm run build
```

Für Entwicklung und Tests wird **Node.js 22 oder neuer** benötigt, einschließlich der WebAssembly-Unterstützung für die mitgelieferte Signals-Bibliothek. Für die fertige Browseranwendung bleibt npm unnötig.

Der Build erneuert die fertigen Dateien im Hauptverzeichnis und erzeugt `dist/` zum Kopieren auf einen HTTPS-Webserver. Alle Pfade sind relativ. Der USB-Stick ist am Rechner des Besuchers angeschlossen. Senderdaten aktualisieren: `npm run update:eibi` bzw. `npm run update:fm`, danach neu bauen und die Änderungen committen.

## Prüfung und Lizenzen

Automatische Tests prüfen Zeitfilter, CSV, Frequenzsuche, Ziffernüberträge, Frequenzraster, serielle USB-Abstimmung, RDS, Spektrumglättung sowie das Speichern, Validieren und Wiederherstellen der Einstellungen. Browserprüfungen decken responsive Breiten, Andocken, beide Trennlinien, Größenänderung, das Wiederöffnen mit gespeicherten Parametern und die Testsignal-Verarbeitung ab. Der direkte `file://`-Aufruf kann in der automatisierten Browserumgebung nicht geprüft werden; der lokale HTTP-Start ist getestet.

Der RDS-Regressionstest enthält selbst erzeugte Signale mit Stereo-Multiplex, Taktabweichung, Rauschen und einem stärkeren Nachbarsender bei 1,024 / 2,048 / 2,4 MS/s. Der bisherige Decoder erkannte darin bei 2,048 MS/s keine Gruppe; der überarbeitete Decoder liefert bei allen drei Raten PI und vollständigen Sendernamen. Zusätzlich wurde die öffentliche [PySDR-UKW-Aufnahme](https://pysdr.org/content/rds) mit 250 kS/s geprüft: PI `571D`, 45 gültige Gruppen in vier Sekunden und vollständiger Radiotext. Die externe Aufnahme ist nicht im Repository enthalten. Echter Live-Empfang am USB-Stick ist weiterhin nicht hardwareseitig verifiziert.

Eigener Code: MIT. Web RTL-SDR und Signals: Apache-2.0. Die Daten haben eigene Bedingungen. Vollständige Hinweise: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Bei Weitergabe alle Lizenzdateien und Hinweise mitliefern.
