# OpenSDR

Projektwebsite: [opensdr.io](https://opensdr.io) · Quellcode: [UlrichThiess/opensdr](https://github.com/UlrichThiess/opensdr).

**Release 2.1.1 · DAB/DAB+** — [Feste Version herunterladen](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.1.1) · [Änderungen](CHANGELOG.md). Das ZIP unter **Source code** enthält bereits die startfertige Anwendung. Das Release 2.1.1 hat noch die frühere Verzeichnisstruktur mit der Anwendung im Hauptverzeichnis. Der Branch `main` enthält die neue Aufteilung und spätere, noch unveröffentlichte Änderungen; für einen reproduzierbaren Stand das Release verwenden.

OpenSDR hieß bisher WebSDR. Der neue Name gilt für die Anwendung und dieses Repository. Aktuell empfängt OpenSDR mit einem eigenen RTL-SDR-Stick am Rechner; die Anbindung entfernter WebSDR-Empfänger, SDRplay RSPduo und eine native Rust-Anwendung sind für später vorgesehen.

RTL-SDR-Empfänger mit deutscher, englischer, französischer und italienischer Oberfläche im Browser: Spektrum, Wasserfall, WFM/NFM/AM/USB/LSB/CW, experimentelles DAB/DAB+, öffentliche Senderlisten mit UTC-Zeitfilter und RDS/RT+. Die Oberfläche ist eine eigene Implementierung; sie enthält keine Dateien von Richy Schley oder ICOM.

## Version und Updates

Neben **OpenSDR** in der Kopfzeile steht die installierte Version. Beim Öffnen und per Klick auf den Prüfstatus wird das neueste reguläre GitHub-Release abgefragt. Ist es neuer, erscheint **Version … verfügbar** als Download-Link. Offline, bei einer gesperrten Verbindung oder einem GitHub-API-Limit steht dort **Prüfung nicht möglich**; der Radioempfang bleibt nutzbar. Es werden keine Updates automatisch installiert und keine Empfangsdaten übertragen. Die Prüfung benötigt eine Verbindung zu `api.github.com`.

Neue Versionsnummern und Releases gibt es **ausschließlich auf ausdrückliche Anweisung von Ulrich**. Version 2 steht für den Stand mit DAB, 2.1 für die aktuelle Weiterentwicklung und die dritte Stelle für Korrektur-Releases. 3.0 ist für die nächste zusätzlich implementierte Betriebsart vorgesehen. Ein Commit oder Build erzeugt kein Release. [Release-Verfahren](RELEASING.md).

## Starten

```sh
git clone https://github.com/UlrichThiess/OpenSDR.git OpenSDR
cd OpenSDR
open -a "Google Chrome" OpenSDR/index.html
```

**Die Anwendung liegt in `OpenSDR/index.html`, die Projektwebseite in `index.html` im Repository-Hauptverzeichnis.** Im Programmordner liegen `assets/` und `vendor/` daneben. [Gemeinsame Installation und Aktualisierung auf Mac und IIS](../README.md). Die Bibliotheken, Senderlisten und Schriftarten brauchen keine externen Downloads. Kein npm für die Benutzung nötig. [Kurze Installationsanleitung](INSTALLATION.md).

Ohne Stick **Testsignal (ohne Stick)** wählen und **Empfang starten** drücken: auf 99,5 MHz wird ein künstliches FM-Signal mit 440-Hz-Ton und RDS **TESTFM / PI 1234** erzeugt. Die echten Demodulatoren und der RDS-Decoder verarbeiten diese Testdaten.

Für USB einen kompatiblen RTL2832U-Stick verwenden. Falls der Browser USB beim Datei-Aufruf sperrt: `zsh Start.command` (Python 3.9+) im Repository-Hauptverzeichnis öffnet die Projektwebseite samt Anwendung lokal. SDRplay RSPduo wird nicht unterstützt. Ein Test mit echter Hardware steht noch aus.

## Oberfläche

| Grundspalten | Standardbelegung |
| --- | --- |
| 1 | Abstimmung, Favoriten, Betriebsart; darunter DAB, RDS, Bandwahl und Empfänger eingeklappt |
| 2–4 | Spektrum und Wasserfall untereinander, jeweils ein eigenes Live-Fenster |
| 5 | Audio mit Pegel, Spektrum und Wasserfall, darunter Senderliste eingeklappt |

- **Audio:** Rechts oben zeigt ein eigenes Fenster **Pegel**, **Spektrum** und **Wasserfall** für das demodulierte Audio (standardmäßig 50 Hz–20 kHz). Standard ist die Balkenanzeige in dBFS. Der alternativ wählbare Zeigerbogen nutzt nahezu die gesamte Fensterbreite und zeigt ebenfalls den Pegel in dBFS; sein Drehpunkt liegt außerhalb des Ausschnitts. Der kräftige Farbbogen wird von der Zeigerspitze direkt überstrichen. Ein Klick auf die Pegelanzeige wechselt zwischen Zeiger und Balken; die Auswahl bleibt lokal und in JSON-Sicherungen gespeichert. Das Fenster lässt sich verschieben, einklappen und in der Höhe anpassen. Der **Trenner zwischen Spektrum und Wasserfall** stellt deren Höhenverhältnis ein; die Aufteilung bleibt beim Vergrößern und nach einem Neustart erhalten. Das Audiofenster hat standardmäßig seine Mindesthöhe von 420 Pixeln. Bei Mindesthöhe ist der Trenner gesperrt; Ziehen, Tastatur und Doppelklick verändern dann auch das gespeicherte Verhältnis nicht.
- **Audio-Frequenzachse:** An der X-Achse von Spektrum oder Wasserfall ziehen: links nur die untere Frequenzgrenze, rechts nur die obere, in der Mitte den gesamten logarithmischen Ausschnitt. Beide Anzeigen bleiben synchron. Der Bereich ist zwischen 20 Hz und 20 kHz einstellbar, mit mindestens 50 Hz Abstand; Doppelklick oder Pos1 setzt ihn auf 50 Hz bis 20 kHz zurück. Per Tab eine Zone wählen und mit ←/→ fein oder Bild ↑/↓ grob ändern. Escape bricht einen Zug ab. Frequenzgrenzen werden lokal und in JSON-Sicherungen gespeichert. Vorhandene Wasserfallzeilen werden auf die neue Skala umgerechnet; neu sichtbare Bereiche füllen sich erst mit weiteren Messungen.
- **Favoriten:** Das **+** rechts in der Kopfzeile speichert die aktuelle Frequenz samt Betriebsart unter einem Namen. Das Fenster passt seine Höhe dem Inhalt an und benötigt keinen Höhengriff. Es gibt keine vorgegebenen Favoriten; beim ersten Start ist die Liste leer. Eigene Einträge und ihre Reihenfolge bleiben lokal gespeichert. **Rechtsklick / F2** auf einen Favoriten öffnet den Bearbeitungsdialog für Name, Frequenz in MHz und Betriebsart. **Speichern** übernimmt die Korrektur an derselben Listenposition; **Abbrechen / Escape** verwirft sie. Einträge lassen sich innerhalb des Fensters durch Ziehen umsortieren; Loslassen außerhalb des Favoritenfensters entfernt den Eintrag. **Escape** bricht ab. Mit **Alt + Pfeiltasten** kann der fokussierte Favorit ebenfalls umsortiert, mit **Entf** entfernt werden.
- Fenster am **Titel** ziehen: ein türkisfarbener Rahmen reserviert den Zielplatz. Die übrigen Fenster rücken bereits während des Ziehens um. **Escape** oder Loslassen außerhalb der Bereiche bricht ab. Die sichtbare Vorschau gilt sofort beim Loslassen; eine Wartezeit ist nicht nötig.
- Fenster lassen sich links, mittig, rechts sowie ganz oben oder unten über die volle Breite anordnen. Am fokussierten Fenstertitel verschiebt Alt + ← / → zwischen Spalten, Alt + ↑ / ↓ innerhalb des Bereichs und Alt + Pos1/Ende nach ganz oben/unten.
- Abstimmung, Betriebsart, Empfänger und Favoriten sind automatisch so hoch wie ihr Inhalt. Alle Fenster lassen sich mit dem großen Pfeil vor dem Titel auf die Titelzeile einklappen. Beim Aufklappen kehrt die zuvor eingestellte Höhe zurück.
- Spektrum, Wasserfall, RDS, DAB, Audio, Bandwahl und Senderliste haben unten einen Höhengriff. Ziehen oder den Griff mit Tab fokussieren und ↑ / ↓ drücken; Pos1/Home stellt die Standardhöhe wieder her.
- Leere Außenspalten klappen automatisch ein und geben ihren Platz an die Mitte ab. Beim Ziehen an den linken oder rechten Außenrand öffnet sich die jeweilige Spalte mit ihrer gespeicherten Breite wieder, bereits während der Vorschau.
- Ganz oben/unten am Rand entsteht eine Ablage über die volle Breite. Innerhalb der Mitte, unter dem letzten Fenster, bleibt die Ablage auf Mittelbreite. Leere Andockbereiche werden nicht dauerhaft eingeblendet.
- Standard sind fünf gleich breite Grundspalten; die mittleren Fenster belegen jeweils drei davon. Die linke und rechte Trennlinie verändern die beiden Seitenbreiten unabhängig voneinander.
- Fensterpositionen, beide Spaltenbreiten, variable Fensterhöhen, eingeklappte Fenster und aufgeklappte Filter bleiben automatisch lokal gespeichert. **Einstellungen → Layout zurücksetzen** stellt die Standardanordnung her; Empfangsparameter bleiben erhalten.
- Frequenz, markierte Ziffer/Schrittweite, Betriebsart, Bandbreite, Quelle, Empfangsregler, Lautstärke, Zoom, Glättung, Wasserfallkontrast, Pegelversatz, Bandfilter und Senderfilter werden beim erneuten Öffnen wiederhergestellt. Den Empfang anschließend per Klick starten.
- Unter 1001 Pixel Fensterbreite werden die Bereiche lesbar untereinander angeordnet.
- Eigene Wasserfallpalette im Stil der ICOM-Bandanzeige: dunkles Blau, Blau, Cyan, Grün, Gelb bis Rot. Keine übernommenen ICOM-Grafiken.
- Spektrum und Wasserfall haben identische Diagrammbreiten. Rechts am Wasserfall steht die verschiebbare Farbskala: nach oben ziehen erhöht den Kontrast, nach unten ziehen verringert ihn. Die weiße Markierung und der Prozentwert zeigen die Einstellung; Doppelklick setzt sie auf 100 %. Separate Zoom- und Kontrastregler entfallen.
- Beide Frequenzachsen zeigen runde Hauptschritte und feinere Zwischenstriche. Die Beschriftung passt sich an Zoom und Fensterbreite an; die Empfangsfrequenz bleibt hervorgehoben.
- Zeitbasierte Spektrumglättung mit drei Geschwindigkeiten (Standard **Schnell**); Pegelskala mit langsamer Nachführung.
- **Diagrammeinstellungen:** Rechtsklick in HF-Spektrum, HF-Wasserfall, Audiospektrum oder Audiowasserfall öffnet das Menü für **Zoom, Geschwindigkeit, Glättung und Spitzenwerte**. Alternativ das Diagramm mit Tab fokussieren und **Umschalt+F10** oder die Menütaste drücken. **Escape** oder ein Klick außerhalb schließt das Menü. Der Zoom gilt für das jeweilige HF- bzw. Audio-Diagrammpaar; **1×** setzt den Audioausschnitt auf 50 Hz–20 kHz zurück. Geschwindigkeit und Glättung gelten gemeinsam für beide Bereiche. Auch die gelbe Spitzenlinie wird nun in beiden Spektren angezeigt. Alle Werte bleiben lokal und in JSON-Sicherungen gespeichert.
- **Wasserfall:** Bei Frequenzänderungen innerhalb des überlappenden Anzeigeausschnitts wandert die vorhandene Historie seitlich mit. Auch beim Ändern der Fenstergröße bleibt sie erhalten. Im Rechtsklick-Menü steuert **Schnell / Normal / Langsam** den zeitlichen Vorschub, unabhängig von der Spektrumglättung. Standard ist **Normal**. Ein Wechsel ohne überlappende Frequenzen, ein neuer Zoom oder Empfangsstart beginnt eine neue Historie.
- **Spitzenwerte:** Die Auswahl im Rechtsklick-Menü der Diagramme bietet **10 Sek., 20 Sek., 30 Sek., ∞ und Aus**; Standard ist **Aus**. **∞** hält die Spitzenwerte unbegrenzt, bis die Messung zurückgesetzt wird. Die gelbe Spitzenlinie übernimmt neue Signalspitzen sofort und sinkt innerhalb der gewählten Zeit zur aktuellen Spektrumkurve zurück. Bei konstantem Pegel erfolgt das Absinken linear. Neue höhere Spitzen beginnen die Zeit je Frequenz erneut. **Aus** blendet die Spitzenlinie aus. Beim Wechsel zwischen **10/20/30 Sekunden und ∞** bleibt die Spitzenlinie erhalten; eine neu gewählte Abklingzeit beginnt ab dem Wechsel. **Aus**, Frequenz-, Zoom-/Abtastratenwechsel oder ein neuer Empfangsstart setzen die Messung zurück. Die Auswahl bleibt lokal und in JSON-Sicherungen gespeichert. Alte Sicherungen mit eingeschalteten Spitzenwerten werden als **∞** übernommen; eine gespeicherte ausgeschaltete Anzeige bleibt **Aus**.
- **UTC im Wasserfall:** Frequenz- und Audiowasserfall zeigen alle fünf Sekunden eine dünne weiße Linie mit der Uhrzeit links darüber (weiterhin UTC, ohne ausgeschriebenen Zusatz), an den UTC-Sekunden 00, 05, 10 usw. Die Markierungen wandern mit der Historie nach unten. Beim Abstimmen bleiben die Uhrzeiten links.
- **Spektrumpegel:** Rechts steht der relative FFT-Pegel in dB. Die Y-Achse hat drei Griffbereiche: **oberes Drittel** ändert nur den oberen Grenzwert, **unteres Drittel** nur den unteren und **Mitte** verschiebt beide gemeinsam. Die Startzone bleibt während des Ziehens aktiv; die Grenzen halten mindestens 10 dB Abstand. Manuell gewählte Grenzen bleiben fest und werden lokal sowie in JSON-Sicherungen gespeichert. **Doppelklick / Pos1** stellt die automatische Pegelnachführung wieder her. Per Tab eine Zone wählen: **↑ / ↓** ändert sie um 1 dB, **Bild ↑ / ↓** um 5 dB; **Escape** bricht einen laufenden Zug ab. Die Anzeige ist keine kalibrierte dBm-Messung.
- UTC und lokale Systemzeit stehen gleichzeitig im Kopfbereich; die lokale Uhr folgt der Systemzeitzone einschließlich Sommerzeit.
- **Bandwahl:** Eigenes verschiebbares, einklappbares Fenster mit Suchfeld und Gruppen für HAM, KW-Rundfunk, LW/MW/UKW, BOS, Flugfunk, See-/Binnenfunk, CB/Freenet/PMR und Datenfunk. Ein Klick stellt Bandmitte, passende Betriebsart und Zoom ein; die markierte Frequenzziffer bleibt unverändert. Breite Bänder werden als Empfangsausschnitt gezeigt und können durch Ziehen erkundet werden. DAB öffnet Kanal 5C; weitere digitale Bereiche kennzeichnen gegebenenfalls fehlende Decoder. Bereiche außerhalb der bekannten Anwendungsgrenzen (0,1–1766 MHz) werden ausgeblendet. Die konkrete untere Hardwaregrenze ist über die Bibliothek nicht auslesbar; KW setzt einen geeigneten HF-Eingang bzw. Direct Sampling voraus. ITU-Region und Land sind auswählbar. Nationale Profile gibt es für Deutschland, Österreich, Schweiz, Frankreich, Niederlande, Vereinigtes Königreich, USA, Kanada, Australien und Neuseeland, zusätzlich allgemeine Profile für alle drei ITU-Regionen. Länderwahl und Regionswahl bleiben konsistent und werden zusammen mit Suchtext und Gruppe gespeichert. Die Senderdatenbank wird dadurch nicht gewechselt. [Bandbereiche und Quellen](BANDPLAN.md).
- Ein erster Klick auf eine andere Frequenzziffer markiert nur diese Stelle. Weitere Klicks auf die aktive Ziffer erhöhen in der oberen Hälfte und verringern in der unteren Hälfte die Stelle mit Übertrag. Die markierte Ziffer bestimmt die Schrittweite, auch nach einem Wechsel der Betriebsart.
- Diagrammklick wählt eine Frequenz; Ziehen mit linker Maustaste verschiebt das Band mit Handzeiger. Beides rastet in der gewählten Schrittweite ein. Mausrad: ruhiger Zoom 1× bis 32× in kleineren Stufen (jeweils Faktor √2), mit gesammelten Impulsen und begrenzter Wiederholrate. Alternativ +/− im fokussierten Diagramm, Pos1/Home setzt auf 1×. Beide Ansichten bleiben synchron.
- **Direkte MHz-Eingabe:** Rechtsklick auf die Frequenzziffern (oder **F2**) ersetzt diese durch das Eingabefeld. **Enter** oder Verlassen des Felds übernimmt eine gültige Frequenz; **Escape** verwirft die Eingabe. Danach erscheinen wieder die Ziffern. Komma und Punkt werden als Dezimalzeichen angenommen; Pfeiltasten ↑ / ↓ an der Ziffer stimmen ab, ← / → wählen die Stelle. Diagramme lassen sich auch mit ← / → abstimmen.
- EiBi B26 mit UTC-Datum/Uhrzeit und Wochentagen; UKW-Beobachtungen aus OnAir-channels. UKW-Daten sind regional lückenhaft und haben keinen Zeitplan.
- RDS-Decoder mit CRC-Prüfung, Sendername, PI, Radiotext und **RT+**. Oben steht der zuletzt vollständig empfangene Radiotext mit Zeilenumbruch, auch ohne RT+. Darunter gibt es drei zunächst zugeklappte Bereiche: **Titel / Interpret**, **Wetter** und **Verkehrsmeldungen**. Musikeinträge erscheinen als **Titel / Interpret**, ohne zusätzliche Beschriftungen; fehlende Angaben als **—**. Das gesamte RDS-Fenster scrollt gemeinsam, die aufgeklappten Listen haben keine eigenen Scrollbalken.
- **Senderverläufe:** Die letzten **zehn Meldungen je Bereich und Sendername** werden lokal im Browser gespeichert, neueste zuerst. Auch der letzte Radiotext wird wiederhergestellt. Bekannte Frequenzen zeigen den gespeicherten Verlauf sofort beim Zurückschalten; derselbe bestätigte Sendername auf einer weiteren Frequenz erhält denselben Verlauf. Erst nach zweimal vollständig empfangenem Sendernamen werden neue Texte dauerhaft zugeordnet, damit PS-Fragmente keine eigenen Sender erzeugen. Frequenz-/Senderwechsel, ein neuer Empfangsstart und Browser-Neustarts löschen die Verläufe nicht. Wiederholungen erzeugen keinen zusätzlichen Eintrag; getrennte Titel-/Interpret-Tags desselben Stücks ergänzen den bestehenden Eintrag. Der Maus-Hinweis zeigt die ursprüngliche Empfangszeit in der lokalen Zeitzone. Die Verläufe werden je Browserprofil und Adresse gespeichert und sind Bestandteil der JSON-Einstellungssicherung. Beim Laden werden gespeicherte Sendernamen, Frequenzzuordnungen und Empfangszeiten wiederhergestellt; ältere Sicherungen ohne Verläufe lassen vorhandene Meldungen unverändert. Auf-/Zuklappen bleibt weiterhin lokal und in JSON-Sicherungen gespeichert.
- **RT+ setzt entsprechende Kennungen des Senders voraus.** Zuordnung über ODA-Gruppe 3A, AID `0x4BD7`, anschließend die angekündigte Anwendungsgruppe (kein fest verdrahtetes 11A). Ausgewertet werden `ITEM.TITLE`, `ITEM.ARTIST`, `INFO.WEATHER` und `INFO.TRAFFIC`. Nachrichten und andere nicht zugeordnete Texte bleiben im aktuellen Radiotext sichtbar; es gibt keine Schlüsselwort-Erkennung. Neue Tags werden erst mit frisch empfangenem vollständigem Text ausgewertet, deshalb kann die Kategorie eine Textwiederholung später erscheinen. Item-Toggle/Running, Textwechsel, ungültige Zeichenpositionen und Senderwechsel werden berücksichtigt; der RDS-Zeichensatz erhält unter anderem Umlaute und Akzente. Formatbeschreibung: [EBU – RadioText Plus](https://tech.ebu.ch/docs/techreview/trev_307-radiotext.pdf).

RDS verwendet eine Kanalfilterung vor der Abtastratenreduktion und eine gefilterte Umsetzung des 57-kHz-Unterträgers. Zuvor konnten stärkere Nachbarsender durch ungefiltertes Überspringen von IQ-Abtastwerten die Dekodierung verhindern. Das RDS-Fenster zeigt jetzt die Zahl gültiger Gruppen und die verarbeitete Empfangsdauer. Nur WFM unterstützt RDS; nach Frequenzwechsel und Empfangsstart beginnt die Suche neu.

Die Speicherung gilt für dasselbe Browserprofil und dieselbe Adresse. Für einen zuverlässigen lokalen Betrieb mit gespeicherten Einstellungen `zsh Start.command` verwenden und stets `http://127.0.0.1:4173/` öffnen. Beim direkten Datei-Aufruf ist das Speicherverhalten browserabhängig. Details: [Lokale Einstellungen](INSTALLATION.md#lokale-einstellungen).

## Einstellungen sichern und laden

**Einstellungen** in der Kopfzeile öffnet **Sichern… / Laden…** sowie **Layout zurücksetzen / Alles zurücksetzen**. Die JSON-Datei enthält Empfangsparameter, Filter, vollständiges Fensterlayout, Favoriten und die RDS/RT+-Senderverläufe. Bei allen elf Fenstern werden Position und Reihenfolge, Auf-/Zuklappzustand und bei größenveränderbaren Fenstern die Höhe gespeichert; automatische Höhen werden ebenso wiederhergestellt wie manuelle. Beide Spaltenbreiten und die aufgeklappten RDS-Unterbereiche bzw. Senderfilter bleiben erhalten. Sie kann auch auf einem anderen Rechner geladen werden. Beim Laden werden nur enthaltene Parameter übernommen; fehlende und unbekannte Angaben bleiben unverändert. Teildateien sind möglich. Ältere vollständige Exporte mit weggelassenen Offen-/Automatikwerten werden beim Laden vervollständigt. Eine geladene Sicherung hat Vorrang vor den bisherigen Browserdaten; alle Bereiche werden zusammen übernommen. Auch bei erneutem Laden derselben Datei wird die Seite neu geladen; der Empfang startet anschließend per Klick. Weitere aktuelle OpenSDR-Tabs derselben Browseradresse laden den neuen Stand ebenfalls neu. Alte Einzelwerte und noch ausstehende Schreibzugriffe können den Import nicht ersetzen. Spätere Änderungen durch die Bedienung bleiben weiterhin gespeichert. **Alles zurücksetzen** stellt nach einer Bestätigung sämtliche Standardwerte wieder her und leert die Favoriten sowie die RDS-Verläufe. Die Browsersprache bleibt unabhängig davon. [Details](INSTALLATION.md#einstellungen-als-datei-sichern-und-laden).

## Sprache und Empfänger

Die Oberfläche verwendet die erste unterstützte Sprache der Browser-Sprachliste: **Deutsch, Englisch, Französisch oder Italienisch**, sonst Englisch. Nach einer Änderung der Browsersprache die Seite neu laden. Die Sprache verändert weder die gewählte ITU-Region noch das Land. Standard bleibt Deutschland / Region 1.

Zusätzlich zu Verstärkung, Abtastrate, Direct Sampling, Frequenzkorrektur und Stereo gibt es **Bias-Tee**, **Rauschsperre für NFM/AM/SSB**, **WFM-Deemphasis 50/75 µs**, **CW-Tonhöhe 300–1200 Hz** und drei **Puffergrößen**. Einstellungen für andere Betriebsarten sind ausgegraut und bleiben gespeichert. Einzelheiten und Grenzen: [Empfänger einstellen](INSTALLATION.md#empfänger-einstellen).

### English quick start

Clone the repository and open `OpenSDR/index.html` in Chrome or Edge. The root `index.html` is the project website. Keep the application and its `assets/` and `vendor/` subdirectories together; no build or npm is needed. The interface follows your browser's preferred German, English, French or Italian language. Select **Test signal (no receiver)** and **Start reception** to try the application without hardware. For persistent settings or if USB is blocked on file URLs, run `zsh Start.command` on macOS (Python 3.9+) and use `http://127.0.0.1:4173/`. Update with `git pull --ff-only` and reload.

## Aufbau und Entwicklung

Die folgenden Pfade beziehen sich auf den Programmordner `OpenSDR/`. Die npm-Befehle in diesem Ordner ausführen.

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Fertige Anwendung |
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

Der Build erneuert die fertigen Dateien im Programmordner `OpenSDR/` und erzeugt dort `dist/` als eigenständiges Anwendungspaket mit Quellen und Lizenzen. Die Projektwebseite eine Ebene darüber bleibt unverändert. Für die gemeinsame Bereitstellung von Webseite und Anwendung das vollständige Repository verwenden. Alle Pfade sind relativ. Der USB-Stick ist am Rechner des Besuchers angeschlossen. Senderdaten aktualisieren: `npm run update:eibi` bzw. `npm run update:fm`, danach neu bauen und die Änderungen committen.

## Prüfung und Lizenzen

Automatische Tests prüfen Zeitfilter, CSV, Frequenzsuche, Ziffernüberträge, Frequenzraster, serielle USB-Abstimmung, RDS, Spektrumglättung, Wasserfallverschiebung und -zeitbasis, Länderprofile, Übersetzungen, CW-Tonhöhe, WFM-Deemphasis, Audio-RMS/FFT und Stereo-Phasenlage sowie das Speichern, Validieren und Wiederherstellen der Einstellungen. Browserprüfungen decken responsive Breiten, Andocken, beide Trennlinien, Größenänderung, das Wiederöffnen mit gespeicherten Parametern und die Testsignal-Verarbeitung ab. Der direkte `file://`-Aufruf kann in der automatisierten Browserumgebung nicht geprüft werden; der lokale HTTP-Start ist getestet.

Der RDS-Regressionstest enthält selbst erzeugte Signale mit Stereo-Multiplex, Taktabweichung, Rauschen und einem stärkeren Nachbarsender bei 1,024 / 2,048 / 2,4 MS/s. Der bisherige Decoder erkannte darin bei 2,048 MS/s keine Gruppe; der überarbeitete Decoder liefert bei allen drei Raten PI und vollständigen Sendernamen. Zusätzlich wurde die öffentliche [PySDR-UKW-Aufnahme](https://pysdr.org/content/rds) mit 250 kS/s geprüft: PI `571D`, 45 gültige Gruppen in vier Sekunden und vollständiger Radiotext. Die externe Aufnahme ist nicht im Repository enthalten. Echter Live-Empfang am USB-Stick ist weiterhin nicht hardwareseitig verifiziert.

Gesamtanwendung mit DAB/DAB+: GPL-3.0-or-later. Bisheriger eigener Code weiterhin MIT. Web RTL-SDR und Signals: Apache-2.0. Die Daten haben eigene Bedingungen. Vollständige Hinweise: [licenses.html](licenses.html) (formatierte lokale Seite) und [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Bei Weitergabe alle Lizenzdateien und Hinweise mitliefern.

## DAB/DAB+

Betriebsart mit lokaler MP2-/AAC-Dekodierung und DAB-Programmliste im DAB-Fenster sowie in der Senderliste. DAB liegt im Standard direkt unter Betriebsart, RDS darunter. DAB, RDS und Senderliste sind zunächst eingeklappt. **Suchen** prüft alle DAB-Kanäle mit **500 ms Zeitbudget pro Kanal einschließlich Abstimmen**. DAB-Synchronisation genügt als Treffer; die Programmliste wird beim anschließenden Empfang geladen. Leere und schwache Kanäle werden ohne verlängerte Wartezeit übersprungen. Test ohne Stick: Quelle Testsignal, Betriebsart DAB, Kanal 5C; OFFgrid Plus oder OFFgrid Classic wählen. [Anleitung und Grenzen](DAB.md).
