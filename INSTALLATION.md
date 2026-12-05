# WebSDR installieren

## Auf dem Mac starten

```sh
git clone https://github.com/UlrichThiess/websdr.git
cd websdr
open -a "Google Chrome" index.html
```

Die startfertige `index.html` liegt direkt im Hauptverzeichnis. Die Ordner `assets/` und `vendor/` müssen daneben liegen. Für die Benutzung sind weder npm noch eine Internetverbindung erforderlich. Chrome oder Edge verwenden.

Zum Testen **Testsignal (ohne Stick)** und **Empfang starten** wählen. Nach wenigen Sekunden erscheint **TESTFM / PI 1234**. Für echten Empfang einen kompatiblen RTL2832U-Stick anschließen, **USB-Stick** wählen und den Stick im Browser freigeben. SDRplay RSPduo wird nicht unterstützt.

Für zuverlässig gespeicherte Einstellungen oder falls der Browser USB bei `file://` blockiert, im Projektverzeichnis `zsh Start.command` starten (Python 3.9 oder neuer). Das öffnet dieselbe fertige Anwendung über `http://127.0.0.1:4173/`. Das Terminal offen lassen.

## Aktualisieren

Im geklonten Verzeichnis `git pull --ff-only` ausführen und die Seite neu laden.

## Auf einen Webserver kopieren

`index.html`, `assets/`, `vendor/`, `LICENSE`, `LICENSE-APACHE-2.0.txt`, `THIRD_PARTY_NOTICES.md` und diese Anleitung in ein Webverzeichnis kopieren. `index.html` über **HTTPS** aufrufen. Unterverzeichnisse funktionieren ebenfalls. Es gibt keine Serverkomponente und keine Datenbank. Der SDR-Stick steckt am Rechner des Browser-Benutzers.

## Bedienung

