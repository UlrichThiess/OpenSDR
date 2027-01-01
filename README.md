# OpenSDR

**[English version ↓](#english)**

## Deutsch

[opensdr.io](https://opensdr.io) · [Anwendung und Funktionen](OpenSDR/README.md) · [Installation](OpenSDR/INSTALLATION.md) · [Änderungen](OpenSDR/CHANGELOG.md)

OpenSDR ist ein freier Radioempfänger im Browser. Über öffentliche KiwiSDR lässt sich Kurzwelle weltweit ohne eigene Antenne hören. Für den Empfang vor Ort unterstützt OpenSDR RTL-SDR und den [SDRplay RSPduo](OpenSDR/RSP.md) per USB. Die Oberfläche ist auf Deutsch, Englisch, Französisch, Italienisch, Spanisch, Niederländisch, Polnisch und Portugiesisch verfügbar.

### [OpenSDR 2.9.2](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.9.2) · DRM30, DMR und STANAG 4285

- **Drei neue Decoder** · Digitalen Rundfunk mit DRM30 hören, DMR-Gesprächsgruppen auf zwei Zeitschlitzen verfolgen und unverschlüsselten STANAG-4285-Fernschreibtext lesen. Alle drei Betriebsarten lassen sich mit einem Testsignal ausprobieren.
- **Spektrum** · Der Kontrastregler des Wasserfalls steuert auch die Regenbogenfarben in 2D und 3D. Beim Zoomen bleibt das Spektrum sichtbar.
- **Senderwahl** · Ein Klick auf einen Sender in der Weltkarte schließt die Karte und stellt Frequenz und Betriebsart ein.

[Neu in 2.9.2](https://opensdr.io/#neu) · [Startfertiges ZIP](https://github.com/UlrichThiess/OpenSDR/archive/refs/tags/v2.9.2.zip) · [Alle Änderungen](OpenSDR/CHANGELOG.md)

### NAVTEX, APRS und HFDL

| Decoder | Einstieg | Empfang |
|---|---|---|
| [NAVTEX](OpenSDR/README.md#navtex) | Umschalt+N · 518 kHz | Seewetter und Warnmeldungen. Die Senderliste enthält 269 Einträge mit Sendezeiten in UTC. |
| [APRS](OpenSDR/README.md#aprs) | P · 144,800 MHz in Europa | Positionen, Nachrichten und Statusmeldungen aus dem Amateurfunk. Auf Kurzwelle etwa 10,1476 MHz USB wählen. |
| [HFDL](OpenSDR/README.md#hfdl) | H · 8,942 MHz USB | Flugfunk auf Kurzwelle. Die grün markierten Frequenzen wurden von einer Bodenstation als aktiv gemeldet. |

**W** öffnet die [Weltkarte](https://opensdr.io/#muf-weltkarte). Bei ADS-B, HFDL, AIS und APRS richtet sich der Ausschnitt nach den empfangenen Positionen. Städte, Gewässer und Verwaltungsgrenzen lassen sich einzeln einblenden.

### Schiffe mit AIS und Wetterkarten mit WFAX

**AIS** empfängt mit einem RTL-SDR oder RSPduo beide AIS-Kanäle gleichzeitig. Die Taste **I** stellt 162 MHz ein. Ein Klick in die [Schiffsliste](screenshots/panel-ais.jpg) öffnet die [Weltkarte mit den empfangenen Positionen](screenshots/map-ais.jpg). Die beiden Screenshots zeigen Testschiffe auf dem Rheinseitenkanal.

**WFAX** empfängt Wetterkarten auf Kurzwelle, auch über KiwiSDR. In der Senderliste nach **WFAX** suchen und einen Sender wählen. Das [WFAX-Fenster](screenshots/panel-wfax.jpg) zeigt die laut Plan laufende Karte oder den nächsten Start in UTC. Der Decoder erkennt Bildanfang und Bildende, korrigiert Schräglauf und speichert auf Wunsch als PNG.

### Digital Radio Mondiale

**[DRM](OpenSDR/README.md#drm)** empfängt digitalen Rundfunk auf Lang-, Mittel- und Kurzwelle. Die Senderliste und die Radioskala wählen die Betriebsart automatisch. Im DRM-Fenster lassen sich die Programme wechseln und Empfangsqualität, Radiotext und übertragene Bilder ablesen.

### DMR

**[DMR](OpenSDR/README.md#dmr)** oder **Umschalt+D** öffnet beim Empfang ein Fenster für beide Zeitschlitze. Es zeigt Signalqualität, Color Code, Teilnehmer-IDs, Gesprächsgruppen und die letzten 100 Rufe. Die Wiedergabe unverschlüsselter Sprache wechselt automatisch oder bleibt auf TS 1 oder TS 2.

### STANAG 4285

**[STANAG](OpenSDR/README.md#stanag-4285)** oder **Umschalt+S** öffnet den Kurzwellen-Decoder mit Qualitätsbalken, automatischer Datenratenerkennung und Ausgabe in ITA2, ASCII oder HEX. Die Suche nach **STANAG 4285** zeigt 83 Frequenzen mit dokumentierten Klartextaussendungen. Die Signalanalyse erkennt STANAG 4285 und misst bei Zweiton-FSK Baudrate und Frequenzabstand.

Alle drei Betriebsarten lassen sich unter **Einstellungen → Quelle → Testsignal** ohne Hardware ausprobieren.

### ADS-B und Flugspuren auf der Weltkarte

Mit RTL-SDR oder RSPduo lassen sich **1090 MHz (1090ES)** oder **978 MHz (UAT)** empfangen. Die Taste **B** wählt ADS-B. Ein Klick auf eine türkisfarbene Flugkennung zeigt die letzte Position und die empfangene Spur. Die [beiden Screenshots](https://opensdr.io/#adsb) zeigen synthetische Testflüge. Ohne Hardware steht unter **Einstellungen → Quelle → Testsignal** das Flugzeug **TEST1234** bereit.

- Das Tabellen- und das Globussymbol öffnen das Verzeichnis mit 5.420 Betreiberkennungen und die Weltkarte. Flugzeugdetails können per ICAO-Adresse über ADSBDB ergänzt werden.
- Separate Fenster kehren beim Start von OpenSDR oder beim passenden Empfang an ihren Platz zurück. Der [Fensterfokus für Chrome](OpenSDR/INSTALLATION.md#chrome-erweiterung-für-den-fensterfokus) bleibt optional. Version 1.3.0 ist weiterhin aktuell.
- Beim Empfängerwechsel bleiben Bandwahl, Suche, Filter, Sortierung und Listenposition erhalten.

### SSTV, CW, DCF77 und DGNSS

[Die Decoder mit fünf Bildschirmaufnahmen](https://opensdr.io/#decoder) zeigen, wie aus Funksignalen Bilder, Text, Zeitangaben und Korrekturdaten werden. Die Beispiele verwenden synthetische Signale.

| Betriebsart | Beispiel | Anzeige |
| --- | --- | --- |
| [SSTV](OpenSDR/README.md#sstv) | 14,230 MHz | Automatische Erkennung von 14 analogen Bildformaten, zeilenweiser Aufbau und PNG-Export |
| [CW](OpenSDR/README.md#cw-und-ndb-funkfeuer) | Morsezeichen | Text, Tempo, gemessener Ton und Signalqualität |
| AM mit NDB | LHR auf 337 kHz | Automatische Zuordnung von Morsekennung und Frequenz zu Lahr im CW-Fenster |
| [DCF77](OpenSDR/README.md#dcf77) | 77,5 kHz | Sekundenmarken, Datum, MEZ oder MESZ und UTC |
| [DGNSS](OpenSDR/README.md#dgnss) | 293,5 oder 284 kHz | RTCM-2-Korrekturen mit 100 oder 200 bit/s, nur zur Beobachtung |

**Abstimmung und Filter** · Die Senderliste reicht bis zur Längstwelle. Der RSPduo lässt sich über SMA von 1 kHz bis 2 GHz abstimmen. Die Filterränder lassen sich im 2D-Spektrum und Wasserfall ziehen. Favoriten speichern Softwarefilter und Hardwarebandbreite.

### FT4 und FT8 auf der Weltkarte

Der gemeinsame Filter gilt für die letzten 1.000 Meldungen und die Karte. Ein Klick auf die Weltkugel öffnet die Karte mit den Kontaktlinien des gefilterten Rufzeichens. Ein erneuter Klick auf das Rufzeichen löscht den Filter.

**[FT4 / FT8](https://opensdr.io/#ft4-ft8)** startet beide Decoder auf derselben Frequenz. Die erste Meldung öffnet das Empfangsfenster. FT4 ist violett, FT8 gelb. Der Balken zeigt die beste Synchronisation der letzten acht Sekunden. Ein Klick auf ein Rufzeichen filtert die Liste. Die Suche `FT8 CQ` zeigt alle CQ-Rufe in FT8.

![FT4 und FT8 im gemeinsamen Empfangsfenster mit Testsignal](screenshots/panel-ft8.jpg)

**Ohne Empfänger testen** geht über **Einstellungen → Quelle → Testsignal**. Auf **5,357 MHz** abstimmen, **FT4 / FT8** wählen und den Empfang starten. Auf 40 m liegen die üblichen Einstellfrequenzen bei 7,0475 MHz für FT4 und 7,074 MHz für FT8.

**[Kontaktlinien auf der Weltkarte](https://opensdr.io/#ft-kontakte)** folgen dem kürzeren Großkreis. Den Schalter **FT4 / FT8** einschalten und die Maus auf ein Rufzeichen bewegen. Die Karte verbindet die Station mit ihren Gegenstationen aus direkt adressierten Meldungen, sofern beide Locator bekannt sind.

![Beispieldaten mit vier FT8-Kontakten von DL1ABC im Feld JN38](screenshots/map-ft8.jpg)

[Neun Empfangsfenster mit Bildschirmfotos](https://opensdr.io/#fenster) · [FT4 und FT8 im Detail](OpenSDR/README.md#ft4-und-ft8)

### RTTY und WSPR-Empfangswege

**[RTTY](https://opensdr.io/#rtty)** decodiert Funkfernschreiben direkt im Browser. In der Senderliste nach **DDH47** suchen und **DWD 2 Pinneberg** auf **147,3 kHz** wählen. Das RTTY-Fenster öffnet sich beim ersten lesbaren Zeichen. Mit der Quelle **Testsignal** lässt sich der Decoder auf dieser Frequenz auch ohne Funkempfänger ausprobieren.

![RTTY-Fenster mit Testsignal, gemessenen Tönen und decodiertem Text](screenshots/rtty.jpg)

**[WSPR](https://opensdr.io/#wspr)** zeigt bis zu 120 gemeldete Empfangswege aus den letzten 15 Minuten. Die orangefarbenen Linien verbinden Sender und Empfänger, helle Punkte markieren den Empfangsort. Beim Überfahren einer Linie erscheinen Rufzeichen, Locator, Zeit, Frequenz, Signal-Rausch-Abstand und Entfernung.

![WSPR-Meldung von Australien nach Neuseeland](screenshots/wspr.jpg)

### Weltkarte, DX-Cluster und Amateurfunk-Baken

Unter **Einstellungen → Weltkarte…** oder per Klick auf den farbigen Punkt in der Bandwahl öffnet sich die Karte. **MUF(3000)** zeigt die geschätzte höchste nutzbare Frequenz für einen 3.000-km-Sprung. **foF2** zeigt die kritische Frequenz der F2-Schicht bei senkrechtem Einfall. Mit einem Maidenhead-Locator zeigt die Karte den kurzen Weg **SP** als durchgezogene und den langen Weg **LP** als gestrichelte Linie. Rechts unten stehen für beide Wege Peilung und Entfernung zum Mauszeiger.

Die Bandpunkte vergleichen die Bandgrenzen mit der MUF(3000) am Locator. **Tag/Nacht** markiert die Lichtgrenze. Das zuschaltbare Locator-Raster wird beim Hineinzoomen feiner. Der Locator bleibt im Browser. [Bandpunkte ausprobieren](https://opensdr.io/#muf-weltkarte)

![Weltkarte mit beiden Funkwegen von Berlin nach Australien und aktuellen DX-Spots](screenshots/weltkarte.jpg)

**DX-Cluster** zeigt die letzten 15 Minuten in der Senderliste, auf der Radioskala und auf Wunsch in der Weltkarte. OpenSDR fragt bei Bedarf alle 30 Sekunden neue Meldungen ab. Türkise Kreise fassen benachbarte Spots zusammen. Bei manchen Stationen ist nur das Land bekannt. Ein Klick in der Liste oder auf der Skala stimmt den Empfänger ab.

**Amateurfunk-Baken** enthält 3.188 Einträge aus aller Welt. Die Radioskala zeigt auf fünf Frequenzen alle zehn Sekunden das nächste Rufzeichen laut IBP-Sendeplan. Ein Empfang vor Ort lässt sich durch Abhören prüfen. [Quellen und Lizenzen](OpenSDR/THIRD_PARTY_NOTICES.md)

### Bandwahl und Senderliste

In **Bandwahl / Senderliste** ein Band wählen oder nach Sender, Frequenz, Betriebsart und Sprache suchen. Die sortierbare Spalte **Betriebsart** zeigt den beim Anklicken gewählten Empfangsmodus. `BBC English` findet die englischsprachigen Sendungen der BBC in Liste und Radioskala. Ein Klick auf einen Treffer stellt Frequenz, Betriebsart, Bereich und Band ein. Alle Treffer auf derselben Frequenz werden markiert. Eine manuelle Eingabe setzt **Bereich** und **Band** auf **Alle** und bleibt nach dem Klick erhalten. Per Rechtsklick sucht **Alternativen…** nach weiteren Frequenzen des Senders. Die Auswahl einer Alternative leert das Suchfeld und stellt den vorigen Bereich und das Band wieder her, sofern beide passen. **Favorit…** übernimmt den gewählten Eintrag. Die Suche schaltet **Spektrum** und **Umkreis** vorübergehend aus. Nach der Frequenzwahl oder am Ende der Suche gelten wieder die vorherigen Einstellungen. **Zeitplan** zeigt die zur gewählten UTC-Zeit vorgesehenen Sender an.

Beim Verweilen auf einer Zeile zeigt das Erklärungsfenster Name, Frequenz, Modulation, Sendeleistung, Herkunftsland, Zielgebiet, Sendeort und Koordinaten, soweit bekannt. Mit Locator folgen Peilung und Entfernung zum Sender, danach die Ausrichtung der Sendeantenne. Alle Sendezeiten und Sprachen bleiben auch mit Zeitfilter sichtbar.

[Senderdetails an zwei Beispielen vergleichen](https://opensdr.io/#senderliste)

### DVB-T und DVB-T2 im Browser

Mit dem **SDRplay RSPduo**, einer UHF-Antenne und einem WebUSB-Browser wie Chrome oder Edge lassen sich freie Fernsehprogramme empfangen. **DVB** (Taste **V**) wählen, den Empfang starten und mit **Suchen** die Kanäle 21 bis 48 prüfen. Für DVB-T2 HD in Deutschland wird in der Regel HEVC-Unterstützung benötigt.

Ohne Empfänger lässt sich das Testbild mit Ton über **Testsignal → DVB → Kanal 21 (474 MHz)** starten. [Anleitung und Voraussetzungen](OpenSDR/README.md#dvb-t-und-dvb-t2)

Der **ICOM RC-28** unterstützt fünf Geschwindigkeitsstufen für die Abstimmung.

### Interaktive Radioskala

**Einstellungen → Radioskala** blendet Bänder, Betriebsarten und mögliche Sender im Signal-Wasserfall ein. Ein Klick auf einen Namen oder Rahmen stellt Frequenz und Betriebsart ein. Die Markierungen folgen der Abstimmung und dem Zoom. Empfangene RDS- und DAB-Namen haben Vorrang.

Die Senderliste und die Radioskala enthalten die Ausgabefrequenzen von Amateurfunk-Relais aus HearHam und afu.tools. Die Suche findet auch hinterlegte frühere Rufzeichen wie DB0YE für DB0DB am Hochblauen. Mit **Locator** und **Umkreis (km)** blendet der Schalter **Umkreis** auf VHF und UHF bekannte Standorte außerhalb des Radius aus. Einträge ohne Koordinaten bleiben sichtbar. Bei automatischer Länderwahl berücksichtigt das Feld JN37SV beispielsweise Deutschland und Frankreich. Ohne Locator dient die Browsersprache als Vorgabe.

[Radioskala ausprobieren](https://opensdr.io/#radioskala) · [Datenquellen und Grenzen](OpenSDR/BANDPLAN.md)

### KiwiSDR direkt im Browser

Der Browser prüft die Verfügbarkeit und empfängt Ton und Spektrum direkt vom ausgewählten KiwiSDR. Für die Webseite genügt statisches Hosting.

1. [KiwiSDR-Auswahl öffnen](https://opensdr.io/OpenSDR/index.html#kiwisdr) oder in der Anwendung **Einstellungen → Quelle → KiwiSDR…** wählen.
2. Land und bei Bedarf Ort wählen. **Verfügbar** zeigt Empfänger mit freiem Platz und Freigabe für externe Programme. Die Farbe der Laufzeit zeigt, wie schnell der Empfänger auf die Statusabfrage antwortet.
3. Mit **+** einen Empfänger benennen und speichern. Der Empfang startet. Ein Klick auf den gespeicherten Namen unter **Einstellungen** verbindet erneut.

![KiwiSDR-Auswahl mit freien Plätzen und farbigen Laufzeiten](screenshots/kiwisdr.jpg)

KiwiSDR unterstützt AM, USB, LSB, CW, RTTY, SSTV, WFAX, DCF77, DGNSS, FT4, FT8 und NFM sowie die lokalen Audiofilter. Ein freier Audiokanal garantiert kein Spektrum. Bei ausbleibenden Daten fordert OpenSDR den Wasserfall erneut an.

**Bei Zugriffsproblemen** öffnet der gelbe oder rote Button in der Auswahl die Anleitung. HTTPS-Empfänger mit sicheren WebSockets benötigen keine Ausnahme für unsichere Inhalte. Alternativ lässt sich **OpenSDR-Kiwi.html** aus der Auswahl herunterladen und lokal in Chrome öffnen. HTTP bleibt unverschlüsselt.

[KiwiSDR-Anleitung und Datenschutz](docs/kiwisdr.md) · [Startfertiges ZIP](https://github.com/UlrichThiess/OpenSDR/archive/refs/tags/v2.9.2.zip) · [Versionshinweise](OpenSDR/CHANGELOG.md)

### Verzeichnisstruktur

| Pfad ab Repository-Hauptverzeichnis | Inhalt |
| --- | --- |
| `index.html` | Projektwebseite mit Browserprüfung und Startbutton |
| `OpenSDR/index.html` | Startfertige Anwendung |
| `OpenSDR/assets/`, `OpenSDR/vendor/` | Programmdateien und Bibliotheken |
| `OpenSDR/src/`, `OpenSDR/scripts/`, `OpenSDR/test/` | Quellen, Build und Tests |
| `Start.command` | Lokaler Start der Webseite samt Anwendung auf dem Mac |
| `Update.command` | Lokalen Server beenden, Git aktualisieren und neu starten |
| `.git/` | Lokale Git-Verwaltung im Hauptverzeichnis; nicht in `OpenSDR/` verschieben |

Der Startbutton verwendet **`./OpenSDR/index.html`**. Dadurch funktioniert die Installation auch unter einem zusätzlichen URL-Unterverzeichnis. Für die Benutzung sind weder npm noch ein Build erforderlich.

### Mac

Die folgenden Befehle installieren OpenSDR in einem neuen Ordner.

```sh
git clone https://github.com/UlrichThiess/OpenSDR.git "$HOME/OpenSDR"
cd "$HOME/OpenSDR"
zsh Start.command
```

Python 3.9 oder neuer und Google Chrome werden benötigt. Die Webseite öffnet sich unter `http://127.0.0.1:4173/`, die Anwendung unter `http://127.0.0.1:4173/OpenSDR/index.html`. Das Terminal während der Nutzung offen lassen. OpenSDR-Kiwi.html aus der KiwiSDR-Auswahl läuft lokal im Browser ohne Server. Auch das entpackte OpenSDR/index.html kann für KiwiSDR direkt geöffnet werden.

Nach dem Aktualisieren die Seite im Browser neu laden.

```sh
git -C "$HOME/OpenSDR" pull --ff-only
```

Unter macOS übernimmt `Update.command` auch den Neustart des Servers.

```sh
zsh "$HOME/OpenSDR/Update.command"
```

Das Skript beendet den OpenSDR-Server auf Port 4173 und startet nach erfolgreichem Git-Update `Start.command`. Bei einem fehlgeschlagenen Update bricht es ab. Nach dem Start die Anwendung mit **⌘⇧R** neu laden.

**Bereits manuell verschobene Dateien oder eine eigene Webseite im alten Checkout?** Zuerst die [einmalige Umstellung](MIGRATION.md) durchführen. Ein normaler Pull darf lokale Änderungen nicht überschreiben.

[Lizenzen](LICENSE) · [Drittanbieter und Quellen](OpenSDR/THIRD_PARTY_NOTICES.md)

### Mitmachen

Beiträge zu Code, Tests, Daten und Übersetzungen sind willkommen. Ideen und Wünsche erreichen das Projekt unter [info@opensdr.io](mailto:info@opensdr.io).

---

## English

[Zur deutschen Version ↑](#deutsch) · [opensdr.io](https://opensdr.io) · [Features](OpenSDR/README.md) · [Installation](OpenSDR/INSTALLATION.md) · [Changelog](OpenSDR/CHANGELOG.md)

OpenSDR is a free software-defined radio that runs in a web browser. Public KiwiSDR receivers make it possible to listen to shortwave around the world without a local antenna. For local reception, OpenSDR supports RTL-SDR and the [SDRplay RSPduo](OpenSDR/RSP.md) over USB. The interface is available in German, English, French, Italian, Spanish, Dutch, Polish and Portuguese.

### [OpenSDR 2.9.2](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.9.2) · DRM30, DMR and STANAG 4285

- **Three new decoders** · Listen to DRM30 broadcasts, follow DMR talkgroups across two time slots and read clear text sent over STANAG 4285. Each mode includes a test signal.
- **Spectrum** · Waterfall contrast now controls the rainbow colours in both 2D and 3D. The spectrum stays visible while zooming.
- **Station selection** · Selecting a station on the world map closes the map and sets the frequency and mode.

[What's new in 2.9.2](https://opensdr.io/?lang=en#neu) · [Ready-to-run ZIP](https://github.com/UlrichThiess/OpenSDR/archive/refs/tags/v2.9.2.zip) · [All changes](OpenSDR/CHANGELOG.md)

### NAVTEX, APRS and HFDL

| Decoder | Start here | What it receives |
|---|---|---|
| [NAVTEX](OpenSDR/README.md#navtex) | Shift+N · 518 kHz | Marine forecasts and warnings. The station list includes 269 entries with UTC schedules. |
| [APRS](OpenSDR/README.md#aprs) | P · 144.800 MHz in Europe | Amateur radio positions, messages and status reports. For shortwave, try 10.1476 MHz USB. |
| [HFDL](OpenSDR/README.md#hfdl) | H · 8.942 MHz USB | Aircraft reports on shortwave. Green markers indicate frequencies reported active by a ground station. |

Press **W** to open the [world map](https://opensdr.io/?lang=en#muf-weltkarte). The map fits the positions received via ADS-B, HFDL, AIS or APRS. Cities, waterways and administrative boundaries can be switched on independently.

### AIS ship tracking and WFAX weather charts

**AIS** receives both marine channels at once with an RTL-SDR or RSPduo. Press **I** to tune to 162 MHz. Click a vessel in the [ship list](screenshots/panel-ais.jpg) to see its reported positions on the [world map](screenshots/map-ais.jpg). Both screenshots show test vessels on the Grand Canal d’Alsace.

**WFAX** receives shortwave weather charts, including via KiwiSDR. Search for **WFAX** in the station list and select a station. The [WFAX window](screenshots/panel-wfax.jpg) shows the scheduled chart or the next start in UTC. The decoder detects start and stop signals, corrects slant and can save the image automatically as a PNG.

Try all five decoders without hardware under **Settings → Source → Test signal**. Signal analysis also measures baud rate and shift for two-tone FSK.

### Digital Radio Mondiale

**[DRM](OpenSDR/README.md#drm)** receives digital broadcasts on long, medium and short waves. The station list and radio dial select DRM automatically. The DRM panel offers programme selection, audio quality, radio text and slides.

### DMR and STANAG 4285

**[DMR](OpenSDR/README.md#dmr)** displays both time slots, colour code, radio IDs and talkgroups. With an RTL-SDR or RSPduo, select TS 1, TS 2 or automatic playback of unencrypted voice calls.

**[STANAG 4285](OpenSDR/README.md#stanag-4285)** detects the data rate and interleaving. The station list includes 83 documented frequencies. The decoder displays ITA2, ASCII or hexadecimal data. It does not decrypt transmissions.

### ADS-B and aircraft tracks on the world map

An RTL-SDR or RSPduo can receive **1090 MHz (1090ES)** or **978 MHz (UAT)**. Press **B** for ADS-B. Select a turquoise flight identifier to see the last position and the track on the map. The [screenshots](https://opensdr.io/?lang=en#adsb) use synthetic signals. For a hardware-free demo, select **Settings → Source → Test signal** to receive **TEST1234**.

- The table and globe buttons open a directory of 5,420 operator codes and the map. OpenSDR can query ADSBDB by ICAO address for aircraft details.
- Detached windows return to their saved positions at startup or when reception resumes. The [Chrome focus extension](OpenSDR/INSTALLATION.md#chrome-erweiterung-für-den-fensterfokus) remains optional. Version 1.3.0 is still current.
- Switching receivers preserves the selected band, search terms, filters, sort order and scroll position.

### SSTV, CW, DCF77 and DGNSS

[Five screenshots of the decoders](https://opensdr.io/?lang=en#decoder) show synthetic signals decoded in the browser.

| Mode | Example | Display |
| --- | --- | --- |
| SSTV | 14.230 MHz | Automatic detection of 14 analogue picture formats, progressive display and PNG export |
| CW | Morse code | Text, speed, measured tone and signal quality |
| AM with NDB | LHR on 337 kHz | Automatic matching of frequency and Morse identifier to Lahr in the CW window |
| DCF77 | 77.5 kHz | Second marks, date, Central European time and UTC |
| DGNSS | 293.5 or 284 kHz | RTCM 2 corrections at 100 or 200 bit/s for monitoring only |

**Tuning and filters** · The station list now reaches VLF. The RSPduo tunes from 1 kHz to 2 GHz on SMA. The filter edges can be dragged in the 2D spectrum and waterfall. Favourites store both software filter width and hardware bandwidth.

### FT4 and FT8 on the world map

The last 1,000 messages share a filter with the map. The globe opens the map with the selected call sign’s contact lines. Clicking the same call sign again clears the filter.

**[FT4 / FT8](https://opensdr.io/?lang=en#ft4-ft8)** starts both decoders on the same dial frequency. The first message opens a shared window with FT4 in purple and FT8 in yellow. The bar shows the best sync match over the last eight seconds. Select a call sign to filter the list or enter `FT8 CQ` to see CQ calls in FT8.

![FT4 and FT8 test messages in the shared decoder window](screenshots/panel-ft8.jpg)

**Try both modes without a receiver** by choosing **Settings → Source → Test signal**. Tune to **5.357 MHz**, select **FT4 / FT8** and start reception. The usual 40 m dial frequencies are 7.0475 MHz for FT4 and 7.074 MHz for FT8.

**[Contacts on the world map](https://opensdr.io/?lang=en#ft-kontakte)** follow the shorter great-circle path. Enable **FT4 / FT8** and hover over a call sign. OpenSDR connects it to stations identified in directly addressed messages when both grid locators are known.

![Sample data showing four FT8 contacts for DL1ABC in JN38](screenshots/map-ft8.jpg)

[Nine receiver windows with screenshots](https://opensdr.io/?lang=en#fenster) · [FT4 and FT8 guide in German](OpenSDR/README.md#ft4-und-ft8)

### RTTY and WSPR reception paths

**[RTTY](https://opensdr.io/?lang=en#rtty)** decodes radioteletype in the browser. Search for **DDH47** in the station list and select **DWD 2 Pinneberg** on **147.3 kHz**. The RTTY panel opens on the first readable character. Select **Test signal** on the same frequency to try the decoder without a receiver.

![RTTY test signal, measured tones and decoded text](screenshots/rtty.jpg)

**[WSPR](https://opensdr.io/?lang=en#wspr)** plots up to 120 paths reported in the past 15 minutes. Orange lines connect transmitters to receivers, with bright dots at the receiving end. Hover over a path for callsigns, grid locators, UTC, frequency, signal-to-noise ratio and distance.

![WSPR report from Australia to New Zealand](screenshots/wspr.jpg)

### World map, DX cluster and amateur radio beacons

Open **Settings → World map…** or click a coloured dot in the band picker. **MUF(3000)** estimates the highest usable frequency for a single 3,000 km hop. **foF2** shows the critical frequency of the F2 layer for a vertically incident wave. With a Maidenhead locator, the map draws the short path **SP** as a solid line and the long path **LP** as a dashed line. The lower right shows the bearing and distance to the pointer for each path.

The dots compare each band’s limits with MUF(3000) at the locator. **Day/night** marks the boundary between daylight and darkness. Zooming in reveals finer squares on the optional locator grid. The locator stays in the browser. [Try the band indicators](https://opensdr.io/?lang=en#muf-weltkarte)

![World map with both radio paths from Berlin to Australia and recent DX spots](screenshots/weltkarte.jpg)

**DX cluster** shows the last 15 minutes of reports in the list, on the dial and optionally on the map. OpenSDR checks for updates every 30 seconds when needed. Turquoise circles group nearby spots. Some positions are known only at country level. Click a spot in the list or on the dial to tune in.

**Amateur radio beacons** contains 3,188 entries from around the world. On five frequencies the dial shows the next call sign on the IBP schedule every ten seconds. Tune in to check local reception. [Sources and licences](OpenSDR/THIRD_PARTY_NOTICES.md)

### Band selection and station list

Select a band or search by station, frequency and language. `BBC English` finds English-language BBC broadcasts in the station list and on the dial. Click a result to tune in and highlight all matches on that frequency. Typing sets the category and band to **All**. The text stays after selecting a result. Right-click a station and choose **Alternatives…** to find other frequencies or **Favorite…** to save that entry. Selecting an alternative clears the search and restores the previous category and band if the frequency fits. Searching temporarily turns off **Spectrum** and **Radius**. Selecting a frequency or ending the search restores their previous settings. **Schedule** shows stations scheduled to be on air at the selected UTC time.

Hover over a row to see the name, frequency, modulation, transmitter power, country of origin, target area, transmitter site and coordinates where available. With a locator set, the next line gives the bearing and distance to the transmitter followed by the direction of its antenna. All broadcast times and languages remain visible even with the schedule filter enabled.

[Compare two station examples](https://opensdr.io/?lang=en#senderliste)

### DVB-T and DVB-T2 in the browser

An **SDRplay RSPduo**, a UHF antenna and a WebUSB browser such as Chrome or Edge enable reception of free-to-air TV. Select **DVB** (keyboard shortcut **V**), start reception and click **Search** to scan channels 21 through 48. In Germany, DVB-T2 HD generally requires HEVC support.

To try the test pattern and audio without a receiver, select **Test signal → DVB → Channel 21 (474 MHz)**. [Setup and requirements](OpenSDR/README.md#dvb-t-und-dvb-t2)

The **ICOM RC-28** tuning knob supports five speed settings.

### Interactive radio dial

Enable **Settings → Radio dial** to show bands, modes and possible stations on the signal waterfall. Click a name or an outline to tune to the frequency and select the mode. Labels follow tuning and zoom. Station names received via RDS or DAB take precedence.

The station list and dial include amateur radio repeater outputs from HearHam and afu.tools. Searches also match known former call signs such as DB0YE for DB0DB on Hochblauen. Set **Locator** and **Radius (km)** to use the **Radius** switch on VHF and UHF. It hides stations outside the radius and keeps entries without coordinates visible. With automatic country selection, the grid square JN37SV includes Germany and France. Without a locator, OpenSDR uses the browser language as the default.

[Try the radio dial](https://opensdr.io/#radioskala) · [Data sources and limitations](OpenSDR/BANDPLAN.md)

### KiwiSDR in the browser

The browser checks availability and receives audio and spectrum data directly from the selected KiwiSDR. The website only needs static hosting.

1. [Open the KiwiSDR list](https://opensdr.io/OpenSDR/index.html#kiwisdr) or select **Settings → Source → KiwiSDR…** in the application.
2. Select a country and, optionally, a location. **Available** shows receivers with a free slot that allow external applications. The colour of the response time indicates how quickly each receiver answers the status request.
3. Click **+** to name and save a receiver. Reception starts immediately. To reconnect, click the saved name in **Settings**.

![KiwiSDR list showing free slots and colour-coded response times](screenshots/kiwisdr.jpg)

KiwiSDR supports AM, USB, LSB, CW, RTTY, SSTV, WFAX, DCF77, DGNSS, FT4, FT8 and NFM, along with local audio filters. A free audio channel does not guarantee spectrum data. If the waterfall stops updating, OpenSDR requests it again.

**Connection problems?** The yellow or red button in the list opens the troubleshooting guide. HTTPS receivers with secure WebSockets need no exception for insecure content. Another option is to download **OpenSDR-Kiwi.html** from the list and open it locally in Chrome. HTTP traffic remains unencrypted.

[KiwiSDR guide and privacy](docs/kiwisdr.md) · [Ready-to-run ZIP](https://github.com/UlrichThiess/OpenSDR/archive/refs/tags/v2.9.2.zip) · [Release notes](OpenSDR/CHANGELOG.md)

### Directory layout

| Path from the repository root | Contents |
| --- | --- |
| `index.html` | Project website with browser compatibility check and launch button |
| `OpenSDR/index.html` | Ready-to-run application |
| `OpenSDR/assets/`, `OpenSDR/vendor/` | Application files and libraries |
| `OpenSDR/src/`, `OpenSDR/scripts/`, `OpenSDR/test/` | Source code, build scripts and tests |
| `Start.command` | Start the website and application locally on macOS |
| `Update.command` | Stop the local server, pull updates from Git and restart |
| `.git/` | Git metadata. Keep this directory at the repository root. |

The launch button uses **`./OpenSDR/index.html`**, so the site also works in a subdirectory. The application is ready to use without npm or a build step.

### macOS

The following commands install OpenSDR in a new directory.

```sh
git clone https://github.com/UlrichThiess/OpenSDR.git "$HOME/OpenSDR"
cd "$HOME/OpenSDR"
zsh Start.command
```

The startup script requires Python 3.9 or later and Google Chrome. The website opens at `http://127.0.0.1:4173/`. The application is at `http://127.0.0.1:4173/OpenSDR/index.html`. Keep the terminal open while the server is running. For KiwiSDR, either open the downloaded OpenSDR-Kiwi.html file or open the extracted OpenSDR/index.html directly in the browser.

Run the following command to update, then reload the page.

```sh
git -C "$HOME/OpenSDR" pull --ff-only
```

To stop the server, update and restart in one step, run the supplied script.

```sh
zsh "$HOME/OpenSDR/Update.command"
```

The script stops the OpenSDR server on port 4173 and runs `Start.command` only if the Git update succeeds. Reload the application with **⌘⇧R** after it starts.

**Files moved manually or a custom website in an older checkout?** Follow the [one-time migration guide](MIGRATION.md) first to preserve local changes.

[Licence](LICENSE) · [Third-party software and sources](OpenSDR/THIRD_PARTY_NOTICES.md)

### Contributing

Contributions to code, tests, data and translations are welcome. Send ideas and requests to [info@opensdr.io](mailto:info@opensdr.io).