- Das Standardlayout verwendet **fünf gleich breite Grundspalten**: Abstimmung, Betriebsart, Bandwahl, Empfänger und Favoriten links in Spalte 1; Spektrum, Wasserfall und RDS über Spalten 2–4; Senderliste in Spalte 5.
- **Abstimmung**, **Betriebsart**, **Empfänger**, **Bandwahl** und **Favoriten** sind eigene Fenster. Jedes lässt sich unabhängig verschieben.
- **Favoriten:** Das **+** rechts in der Kopfzeile speichert die aktuelle Frequenz samt Betriebsart unter einem Namen. Das Fenster passt seine Höhe dem Inhalt an und benötigt keinen Höhengriff. Bestehende Einträge bleiben erhalten.
- Den **Fenstertitel** ziehen: Ein türkisfarbener Rahmen zeigt den Zielplatz, und die anderen Fenster ordnen sich schon beim Ziehen neu an. Loslassen übernimmt die Vorschau. **Escape** oder Loslassen außerhalb eines Bereichs verwirft die Verschiebung.
- Tastaturalternative am fokussierten Fenstertitel: **Alt + ← / →** wechselt die Spalte, **Alt + ↑ / ↓** ordnet innerhalb des Bereichs um, **Alt + Pos1/Ende** dockt oben/unten über die volle Breite an.
- Wird das letzte Fenster aus einer Außenspalte gezogen, klappt diese zusammen und die Mitte verbreitert sich. Zum Wiederöffnen ein Fenster an den linken oder rechten Außenrand ziehen. Die Vorschau stellt die gespeicherte Seitenbreite wieder her.
- Für die volle Breite den Griff **ganz an den oberen oder unteren Rand** des Arbeitsbereichs ziehen. Für eine Ablage nur auf Mittelbreite den Griff **innerhalb der Mitte unter das letzte Fenster**, etwas oberhalb des unteren Außenrands, ziehen. Der Rahmen zeigt vor dem Loslassen die tatsächliche Breite. Leere Andockbereiche bleiben unsichtbar.
- Die **linke und rechte Trennlinie** ziehen, um die beiden Seitenbreiten unabhängig einzustellen. Alternativ die jeweilige Trennlinie mit Tab fokussieren und **← / →** verwenden. **Pos1/Home** setzt diese Seite auf ihre Standardbreite zurück. Auf kleinen Bildschirmen wird die Breite automatisch begrenzt, damit die Mitte lesbar bleibt.
- **Abstimmung, Betriebsart, Empfänger und Favoriten** passen ihre Höhe automatisch an den Inhalt an. Der große Pfeil vor jedem Fenstertitel klappt den Inhalt aller neun Fenster ein/aus. Eingeklappt bleibt nur der Titel sichtbar; die zuvor eingestellte Höhe bleibt erhalten.
- **Fensterhöhe:** Spektrum, Wasserfall, RDS, Bandwahl und Senderliste haben unten einen mittigen Griff. Diesen nach oben/unten ziehen. Per Tastatur: Griff mit Tab fokussieren, **↑ / ↓** verändert die Höhe, **Pos1/Home** setzt sie zurück. Bei kleiner Fensterhöhe bleibt der Inhalt scrollbar. Ein neu angedocktes Fenster wird innerhalb seiner Spalte sichtbar gehalten.
- Die Senderfilter unter **Filter · Band und UTC** aufklappen. Die Suchzeile bleibt immer sichtbar.
- Schmale Fenster zeigen die Bereiche untereinander. Anordnung und Fensterhöhen bleiben gespeichert. **Layout zurücksetzen** stellt den Standard wieder her.
- **Bandwahl:** Eigenes verschiebbares, einklappbares Fenster mit Suchfeld und Gruppen für HAM, KW-Rundfunk, LW/MW/UKW, BOS, Flugfunk, See-/Binnenfunk, CB/Freenet/PMR und Datenfunk. Ein Klick stellt Bandmitte, passende analoge Betriebsart und Zoom ein; die markierte Frequenzziffer bleibt unverändert. Breite Bänder werden als Empfangsausschnitt gezeigt und können durch Ziehen erkundet werden. Digitale Bereiche kennzeichnen fehlende Decoder. Bereiche außerhalb der bekannten Anwendungsgrenzen (0,1–1766 MHz) werden ausgeblendet. Die konkrete untere Hardwaregrenze ist über die Bibliothek nicht auslesbar; KW setzt einen geeigneten HF-Eingang bzw. Direct Sampling voraus. Suchtext und Gruppe bleiben gespeichert. [Bandbereiche und Quellen](BANDPLAN.md).
- **Frequenzziffern:** Der erste Klick auf eine inaktive Ziffer wählt nur die Stelle. Erst weitere Klicks stimmen ab: oben +1, unten −1, jeweils mit Übertrag. Die türkis markierte Stelle bestimmt alle weiteren Abstimmschritte. Beispiel: 10-kHz-Ziffer wählen → Klicks und Ziehen im Diagramm rasten auf 10 kHz ein.
- **Frequenzskalen:** Beide Diagramme sind gleich breit und zeigen Haupt- sowie Zwischenstriche. Beim Zoomen wird die Unterteilung genauer. Die Farbskala steht rechts am Wasserfall (unten schwach, oben stark). Das **Farbband ziehen** verändert den Kontrast: nach oben mehr, nach unten weniger. Die weiße Markierung zeigt den Kontrastwert. **Doppelklick** setzt ihn auf 100 %, **↑ / ↓** verändert ihn in 5-Prozent-Schritten; Pos1/Ende wählt 50/200 %.
- **Spektrum/Wasserfall:** linke Maustaste ziehen verschiebt die Anzeige, ein kurzer Klick wählt die Frequenz. Handzeiger zeigt die Ziehfunktion. Das Mausrad zoomt beide Ansichten gemeinsam in kleinen Stufen (Faktor √2). Kleine Radimpulse werden gesammelt und schnelle Folgen gedämpft. Alternativ im fokussierten Diagramm **+ / −** verwenden; **Pos1/Home** setzt den Zoom auf 1×. Der aktuelle Faktor steht oben im jeweiligen Fenster.
- **Tastatur:** an einer Ziffer ↑ / ↓ zum Abstimmen, ← / → zum Wechseln der Stelle; im fokussierten Diagramm ← / → zum Abstimmen. Für freie MHz-Eingabe die Frequenzziffern mit der **rechten Maustaste** anklicken oder **F2** drücken. **Enter** oder Verlassen des Felds übernimmt eine gültige Frequenz, **Escape** bricht ab. Komma und Punkt sind als Dezimalzeichen möglich.
- **Glättung** steuert die Spektrumkurve. Standard ist **Langsam**; die Pegelskala folgt Änderungen mit fünf Sekunden Zeitkonstante. Der Wasserfall zeigt aktuelle Werte in einer eigenen Farbskala im ICOM-Stil.
- **Spektrumachsen:** Links steht der relative FFT-Pegel in dB. Ziehen an der linken Y-Achse verschiebt die Pegelskala und damit den weißen Verlauf. Rechts steht das S/N-Maximum: nach oben ziehen erhöht es, nach unten verringert es. Die grüne Linie zeigt die S/N-Schätzung für jeden Frequenzpunkt des sichtbaren Bandes und bleibt beim Zoomen und Abstimmen frequenzgleich mit dem Spektrum. Grundlage ist die geglättete FFT-Leistung nach Abzug des geschätzten Rauschens; Werte unter 0 dB werden bei 0 dargestellt. Der Verlauf ähnelt deshalb dem Pegelspektrum: beide verwenden dieselben FFT-Punkte, S/N setzt diese zum Rauschen ins Verhältnis. Der Rauschboden stammt aus dem 30. Perzentil des gesamten Empfangsausschnitts und folgt langsam. Dies ist eine HF-Näherung je FFT-Bin, kein kalibrierter Audio- oder Kanal-S/N-Wert. Bei einem vollständig belegten Band ist der Rauschboden nur eingeschränkt schätzbar. **Doppelklick / Pos1** setzt die jeweilige Achse zurück; **↑ / ↓** verändert sie fein, **Bild ↑ / ↓** in größeren Schritten. Beide Einstellungen bleiben lokal gespeichert.

UTC und lokale Systemzeit werden gleichzeitig oben angezeigt, auch auf schmalen Bildschirmen. Die lokale Uhr folgt der Zeitzone des Browsers/Systems einschließlich Sommerzeit. Der Senderzeitplan verwendet weiterhin UTC.

## Wenn RDS fehlt

Einen UKW-Sender genau abstimmen, **WFM** wählen und **Kurzwelle / Direct Sampling** auf **Aus** stellen. Die RDS-Diagnose zählt verarbeitete IQ-Sekunden und gültige Gruppen. Steigen nur die Sekunden, empfängt der Decoder Daten, findet aber noch kein fehlerfreies RDS. Antenne, Abstimmung und HF-Verstärkung prüfen; nicht jeder Sender überträgt RDS. Bei unterbrochenem RDS wird das Alter der letzten gültigen Gruppe angezeigt. Zum Prüfen ohne Stick **Testsignal** auf 99,5 MHz verwenden: Es muss **TESTFM / 1234** erscheinen.

## Lokale Einstellungen

Änderungen werden sofort im Browser gespeichert; ein Speichern-Knopf ist nicht nötig. Beim erneuten Öffnen werden wiederhergestellt:

- Fensterpositionen, beide Spaltenbreiten, manuell eingestellte Fensterhöhen, eingeklappte Fenster und aufgeklappte Filter.
- Frequenz, markierte Ziffer und Schrittweite, Betriebsart, Bandbreite und Favoriten.
- Quelle, Abtastrate, AGC/Verstärkung, Direktabtastung, Frequenzkorrektur, Stereo und Lautstärke.
- Zoom, Glättung, Wasserfallkontrast, beide Spektrumskalen, Bandfilter und Senderfilter einschließlich manuell gewähltem UTC-Datum und Uhrzeit. Nach **Jetzt** läuft der Filter weiterhin mit der aktuellen UTC-Zeit.

**Empfang starten** bleibt nach dem Öffnen erforderlich. Aktuelle RDS-Daten und Wasserfallverläufe entstehen beim Empfang neu. **Layout zurücksetzen** setzt Anordnung, Größen und eingeklappte Fenster zurück.

Die Einstellungen bleiben im selben Browserprofil unter derselben Adresse erhalten. `http://127.0.0.1:4173/`, `http://localhost:4173/`, andere Ports und eine spätere Serveradresse haben jeweils eigene Speicher. Beim Löschen der Websitedaten gehen die Einstellungen verloren; im privaten Modus spätestens beim Schließen der letzten privaten Sitzung. Für `file://` ist das Speicherverhalten nicht einheitlich festgelegt: deshalb für den lokalen Dauerbetrieb `zsh Start.command` verwenden. [Browser-Hinweise zu localStorage (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).

## Für Entwickler

Node.js 22 oder neuer: `npm ci`, `npm test`, `npm run build`. Der Build aktualisiert `index.html`, `assets/` und `vendor/` direkt im Hauptverzeichnis und erzeugt zusätzlich das vollständige Webpaket in `dist/`. Die HTML-Vorlage liegt in `src/index.html`. Änderungen an den generierten Dateien beim nächsten Build werden überschrieben.
