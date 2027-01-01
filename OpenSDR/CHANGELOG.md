# Änderungen

## 2.9.2.2 – Audiospektrum · 1. Januar 2027

Das Audiospektrum verwendet das Raster, die Linienstärken und die Füllung des Signalspektrums. Bei **Regenbogen** bestimmt der Kontrast am Audiowasserfall die Farben der 2D-Kurve und der 3D-Konturen. Kurze Spitzen sind sofort farbig sichtbar, während die Kurvenhöhe geglättet bleibt. Die logarithmische Audiofrequenzachse bleibt erhalten.

## 2.9.2.1 – Besser sichtbare Spektrumkurven · 1. Januar 2027

Im 2D-Signalspektrum hebt **Regenbogen** den Rauschboden durch hellere Blautöne und eine kräftigere Füllung hervor. Die 3D-Regenbogenfarben und der Wasserfall bleiben unverändert. In den 3D-Spektren zeigen **Weiß, Rot, Grün und Blau** die Pegel durch Helligkeitsverläufe und setzen die einzelnen Kurven mit helleren Konturen voneinander ab.

## 2.9.2 – DRM30, DMR, STANAG 4285 und gemeinsame Spektrumfarben · 1. Januar 2027

### Drei neue Decoder

- **DRM30** empfängt digitalen Rundfunk auf Lang-, Mittel- und Kurzwelle mit RTL-SDR, RSPduo oder KiwiSDR. Das DRM-Fenster zeigt die Programme, die Audioqualität, Radiotext und übertragene Bilder.
- **DMR** zeigt beide Zeitschlitze mit Color Code, Teilnehmer-ID und Gesprächsgruppe an. Mit RTL-SDR oder RSPduo lässt sich ein Zeitschlitz fest auswählen. **Auto** folgt einem unverschlüsselten Sprachruf.
- **STANAG 4285** erkennt Datenrate und Verschachtelung bei zwölf Varianten mit Fehlerkorrektur. Das Fenster gibt Klartext in ITA2 oder ASCII und andere Daten als Hexadezimalwerte aus. Die Senderliste enthält 83 dokumentierte Frequenzen.

Unter **Einstellungen → Quelle → Testsignal** lassen sich alle drei Decoder ohne Antenne ausprobieren. Für einen Fernschreibtest **FUE · Brest** auf **4,295 MHz** wählen. Nach etwa zehn Sekunden erscheint „OPENSDR 4285“.

### Spektrum und Wasserfall

Bei **Regenbogen** bestimmt der Kontrastregler des Wasserfalls auch die Farben der 2D-Linie und der 3D-Konturen. Kurze Spitzen erscheinen farbig, während die Kurvenhöhe geglättet bleibt. Beim Zoomen bleibt die letzte Kurve sichtbar, bis neue Messwerte vorliegen. Bei USB-Empfängern gleicht OpenSDR den Einfluss der FFT-Auflösung auf den angezeigten Rauschpegel aus.

### Senderwahl und Signalanalyse

Ein Klick auf einen Sender in der Weltkarte schließt sie und stellt Frequenz und Betriebsart ein. In der Senderliste lässt sich nach **Betriebsart** sortieren. Während der Suche kann **Spektrum** die Treffer auf den sichtbaren Frequenzbereich begrenzen.

Die Signalanalyse erkennt STANAG 4285 und weist anhand von Impulsfolgen und Frequenzrampen auf mögliche Überhorizontradare hin.

## 2.9.1.14 – Wasserfallkontrast im Signalspektrum · 1. Januar 2027

Bei **Regenbogen** verwenden die 2D-Linie und die 3D-Konturen die Momentanpegel und die Farbskala des Wasserfalls. Kurze Spitzen erreichen bei derselben Einstellung Rot. Bei geringem Kontrast bleiben schwache Signale dunkelblau. Die Glättung der Kurvenhöhe bleibt erhalten.

## 2.9.1.13 – Regenbogen im 3D-Signalspektrum · 1. Januar 2027

Die Konturen im 3D-Signalspektrum verwenden dieselben Regenbogenfarben wie die 2D-Kurve. Leicht abgedunkelte Flächen trennen die einzelnen Kurven voneinander. Schwache Signale heben sich hellblau und türkis vom Rauschen ab.

## 2.9.1.12 – Schwache Signale im Regenbogenspektrum · 1. Januar 2027

Im 2D-Signalspektrum hebt **Regenbogen** schwache Sender durch hellblaue und türkise Spitzen vom blauen Rauschen ab. Die Farbstufen folgen dem Rauschboden. Linie und Füllung sind etwas kräftiger. Messwerte und Wasserfall bleiben unverändert.

## 2.9.1.11 – Ruhiger Zoom im Signalspektrum · 1. Januar 2027

Bei lokalen Empfängern gleicht OpenSDR den Einfluss der FFT-Auflösung auf den angezeigten Rauschpegel aus. Der Kanalpegel bleibt unverändert. Beim Zoomen in 2D und 3D bleibt die bisherige Kurve sichtbar, bis die neue FFT bereit ist. Glättung und Spitzenwerte folgen den Frequenzen im neuen Ausschnitt.

## 2.9.1.10 – Pegelskala beim Zoomen · 1. Januar 2027

Signalspektrum und Wasserfall bestimmen die automatische Skala beim Zoomen aus den gültigen Messwerten im sichtbaren Frequenzbereich. Dadurch verzerren stark gedämpfte Filterflanken außerhalb des Ausschnitts die Farben beim Wechsel zur feineren FFT nicht mehr. Die Messung des Kanalpegels bleibt unverändert.

## 2.9.1.9 – Senderwahl in Liste und Weltkarte · 1. Januar 2027

Beim Anklicken eines Senders bleibt die Zeile in der Liste an ihrer Position. Beim Abstimmen außerhalb der Liste rückt der passende Eintrag wieder in die Mitte.

Ein Klick auf einen Senderpunkt oder Namen in der Weltkarte schließt die Karte und übernimmt Frequenz und Betriebsart aus der Senderliste. **Umschalt+Klick** zeigt den nächsten Sender am selben Standort.

## 2.9.1.8 – Spektrum bei der Sendersuche · 31. Dezember 2026

Zu Beginn einer Suche schaltet die Senderliste **Spektrum** aus. Der Schalter lässt sich während der Suche wieder einschalten. Die Einstellung bleibt beim Weitertippen und beim Senderwechsel in der Trefferliste erhalten. Beim Beenden der Suche gilt wieder die vorherige Einstellung.

## 2.9.1.7 – Überhorizontradar · 31. Dezember 2026

Die Signalanalyse erkennt typische Impulsfolgen und Frequenzrampen von Überhorizontradaren (OTHR). Sie zeigt die gemessene Wiederholrate an. Im Erklärungsfenster und im ZIP stehen weitere Messwerte und bei passenden 40-Hz-Impulsen ein Hinweis auf den möglichen Radartyp 29B6 Kontayner.

## 2.9.1.6 – Audiofenster · 31. Dezember 2026

Beim Wechsel zu ADS-B, AIS, DAB, DVB, DMR oder DRM klappt das Audiofenster zu. Audiospektrum und Audiowasserfall werden geleert. Die Tonwiedergabe und das gespeicherte Fensterlayout bleiben erhalten.

## 2.9.1.5 – Digital Radio Mondiale · 31. Dezember 2026

**DRM30** empfängt digitalen Rundfunk über USB-Empfänger und KiwiSDR. Das DRM-Fenster zeigt die Programme, die Audioqualität in der Kopfzeile, Radiotext und übertragene Bilder. AAC, HE-AAC und xHE-AAC werden lokal dekodiert.

Senderliste und Radioskala schalten bei DRM-Sendungen automatisch auf DRM. Für die manuelle Wahl steht **Umschalt+R** bereit. Unter **Testsignal** lässt sich der Decoder ohne Antenne ausprobieren.

## 2.9.1.4 – DMR · 31. Dezember 2026

**DMR** empfängt digitalen Sprechfunk mit RTL-SDR und RSPduo. Das neue Fenster zeigt für beide Zeitschlitze den Color Code, die Absender-ID und die Gesprächsgruppe oder Ziel-ID. Die Wiedergabe folgt automatisch einem offenen Ruf oder bleibt auf dem gewählten Zeitschlitz. Verschlüsselte Rufe bleiben stumm.

Senderliste und Radioskala schalten bei 4.434 als DMR gekennzeichneten Relais auf den Decoder. Das Testsignal enthält zwei gleichzeitige Gruppenrufe.

## 2.9.1.3 – Betriebsart in der Senderliste und ITA2 für STANAG 4285 · 30. Dezember 2026

Die Senderliste zeigt in der sortierbaren Spalte **Betriebsart** immer den Empfangsmodus, den ein Klick auf den Sender einschaltet. Die Programmsprache bleibt über die Suche und den Sendeplan im Erklärungsfenster zugänglich.

**STANAG 4285** erkennt Fernschreibtext in ITA2 mit 5N1 und 5E1 sowie ASCII mit 8N1. Senderliste und Radioskala enthalten 83 Frequenzen mit dokumentierten Klartextaussendungen. Die Senderwahl stellt das passende Seitenband ein.

## 2.9.1.2 – STANAG 4285 · 30. Dezember 2026

Die Betriebsart **STANAG** öffnet ein eigenes Empfangsfenster mit Qualitätsbalken. OpenSDR erkennt die Datenrate und die Länge der Verschachtelung bei zwölf Varianten mit Fehlerkorrektur. Drei Varianten ohne Fehlerkorrektur sind manuell wählbar. Die Ausgabe wechselt automatisch zwischen ASCII und HEX. Das integrierte Testsignal liefert den Text „OPENSDR 4285“.

## 2.9.1.1 – STANAG 4285 in der Signalanalyse · 30. Dezember 2026

Die Signalanalyse erkennt STANAG 4285 an der Synchronfolge und den drei Referenzblöcken. Die Abschlussmeldung zeigt Betriebsart und Symbolrate. Das Erklärungsfenster und die ZIP-Datei enthalten die Anzahl der erkannten Rahmen.

## 2.9.1 – Sender auf der Weltkarte, KiwiSDR-Spektrum und RC-28 · 30. Dezember 2026

### Senderliste auf der Weltkarte

Das Globussymbol neben der Trefferzahl öffnet die Weltkarte mit allen passenden Sendern. Suche, Bereich, Band, Spektrum, Umkreis und Zeitplan gelten auch auf der Karte. Bekannte Standorte erscheinen türkis. Ist nur das Land bekannt, steht ein grauer Punkt in der Landesmitte. **Esc** schließt die Senderkarte. **W** öffnet die allgemeine Weltkarte mit den bisherigen Einstellungen.

### Das gesamte KiwiSDR-Spektrum

Ein Doppelklick auf die Frequenzachse zeigt den gesamten Bereich des Empfängers in Spektrum, Wasserfall und Radioskala, bei vielen KiwiSDR von 0 bis 30 MHz. Das Mausrad vergrößert den Ausschnitt bis auf 1 kHz Breite. Die Empfangsfrequenz bleibt dabei erhalten.

Beim Verbinden mit einem gespeicherten KiwiSDR wartet OpenSDR höchstens fünf Sekunden auf das erste Audiopaket. Favoriten und Sender außerhalb des Empfangsbereichs sind ausgegraut. Favoriten bleiben bearbeitbar.

### Abstimmen mit dem ICOM RC-28

Raster und Nachkommastellen der Frequenzachse folgen der gewählten Schrittweite. Beim Wechsel nach links rundet OpenSDR auf die neu gewählte Stelle. Bei 10 Hz Schrittweite werden aus 5.209.123 Hz genau 5.209.120 Hz und aus 5.209.125 Hz genau 5.209.130 Hz.

### Projektwebseite

Der optionale [Nutzungszähler](INSTALLATION.md#optionaler-nutzungszähler-auf-iis-mit-php) erfasst geöffnete Hauptfenster und App-Starts. Besuche der Webseite und separate Bedienfenster zählen nicht mit.

## 2.9.0.5 – Schrittweite und Frequenzachse

Das Raster zwischen Signal-Spektrum und Wasserfall folgt der markierten Frequenzstelle. Beim Drehen des ICOM RC-28 zeigt die Achse sofort die eingestellte Frequenz. Beim Wechsel auf eine gröbere Schrittweite rundet OpenSDR die Empfangsfrequenz auf die neu gewählte Stelle.

## 2.9.0.4 – KiwiSDR-Empfangsbereich

Beim Abstimmen im Spektrum und Wasserfall stoppt die Frequenz ohne Warnmeldung an der Empfangsgrenze. Favoriten und Sender außerhalb des Bereichs sind ausgegraut und lassen sich erst mit einem passenden Empfänger wieder auswählen. Favoriten bleiben bearbeitbar.

## 2.9.0.3 – Gesamtes KiwiSDR-Spektrum

Spektrum, Wasserfall und Radioskala zeigen bei **1×** den gesamten Frequenzbereich des KiwiSDR. Ein Doppelklick auf die Frequenzachse öffnet die Übersicht. Bisher gespeicherte Ausschnitte behalten ihre Breite und Lage.

## 2.9.0.2 – Verbindungsaufbau zu gespeicherten KiwiSDR

OpenSDR wartet ab der Auswahl höchstens fünf Sekunden auf das erste Audiopaket. Die Statusabfrage darf davon bis zu zwei Sekunden beanspruchen. Bei verzögertem Wasserfall startet die Audioverbindung parallel. Nach **Nicht erreichbar** ist sofort ein neuer Versuch möglich.

## 2.9.0.1 – Senderliste auf der Weltkarte

Das Globussymbol neben der Trefferzahl zeigt die gefilterte Senderliste mit Tag/Nacht und automatisch passendem Kartenausschnitt. Der Schalter **Sender** steht auch auf der allgemeinen Weltkarte zur Verfügung. Beim Schließen der Senderansicht bleiben deren Einstellungen getrennt.

## 2.9.0 – NAVTEX, APRS und HFDL · 30. Dezember 2026

### Drei neue Decoder

- **NAVTEX** empfängt Seewetter und nautische Warnungen über SITOR-B. Senderliste und Radioskala enthalten 269 Einträge aus 62 Ländern und Gebieten mit Sendezeiten in UTC.
- **APRS** zeigt Amateurfunknachrichten, Status und Positionen. Die 17 Frequenzeinträge wählen je nach Kanal FM mit 1200 Baud oder SSB mit 300 Baud. Stationen und Objekte mit bekannten Koordinaten erscheinen auf der Weltkarte.
- **HFDL** empfängt Flugzeugmeldungen auf Kurzwelle. Für 16 Bodenstationen sind 105 Frequenzen hinterlegt. SPDU-Meldungen markieren aktive Kanäle in Senderliste und Radioskala. **ADS-B / HFDL** zeigt Flugwege, Flugdaten und die sortierbare Meldungszahl. Der Verlauf je Flugzeug enthält Senderichtung, UTC-Zeit und verfügbare ACARS- und ADS-C-Inhalte.

Alle drei Decoder haben eine Qualitätsanzeige und ein Testsignal für den Betrieb ohne Antenne.

### Weltkarte und Senderliste

Die Weltkarte passt ihren Ausschnitt beim Öffnen an die Positionen von Flugzeugen, Schiffen oder APRS-Stationen an. **Gewässer**, **Städte** und **Regionen** sind einzeln schaltbar. Beim Hineinzoomen erscheinen weitere Städte und feinere Verwaltungsgrenzen. **MUF** lässt sich abschalten. Beim Aufruf über das Globussymbol von ADS-B, HFDL oder AIS gilt die Änderung nur bis zum Schließen der Karte.

Die Senderliste behält beim Empfängerwechsel Bandwahl, Suchbegriffe, Filter, Sortierung und Listenposition.

## 2.8.0.6 – HFDL-Flugdaten · 29. Dezember 2026

- Flugzeugliste, Weltkarte und Meldungsprotokoll zeigen die übermittelten Flugdaten. Auch die Höhe aus ACARS-Reiseflugberichten wird ausgewertet.
- Fehlen Geschwindigkeit oder Kurs, nutzt OpenSDR zwei passende Positionsmeldungen und deren Bordzeiten. Berechnete Werte sind mit **≈** gekennzeichnet.
- Das HFDL-Testsignal sendet ADS-C-Berichte mit Höhe, Geschwindigkeit und Kurs.

## 2.8.0.5 – Aktive HFDL-Kanäle und Flugwege · 29. Dezember 2026

- Ein grüner Punkt in der Senderliste und auf der Radioskala kennzeichnet per SPDU gemeldete Frequenzen je Bodenstation. Das Erklärungsfenster nennt Quelle und UTC-Empfangszeit.
- Die Weltkarte zeigt ein kleines Flugzeug ab der ersten Position. Bei einem HFDL-Kanalwechsel bleiben Flugwege mit bekannter Kennung erhalten.

## 2.8.0.4 – HFDL · 29. Dezember 2026

- Kurzwellen-Flugfunk mit HFDL und ACARS direkt im Browser. Taste **H** oder **Flugfunk → HFDL** wählt einen USB-Kanal.
- 16 Bodenstationen mit 131 Kanalzuordnungen auf 105 Frequenzen in Senderliste und Radioskala.
- Gemeinsames Fenster **ADS-B / HFDL** mit Signalqualität, sortierbarer Flugzeugliste und HFDL-Meldungen. Die Weltkarte zeigt empfangene Positionen und Flugwege.
- Das Testsignal erzeugt einen synthetischen Flug mit der Kennung TST001.

## 2.8.0.3 – APRS · 29. Dezember 2026

- APRS mit automatischer Wahl von FM oder SSB, eigenem Empfangsfenster, Qualitätsanzeige und Testsignal. Tastenkürzel **P**.
- 17 Aktivitätsfrequenzen in Senderliste und Radioskala. Passende Satellitenkanäle wählen APRS automatisch.
- Die Weltkarte zeigt empfangene Stationen, Objekte und Positionsverläufe. Ein Klick auf eine Positionsmeldung öffnet den Kartenausschnitt.

## 2.8.0.2 – Senderliste beim Empfängerwechsel · 29. Dezember 2026

Beim Wechsel zwischen KiwiSDR, USB-Geräten und Testsignal bleiben Bandwahl, Suche, Filter, Sortierung und Scrollposition erhalten. Das gilt auch, wenn der neue Empfänger eine andere Betriebsart oder Frequenz benötigt.

## 2.8.0.1 – NAVTEX · 29. Dezember 2026

Der [NAVTEX-Decoder](README.md#navtex) zeigt Seewetterberichte und Warnmeldungen in einem eigenen Fenster mit Empfangsqualität und Meldungskennung. Senderliste und Radioskala enthalten 269 internationale und nationale Dienste mit ihren Sendezeiten in UTC.

## 2.8.0 – Schiffe mit AIS und Wetterkarten mit WFAX · 29. Dezember 2026

**AIS** empfängt mit einem RTL-SDR oder RSPduo beide Schifffahrtskanäle gleichzeitig. Ein Klick in die sortierbare [Schiffsliste](../screenshots/panel-ais.jpg) öffnet die [Weltkarte](../screenshots/map-ais.jpg) am Schiff. Die Spur verbindet die empfangenen Positionen. Beim Hineinzoomen erscheinen Wasserstraßen und Häfen.

**WFAX** empfängt [Wetterkarten](../screenshots/panel-wfax.jpg) auf Kurzwelle über einen KiwiSDR oder einen geeigneten USB-Empfänger. Die Senderliste und das WFAX-Fenster zeigen die laut Sendeplan laufende Karte oder den nächsten Start in UTC. Der Decoder erkennt Bildanfang und Bildende, korrigiert Schräglauf und speichert auf Wunsch automatisch als PNG. Mit **▶** ist der Einstieg in eine laufende Übertragung möglich.

Die **Signalanalyse** misst bei Zweiton-FSK die Baudrate und den Frequenzabstand. Beide neuen Decoder lassen sich unter **Einstellungen → Quelle → Testsignal** ohne Antenne ausprobieren.

## 2.7.0.16 – Audiofenster öffnen · 29. Dezember 2026

Ein Klick auf den Titel **Audio** öffnet das eingeklappte Fenster auch während des WFAX-Empfangs. Beim Öffnen über den Titel, den Pfeil oder die Leertaste scrollt die Spalte bei Bedarf zum Audiofenster. Eine laufende Wetterfax-Aufzeichnung bleibt dabei aktiv.

## 2.7.0.15 – WFAX-Schräglauf während des Empfangs · 29. Dezember 2026

OpenSDR prüft die Ausrichtung einer Wetterkarte alle 32 Zeilen. Bei 120 Zeilen pro Minute entspricht das 16 Sekunden. Ein eindeutiger Rahmen ermöglicht schon bei der ersten Prüfung eine Korrektur. Vor dem Speichern am Bildende wird die gesamte Karte erneut geprüft.

## 2.7.0.14 – WFAX-Schräglaufkorrektur · 29. Dezember 2026

OpenSDR erkennt auch breite, stellenweise unterbrochene Kartenrahmen. Zwei parallele Außenkanten haben Vorrang vor Linien im Gradnetz. Beim manuellen Einstieg legt OpenSDR den Bildschnitt zwischen die erkannten Außenkanten. Die abschließende Prüfung richtet die Karte vor dem PNG-Export aus.

## 2.7.0.13 – SSTV in der Senderliste · 29. Dezember 2026

Die Senderliste zeigt **SSTV**. Im Erklärungsfenster steht neben der Frequenz je nach Empfangsart **SSTV · USB**, **SSTV · LSB** oder **SSTV · FM**.

## 2.7.0.12 – WFAX in der Senderliste · 29. Dezember 2026

Die Senderliste kennzeichnet Wetterfax mit **WFAX**. Das Erklärungsfenster nennt zusätzlich **USB**. Das WFAX-Fenster verwendet **▶** zum manuellen Starten und **■** zum Stoppen.

## 2.7.0.11 – Automatischer WFAX-Bildrand · 29. Dezember 2026

Nach einem manuellen **Start** richtet OpenSDR die Wetterkarte am erkannten linken Rahmen aus. Bereits empfangene Zeilen und die PNG-Datei übernehmen die Ausrichtung. Ein per Klick gesetzter Bildrand hat Vorrang.

## 2.7.0.10 – Manueller WFAX-Einstieg · 29. Dezember 2026

**Start** zeichnet eine bereits laufende Wetterkarte ab dem Klick auf. Nur dann erscheint **Stop**. Bei manuellem und automatischem Start endet die Aufzeichnung mit dem Endsignal oder bei jedem Frequenzwechsel.

## 2.7.0.9 – WFAX-Bildanfang · 29. Dezember 2026

**WFAX** wartet auf das APT-Startsignal und die anschließende Zeilensynchronisation. Das verhindert Fehlstarts durch überlagerte Träger in Sendepausen. Beim Einschalten mitten im Bild beginnt die Aufzeichnung mit der nächsten Karte.

## 2.7.0.8 – Automatischer WFAX-Empfang · 29. Dezember 2026

**WFAX** erkennt auch laufende Bilder ohne Startknopf. Der Decoder prüft Start- und Endsignal und korrigiert Schräglauf anhand gerader Kartenränder. Anzeige und PNG verwenden dieselbe Korrektur. Der Standardfilter liegt mittig im Senderrahmen der Radioskala. **UGS** (Pevek) und **UGC** (Sankt Petersburg) ergänzen die Rufzeichen in der Senderliste.

## 2.7.0.7 – WFAX-Rufzeichen und Radioskala · 29. Dezember 2026

**WFAX** zeigt das Rufzeichen des gewählten Senders rechts in der Kopfzeile und übernimmt es beim Speichern in den PNG-Dateinamen. Die Radioskala markiert den 3 kHz breiten Funkkanal um die Bildmitte. Der Audiofilter bleibt unverändert.

## 2.7.0.6 – Wetterkarten im WFAX-Fenster · 29. Dezember 2026

**WFAX** zeigt über dem Bild die laut Sendeplan laufende Wetterkarte und in Sendepausen den nächsten Beginn in UTC. Beim manuellen und automatischen Speichern enthält der PNG-Dateiname die Kartenbezeichnung vom Bildstart.

## 2.7.0.5 – WFAX-Sendepläne und Kartenempfang · 28. Dezember 2026

**Senderliste und Radioskala** zeigen im Erklärungsfenster die geplante Karte und den nächsten Bildstart in UTC. Die Radioskala markiert den vollständigen Wetterfax-Audiodurchlass. Der Decoder toleriert kurze Aussetzer bei der Synchronisation und reduziert Bildrauschen. Das WFAX-Fenster meldet die Startvorbereitung und das erkannte Bildende. **Automatisch speichern** steht mittig unter der Karte.

## 2.7.0.4 – Signalanalyse · 28. Dezember 2026

Die **Signalanalyse** misst bei Zweiton-FSK automatisch Baudrate und Shift. Die Werte erscheinen nach der Aufnahme in der Meldung und zusammen mit beiden Frequenzen im Erklärungsfenster der Schaltfläche. Die ZIP-Datei enthält die Messwerte unabhängig vom gewählten RTTY-Profil.

## 2.7.0.3 – WFAX · 28. Dezember 2026

**WFAX** empfängt Wetterkarten in einem eigenen Fenster mit Qualitätsanzeige, PNG-Export und Autospeichern. Die Radioskala markiert den Bereich zwischen Schwarz- und Weißton. Ein Klick in der Skala oder Senderliste stellt die USB-Empfangsfrequenz ein und aktiviert den Decoder. Die Taste **F** schaltet auf WFAX.

## 2.7.0.2 – Weltkarte und Wetterfaxsuche · 28. Dezember 2026

Der Globus in den Fenstern **AIS** und **ADS-B** öffnet die Weltkarte auch ohne Empfang oder Positionsmeldungen. Die Senderliste und die Radioskala finden Wetterfaxsender auch unter **WFAX** und **Weatherfax**.

## 2.7.0.1 – AIS und Schiffsverkehr auf der Weltkarte · 28. Dezember 2026

**AIS** empfängt beide UKW-Kanäle gleichzeitig. Ein eigenes, abtrennbares Fenster zeigt Schiffe, Kurs, Geschwindigkeit, Entfernung und Empfangsqualität. Ein Klick auf eine markierte Schiffskennung öffnet die Weltkarte mit der empfangenen Spur. Beim Hineinzoomen erscheinen Flüsse, Seen und Kanäle, mit aktivem AIS auch Häfen. Die Wasserstraßen im Gebiet Rhein-Maas sind detaillierter erfasst.

## 2.7.0 – ADS-B und Flugspuren auf der Weltkarte · 28. Dezember 2026

OpenSDR 2.7.0 bringt **ADS-B** in den Browser. Die Taste **B** wählt den Decoder. Ein Klick auf eine türkisfarbene Flugkennung öffnet die Weltkarte am zuletzt empfangenen Standort des Flugzeugs.

[Empfangsliste und Weltkarte mit Screenshots](https://opensdr.io/#adsb) · [Anleitung](https://github.com/UlrichThiess/OpenSDR/blob/v2.7.0/OpenSDR/INSTALLATION.md) · [Startfertiges ZIP](https://github.com/UlrichThiess/OpenSDR/archive/refs/tags/v2.7.0.zip)

### Flugzeuge empfangen und auf der Karte verfolgen

- Unter **Flugfunk → ADS-B** stehen **1090 MHz** (1090ES) und **978 MHz** (UAT, USA) zur Wahl. RTL-SDR oder RSPduo verarbeiten jeweils einen Kanal. Zum Ausprobieren ohne Antenne liefert **Einstellungen → Quelle → Testsignal** das Flugzeug **TEST1234**.
- Die sortierbare Empfangsliste zeigt Rufzeichen, Höhe, Geschwindigkeit, Kurs und Alter der Meldung. Die Kopfzeile zeigt die Signalqualität. Das Tabellensymbol öffnet das durchsuchbare Verzeichnis mit **5.420 Betreiberkennungen**. Bei Bedarf ergänzt OpenSDR Kennzeichen und Flugzeugtyp über eine Einzelabfrage der ICAO-Adresse bei ADSBDB.
- Die **Weltkarte** zeigt die empfangenen Positionen der letzten 30 Minuten als Flugspuren. Die ausgewählte Spur ist weiß. Über **Pfad** lassen sich die Funkwege SP und LP unabhängig von den Flugspuren einblenden.

### Fenster und Senderlisten

- Separate Fenster kehren beim Programmstart an ihren Platz zurück. **Empfänger** und Decoder folgen beim nächsten passenden Empfang. Die Weltkarte merkt sich Größe und Maximierung.
- Die optionale [Chrome-Erweiterung OpenSDR Fensterfokus](https://github.com/UlrichThiess/OpenSDR/blob/v2.7.0/OpenSDR/INSTALLATION.md#chrome-erweiterung-für-den-fensterfokus) aktiviert beim Überfahren sowohl das Hauptfenster als auch regulär ausgelagerte OpenSDR-Fenster. Version 1.3.0 bleibt aktuell.
- **Bandwahl und Senderliste** speichern ihre Ansicht für jeden Empfänger getrennt. Neue KiwiSDR starten mit einer Kopie der zuletzt verwendeten KiwiSDR-Listenansicht.

## 2.6.1.13 – Senderlisten je Empfänger und ADS-B-Sortierung · 28. Dezember 2026

- Die ADS-B-Empfangsliste und das Verzeichnis der Fluggesellschaften speichern Sortierspalte und Richtung getrennt.
- Bandwahl und Senderliste behalten je Empfänger Suchfelder, Filter, Zeitplan, Band, Bereich, Sortierung und Listenposition. Das gilt auch für Satelliten, Wetterfax und DRM.
- Ein KiwiSDR ohne eigenes Listenprofil übernimmt die zuletzt verwendete KiwiSDR-Ansicht. Beim späteren Wechsel bleiben die Profile unabhängig.

## 2.6.1.12 – Fenster wiederherstellen und Fluggesellschaften sortieren · 28. Dezember 2026

- Die Liste der Fluggesellschaften enthält eine eigene Länderspalte. Alle vier Spalten lassen sich in beide Richtungen sortieren. Die Suche behält die Sortierung bei.
- Die Weltkarte merkt sich die Maximierung im Tab und die Größe ihres separaten Fensters.
- Bei Programmstart und Empfangsstart kehren separate Fenster an ihren bisherigen Platz zurück. Automatisch ausgeblendete Fenster folgen der Betriebsart. Bei blockierten Pop-ups öffnet **↗** das jeweilige Fenster.

## 2.6.1.11 – Fluggesellschaften in einer Liste · 28. Dezember 2026

- Alle 5.420 Betreiberkennungen lassen sich ohne Seitenwechsel durchscrollen. Die Kopfzeile zeigt die Trefferzahl. OpenSDR erstellt nur die sichtbaren Zeilen und einen kleinen Vorrat für das Scrollen.

## 2.6.1.10 – Pfad bei ADS-B manuell schalten · 28. Dezember 2026

- Beim Einschalten von ADS-B werden SP und LP einmalig ausgeblendet. **Pfad** bleibt bedienbar. Neue Meldungen und die Wahl eines anderen Flugzeugs behalten die manuelle Einstellung bei. Nach dem Ausschalten von ADS-B oder Schließen der Weltkarte gilt wieder die vorherige Einstellung.

## 2.6.1.9 – Pfadschalter in der Weltkarte · 28. Dezember 2026

- **Pfad** schaltet die Linien, Peilungen und Entfernungen für SP und LP gemeinsam ein und aus. Die Locator-Anzeige bleibt unabhängig.
- Bei aktiver ADS-B-Ebene pausiert die Pfadanzeige. Beim Ausschalten der Ebene, beim Empfangsende oder beim Schließen der Weltkarte gilt wieder die vorherige Einstellung.

## 2.6.1.8 – ADS-B-Flugspuren über Empfangslücken hinweg · 28. Dezember 2026

- Die Weltkarte verbindet wieder tatsächlich empfangene Positionen. Kleine Verdickungen auf der Linie markieren die Messpunkte. Das Flugzeugsymbol bleibt bis zur nächsten Positionsmeldung oder dem Ausblenden am letzten bekannten Ort.
- Bleibt ein Flugzeug in der Liste, setzt die nächste plausible Position die Spur auch nach mehr als 30 Sekunden ohne Positionsmeldung fort. Mit dem Listeneintrag verfällt die Spur.

## 2.6.1.7 – ADS-B-Flugspur aus Positionspunkten · 28. Dezember 2026

- Die Weltkarte zeigt die gespeicherten ADS-B-Positionen als einzelne Punkte. Das Flugzeugsymbol bleibt an der letzten empfangenen Position. Auch bei Empfangslücken und an der Datumsgrenze entfallen Verbindungslinien.

## 2.6.1.6 – ADS-B-Kennzeichen und Betreiberland · 28. Dezember 2026

- Liste und Weltkarte zeigen Rufzeichen, Transponderadresse und Kennzeichen gemeinsam in der ersten Zeile. Das Kennzeichen wird bei einem Treffer ergänzt.
- Die zweite Zeile zeigt die Fluggesellschaft mit ihrem Land. Für 5.108 der 5.420 Betreiber liegen eindeutige Länderangaben vor. Das lokale Verzeichnis lässt sich auch nach Ländern durchsuchen.

## 2.6.1.5 – Gemeinsames ADS-B-Band und Flugzeugdaten · 28. Dezember 2026

- Unter **Flugfunk → ADS-B** stehen 978 MHz und 1090 MHz gemeinsam zur Wahl. Die Radioskala zeigt weiterhin zwei getrennte Kanäle. Die bisherige Bandwahl für UAT wird beim Laden übernommen.
- Im Erklärungsfenster stehen Rufzeichen und Adresse oben, die Fluggesellschaft in der zweiten Zeile und die Entfernung hinter dem Kurs. Die abgeleitete Flugnummer entfällt.
- Liste und Weltkarte ergänzen die empfangenen Angaben bei Bedarf asynchron um Kennzeichen, Hersteller, Modell und Typcode von ADSBDB. Beide Ansichten nutzen denselben Zwischenspeicher.
- Bei ADS-B-Empfang leert OpenSDR Audiospektrum und Audiowasserfall und klappt das Audiofenster zu. Nach dem Wechsel oder Empfangsstopp wird der vorherige Fensterzustand wiederhergestellt.

## 2.6.1.4 – ADS-B-Flugspuren und kompakte SSTV-Anzeige · 28. Dezember 2026

- **ADS-B** sortiert per Klick auf Flugkennung, Höhe, Geschwindigkeit, Kurs oder Alter. Der Qualitätsbalken zeigt die gemessene Symboltrennung der letzten fünf Sekunden.
- Liste und Weltkarte zeigen dieselben fünf Informationszeilen. Höhe und Geschwindigkeit erscheinen in beiden Einheitensystemen. Bei eingetragenem Locator steht die Entfernung hinter den Koordinaten.
- Das Tabellensymbol öffnet ein durchsuchbares lokales Verzeichnis mit 5.420 ICAO-Betreiberkennungen. Ein Stern kennzeichnet aus dem Rufzeichen abgeleitete IATA-Flugnummern.
- Die **Weltkarte** zeichnet die zuletzt empfangenen Positionen für bis zu 30 Minuten als Flugspur. Die Auswahl in der Liste hebt die Spur hervor.
- **SSTV** zeigt die technischen Angaben direkt unter dem Zeilenzähler. Autospeichern und PNG stehen vertikal mittig. Ein zusätzlicher Test prüft aufeinanderfolgende Bilder mit drei unterschiedlichen Endsignalen.

## 2.6.1.3 – ADS-B mit Flugzeugliste und Weltkarte · 28. Dezember 2026

- Die neue Betriebsart **ADS-B** (Taste **B**) dekodiert 1090ES auf 1090 MHz oder UAT auf 978 MHz direkt aus dem I/Q-Signal. Senderliste und Radioskala wählen den passenden Kanal.
- Das eigene Fenster zeigt Flugkennung oder Adresse, Höhe, Geschwindigkeit, Kurs und Alter der Meldung. Ein Klick auf eine Zeile mit Position zentriert die Weltkarte auf das Flugzeug. Die Kartenebene **ADS-B** ist schaltbar.
- Die Quelle **Testsignal** erzeugt auf beiden Kanälen das synthetische Flugzeug **TEST1234**.
- Der lokale Server liefert für `/favicon.ico` das OpenSDR-Logo. Ausgekoppelte Fenster verweisen direkt auf das Symbol.

## 2.6.1.2 – ADS-B-Kanäle und SSTV-Rufzeichen · 28. Dezember 2026

- Unter **Flugfunk** stehen in Senderliste und Radioskala die gemeinsamen ADS-B-Kanäle 1090 MHz (1090ES, PPM) und 978 MHz (UAT, USA, CPFSK). Die Betriebsart bleibt beim Abstimmen erhalten. OpenSDR dekodiert die Flugzeugdaten bisher nicht.
- SSTV zeigt vor dem Empfang **Warte...**, danach den Zeilenzähler und das aus CW oder FSK gelesene Rufzeichen. Die Kennungssuche und das Autospeichern laufen wie bisher.

## 2.6.1.1 – SSTV-Bildende bei Teilbildern · 28. Dezember 2026

- Beim Einstieg in eine laufende Aussendung beendet ein erkanntes Bildendesignal die Zeilenzählung vor der maximalen Bildhöhe. Bei einem bloßen Synchronisationsverlust läuft der Zähler weiter.
- **Autospeichern** wartet auch bei diesen Teilbildern auf eine CW- oder FSK-Kennung. Ohne Kennung wird das PNG nach etwa drei Sekunden gespeichert, mit erkanntem Rufzeichen erscheint dieses im Dateinamen.

## 2.6.1 – Fenster auf dem Desktop, SSTV und präzise Abstimmung · 28. Dezember 2026

OpenSDR 2.6.1 bringt die Senderliste, die Weltkarte und die Decoder auf den Desktop. Wer auf einem zweiten Bildschirm die Karte verfolgt, kann im Hauptfenster weiter abstimmen. Außerdem speichert SSTV Bilder mit dem erkannten Rufzeichen, und beim CW-Empfang lässt sich der sichtbare Ausschnitt bis auf 1 kHz verkleinern.

[Neu auf der Projektseite](https://opensdr.io/#desktop) · [Anleitung](https://github.com/UlrichThiess/OpenSDR/blob/v2.6.1/OpenSDR/INSTALLATION.md) · [Startfertiges ZIP](https://github.com/UlrichThiess/OpenSDR/archive/refs/tags/v2.6.1.zip)

### Fenster auf dem Desktop

- Die Kopfzeile über den Rand des Tabs ziehen. Das Fenster öffnet sich am Mauszeiger und folgt ihm beim Weiterziehen, soweit der Browser das erlaubt. Der Haupttab bleibt für Empfang und Dekodierung geöffnet. Schließen über die Systemtitelleiste dockt das Fenster wieder an. Die Weltkarte wird dabei geschlossen.
- Die Senderliste nutzt schon beim Auskoppeln die verfügbare Bildschirmhöhe und behält ihre Breite. Beim nächsten Start lädt OpenSDR die Liste wieder in ihr separates Fenster. Blockiert der Browser das Öffnen, bleibt die Liste im Hauptfenster bedienbar. **↗** öffnet sie separat. Für den automatischen Start Pop-ups für OpenSDR erlauben.
- Andere Fenster passen sich an Inhalt und Bildschirmhöhe an. SSTV und DVB-Video behalten beim Ändern der Breite das Bildformat. Nach **Empfang stoppen** kehren automatisch ausgeblendete separate Fenster beim nächsten passenden Empfang innerhalb derselben Sitzung an ihren Platz zurück.
- **Umschalt** beim Überqueren des Tab-Rands öffnet in unterstützten Browsern ein Vordergrundfenster. Dessen Position, Größe und Fokus steuert der Browser.
- **OpenSDR Fensterfokus 1.3.0** aktiviert in Chrome das reguläre OpenSDR-Fenster unter der Maus. Die optionale Erweiterung wechselt auch bei laufendem Empfang zwischen Hauptfenster und separaten Fenstern. Solange sie auf der Seite nicht antwortet, stehen Download und Installationsanleitung oben in den Einstellungen. Eine aktive Version 1.3.0 kann unverändert bleiben.

### Sender suchen und abstimmen

- Über der Senderliste beginnt die Texteingabe sofort eine Suche, auch im separaten Fenster. Bereich und Band bleiben bei einer normalen Suche auf **Alle**, der Schalter **Spektrum** bleibt aus. Mehrere Treffer lassen sich nacheinander auswählen.
- **Esc** oder **×** beendet die Suche, setzt **Spektrum** und **Umkreis** auf den vorherigen Stand und wählt Bereich und Band passend zum letzten Treffer. Ohne Auswahl gilt die frühere Bandwahl. Abstimmen im Spektrum oder Wasserfall beendet die Suche ebenfalls und folgt der neuen Frequenz.
- **W** öffnet die Weltkarte wieder im Tab oder im separaten Fenster. **Umschalt+W** wählt WFM. Über der Senderliste haben Sucheingaben Vorrang.
- Klicks in Spektrum und Wasserfall berücksichtigen die aktive Frequenzziffer. Ist der Schritt mindestens so groß wie der sichtbare Ausschnitt, zählt die Klickposition. Das verhindert Sprünge auf weit entfernte Frequenzen.

### Spektren und Filter

- Bei lokalen I/Q-Signalen reicht der Zoom unabhängig von der Abtastrate bis zu **1 kHz Anzeigebreite**. Bei 8 MS/s entspricht das 8.000-fachem Zoom. Ab 64× nutzt die automatische FFT-Auflösung 32.768 Punkte. Die Feinansicht verarbeitet nur den benötigten Ausschnitt. Die Bedienung mit dem ICOM RC-28 folgt demselben Zoom.
- Ein Wechsel der Abtastrate erhält den sichtbaren Frequenzbereich, soweit die neue Rate ihn abdeckt. Signal- und Audiospektrum behalten getrennt Ansicht, Fluchtpunkt, Spitzenwerte, Glättung, Farben und Auflösung. Die Wasserfälle behalten Geschwindigkeit und Farbpalette.
- USB und LSB starten standardmäßig mit **3,6 kHz**, AM mit **6 kHz**. Das Rechtsklickmenü bietet für SSB 1,8 / 2,4 / 3 / 3,6 kHz und für AM 3,6 / 6 / 9 / 10 kHz. Beim Betriebsartwechsel passt sich das Filter an. Freie Werte lassen sich in Hz eingeben oder an den Filterrändern ziehen. AM hat keine zusätzliche feste Obergrenze. Maßgeblich sind der nutzbare Empfangsbereich und bei KiwiSDR die Grenzen des Empfängers.

### SSTV

- Der Qualitätsbalken zeigt die Synchronqualität. Die Erkennung wertet bei schwachen Signalen mehrere Zeilen aus, berücksichtigt Tonabweichungen bis ±250 Hz und korrigiert die Schräglage anhand der Synchronimpulse. Feinabstimmung und kurze Aussetzer erhalten das angefangene Bild.
- Bei **Sync ?** zählt der Decoder im bisherigen Zeilentakt weiter. Fehlende Zeilen erscheinen schwarz. Der fest ausgerichtete Zeilenzähler bleibt vor der Statusmeldung stehen. Radioskala und Senderliste berücksichtigen bei SSTV das jeweilige Seitenband.
- **Autospeichern** wartet nach der letzten Zeile kurz auf eine CW- oder FSK-Kennung. Ein erkanntes Rufzeichen erscheint unter dem Bild und im PNG-Dateinamen. Ohne Kennung wird das Bild ebenfalls gespeichert. **PNG ↓** lädt auch ein Teilbild sofort herunter. Die Schalterstellung bleibt gespeichert. Der SSTV-Audiofilter reicht für tiefe CW-Töne bis 500 Hz hinunter.

### KiwiSDR und RSPduo

- KiwiSDR speichert Verstärkung, AGC, Impulsfilter, Rauschminderung, Notchfilter, Rauschsperre und Audiokompression pro Empfängeradresse und Betriebsart. Optionales ADPCM reduziert die Audiodaten. Die Wasserfallrate passt sich automatisch an die Verbindung an. Die Hilfe zur Datenrate zeigt auch Audiopuffer, Abtastrate und Laufzeit.
- Nach dem Laden der RSPduo-Firmware wartet OpenSDR bis zu 30 Sekunden auf die erneute USB-Anmeldung. Nach einer Sekunde erscheint die Ladeanzeige. Bei eindeutiger Zuordnung geht der Start automatisch weiter. Bei fehlender Freigabe steht nach drei Sekunden **USB-Gerät auswählen** zur Verfügung.

### Installation

Das ZIP vollständig entpacken und im Hauptverzeichnis die Projektseite öffnen oder den lokalen Server starten. Beim Aktualisieren eines Webservers auch **OpenSDR/desktop.html**, **OpenSDR/focus.html** und **OpenSDR/assets/OpenSDR-Fensterfokus.zip** übernehmen. Für mehrere automatische Bilddownloads können zusätzliche Browserfreigaben nötig sein.

[Alle Änderungen seit 2.6.0](https://github.com/UlrichThiess/OpenSDR/compare/v2.6.0...v2.6.1)

## 2.6.0.7 – SSTV bei Synchronverlust und Vordergrundfenster

- Bei **Sync ?** zählt SSTV im zuletzt gemessenen Zeilentakt weiter und füllt fehlende Zeilen schwarz. Auch bei einem Ausfall bis zur letzten Zeile wartet **Autospeichern** auf eine CW- oder FSK-Kennung und speichert dann das Teilbild als PNG.
- Bei gedrückter **Umschalttaste** öffnet sich das Vordergrundfenster bereits beim Überqueren des Tab-Rands. Das gilt auch für die Weltkarte.

## 2.6.0.6 – Desktopfenster am Mauszeiger

- Fenster und Weltkarte öffnen sich beim Überqueren des Tab-Rands direkt am Mauszeiger. Bei gedrückter Maustaste lassen sie sich weiterziehen, sofern der Browser die Bewegung unterstützt.
- OpenSDR übernimmt die zuletzt verwendete Größe. Die frühere Bildschirmposition spielt beim erneuten Auskoppeln keine Rolle mehr.

## 2.6.0.5 – Fenster auf dem Desktop

- Fenster und Weltkarte lassen sich an der Kopfzeile aus dem Tab ziehen und auf dem Desktop verteilen. Schließen über die Systemtitelleiste dockt sie wieder ein. Empfang, Decoder und Bedienelemente bleiben mit dem Haupttab verbunden.
- OpenSDR merkt sich die Fensterpositionen und Größen. Mit **Umschalt** beim Loslassen kann ein Fenster in unterstützten Browsern im Vordergrund bleiben.

## 2.6.0.4 – SSTV-Kennungen und Schräglagenkorrektur

- Nach einem SSTV-Bild erkennt OpenSDR Rufzeichen in CW und FSK-ID. Das Rufzeichen erscheint unter dem Bild und im PNG-Dateinamen. **Autospeichern** wartet kurz auf die Kennung. **PNG ↓** speichert sofort.
- Der SSTV-Audiofilter reicht bis 500 Hz hinunter, damit auch tiefe CW-Kennungen ankommen.
- Die VIS-Erkennung vergleicht die Energie der Kennungstöne. Der Decoder gleicht die Schräglage anhand der letzten Synchronimpulse aus und führt die Frequenz bei schwachen Signalen nach.

## 2.6.0.3 – SSTV und Filterbreiten

- Unter dem SSTV-Bild steht **Autospeichern** mittig zwischen den technischen Angaben links und **PNG ↓** rechts.
- Die Filterauswahl enthält je vier Richtwerte für SSB und AM. Andere Breiten lassen sich über **Hz …** eingeben oder im Spektrum und Wasserfall ziehen. Gespeicherte Filterbreiten bleiben erhalten.

## 2.6.0.2 – Sprachfilter und SSTV

- Im Rechtsklickmenü von Signal-Spektrum und Wasserfall stehen weitere Filterbreiten für SSB und AM. Die Standardbreite für USB und LSB beträgt 3,6 kHz. Gespeicherte Filterbreiten und senderspezifische Vorgaben bleiben erhalten.
- SSTV erkennt Tonabweichungen bis ±250 Hz und behält das Bild beim Feinabstimmen. Nach einem Synchronisationsverlust markieren schwarze Zeilen die Lücke.
- **Autospeichern** lädt das Bild bei Erreichen der letzten Zeile als PNG herunter. Der Browser merkt sich die Schalterstellung.
- Bei jeder normalen Sendersuche bleiben Bereich und Band auf **Alle** und **Spektrum** ausgeschaltet. Erst **Esc** oder das **×** im Suchfeld stellt die vorherige Auswahl wieder her.

## 2.6.0.1 – SSTV bei schwachem Empfang

- Nach einem Synchronisationsverlust oder einer Audiolücke bleibt das Teilbild erhalten. Der Decoder setzt es beim gleichen Verfahren unter der letzten empfangenen Zeile fort. Eine neue Bildkennung startet ein neues Bild.
- Der Qualitätsbalken in der SSTV-Kopfzeile zeigt die gemessene Synchronqualität. Bei schwachen Signalen wertet der Decoder mehrere Zeilen gemeinsam aus und holt den gepufferten Bildanfang nach.
- Radioskala und Senderliste markieren bei SSTV das obere oder untere Seitenband passend zur Abstimmfrequenz. FM-Kanäle bleiben zentriert.

## 2.6.0 – SSTV, CW, DCF77 und DGNSS

- **SSTV** erkennt 14 analoge Bildformate, zeigt das Bild zeilenweise und speichert auch Teilbilder als PNG. Senderliste und Radioskala enthalten die üblichen Frequenzen.
- **CW** zeigt Morsezeichen, Tempo, gemessene Tonfrequenz und Qualität. Bei **NDB** in AM gleicht OpenSDR die empfangene Kennung und Frequenz mit der Senderliste ab.
- **DCF77** zeigt Sekundenmarken, Datum, MEZ oder MESZ und UTC. **DGNSS** liest öffentliche RTCM-2-Korrekturen mit 100 oder 200 bit/s und meldet Übertragungsfehler und Lücken.
- Die gemeinsame **FT4/FT8-Liste** enthält bis zu 1.000 Meldungen. Empfangsliste und maximierbare Weltkarte teilen den Rufzeichenfilter. Die Weltkugel öffnet die Karte mit den passenden Kontaktlinien.
- **Bandwahl und Radioskala** enthalten weltweite VLF- und LF-Einträge. Die Bandhilfe nennt Frequenzen und Wellenlängen. Der RSPduo lässt sich über SMA von 1 kHz bis 2 GHz abstimmen.
- **Filterbreite** ab 1 Hz, verschiebbare Ränder im 2D-Spektrum und Wasserfall, getrennte Hardwarebandbreite, automatische Abtastrate und Speicherung der Filtereinstellungen in Favoriten. Die Empfängereinstellungen sind nach Aufgaben gruppiert.
- Die [Projektwebseite](https://opensdr.io/#decoder) zeigt fünf vergrößerbare Aufnahmen mit synthetischen Signalen. Die [Installation](INSTALLATION.md#neue-decoder-in-260) beschreibt die integrierten Testsignale.

## 2.5.0.30 – Freie Filterbreite in allen Betriebsarten

- Die Filterbreite lässt sich bei allen Betriebsarten ab 1 Hz einstellen und speichern. Die Menüvorgaben und die Automatik bleiben erhalten. Die Obergrenze richtet sich nach dem verfügbaren Empfangsbereich.
- Bei sehr kleinen Breiten arbeitet ein schmaler Butterworth-Filter. Bei NFM vermeidet die Pegelregelung eine übermäßige Verstärkung. Der CW-Decoder prüft bei schmalen Filtern den Rhythmus der ersten vier Tastungen.
- Bei KiwiSDR folgen Filteranzeige und Steuerbefehle der gemeldeten Audio-Abtastrate und dem Tonversatz.

## 2.5.0.29 – WFM-Filter ab 10 kHz

- Die Filterbreite lässt sich bei WFM bis auf 10 kHz verkleinern. Favoriten speichern auch diese Breite. Die Voreinstellung bleibt bei 150 kHz.

## 2.5.0.28 – Bündige Auswahlfelder im Signalmenü

- Im Rechtsklick-Menü von Signal-Spektrum und Wasserfall beginnen alle Auswahlfelder und die freie Eingabe der Filterbreite in derselben Spalte. Die Menüs sind etwas breiter und passen sich an schmale Fenster an.

## 2.5.0.27 – Automatische Filterbreite und Signalpegel

- Senderliste und Radioskala übernehmen beim Anklicken die passende Filterbreite. Favoriten behalten ihre gespeicherte Breite.
- „Auto“ zeigt die wirksame Breite in Klammern. Das Kontextmenü bietet in jeder Betriebsart dieselben beschrifteten Richtwerte. Die Auswahl ändert nur die Filterbreite.
- Beim Verstellen der Filterbreite springen Balken und Zeiger nicht mehr auf den Skalenanfang zurück.

## 2.5.0.26 – Empfängerschalter und Filterbreite

- Die Ein-/Aus-Schalter haben einen dünnen Rand. Nach dem Empfangsstopp bleibt das Empfängerfenster bei „Alle Fenster“ leer, sonst wird es ausgeblendet.
- Spektrum und Wasserfall zeigen in allen Betriebsarten dieselbe Liste typischer Filterbreiten. Die freie Eingabe in Hertz und das Ziehen der Filtergrenzen bleiben erhalten.
- Lokale Analogfilter blenden beim Verstellen weich über. Die AM-Pegelregelung startet mit dem gemessenen Signalpegel. KiwiSDR erhält beim Ziehen gebündelte Filteränderungen.

## 2.5.0.25 – Trennlinien im Empfängerfenster

- Waagerechte Linien trennen die Abschnitte der Empfängereinstellungen. Die senkrechten Linien am linken Rand entfallen.
- Alle Auswahllisten beginnen an derselben linken Kante. In schmalen Fenstern stehen sie unter der jeweiligen Beschriftung.

## 2.5.0.24 – Bereich „Alle“ in der Senderliste

- „Alle“ entfernt den vorherigen Bereich und das gewählte Band sofort, auch beim Verlassen des DX-Clusters. Die Frequenz, die Suche und die übrigen Filterschalter bleiben erhalten. Beim Leeren der Suche bleibt „Alle“ aktiv.

## 2.5.0.23 – Empfängereinstellungen, Zoom und stufenlose Filterbreite

- Das Empfängerfenster gruppiert die Einstellungen von RTL-SDR, RSPduo, KiwiSDR und Testsignal nach Themen mit senkrechten Trennlinien. Abtastrate und Bandbreite stehen zusammen in der letzten Gruppe „Signal“.
- Die automatische Abtastrate steigt bei laufendem USB-Empfang nur bei Bedarf. Beim Hineinzoomen bleibt die höhere Rate erhalten. Die automatische Hardwarebandbreite folgt weiter dem sichtbaren Bereich und dem Empfangsfilter.
- Die Filtergrenzen lassen sich stufenlos ziehen. Im Menü stehen die üblichen Breiten der Betriebsart, der aktuelle Wert und die Eingabe in Hertz. Erst beim Loslassen wird die geänderte Breite gespeichert.
- Im 3D-Spektrum entfallen Linien und Einfärbung des Empfangsfilters. Im Wasserfall und im 2D-Spektrum bleiben beide sichtbar und die Linien verschiebbar.

## 2.5.0.22 – Automatische Abtastrate und breitere Empfangsfilter

- Im Empfängerfenster stehen Abtastrate und Bandbreite direkt untereinander. Auto zeigt den eingestellten Wert in Klammern. Eine feste Abtastrate bleibt beim Zoomen bestehen.
- Die automatische Hardwarebandbreite berücksichtigt die sichtbaren Frequenzgrenzen und den eingestellten Kanal. In beiden Signalmenüs stehen Bandbreite und Filterbreite am Ende.
- Im 3D-Spektrum bleibt die Einfärbung ohne Linien. Im Wasserfall und im 2D-Spektrum lassen sich die Filtergrenzen weiterhin ziehen.
- AM unterstützt mehr als 25 kHz. Für breite Signale wird die I/Q-Bandbreite vor der Audioumsetzung verarbeitet. Die Auswahl „Hz …“ erlaubt eigene Werte, die auch in Favoriten gespeichert werden.
- Schnelle Änderungen werden gebündelt. Der RSPduo kann reine Filteränderungen ohne erneutes Öffnen der USB-Verbindung übernehmen. Ein Wechsel der Abtastrate kann den Datenstrom weiterhin kurz unterbrechen.

## 2.5.0.21 – Hardwarebandbreite, Abtastrate und 3D-Filteranzeige

- Im Empfängerfenster steht die Bandbreite für USB-Empfänger auch bei gestopptem Empfang zur Wahl. Auto folgt der Softwarefilterbreite und zeigt die gewählte Hardwarestufe. Favoriten speichern beide Einstellungen.
- Ein Rechtsklick auf Signal-Spektrum oder Wasserfall öffnet die Einstellungen für Software- und Hardwarefilter. Die Filterbreite entfällt im Fenster „Betriebsart“.
- Im 3D-Spektrum folgen Markierung und Ziehgrenzen dem Fluchtpunkt. Der Wasserfall und das 2D-Spektrum behalten senkrechte Grenzen.
- Die USB-Abtastrate folgt dem sichtbaren Frequenzbereich einschließlich seitlicher Verschiebungen. Der Zoom reicht bis 32 kHz Anzeigebreite. DAB, DVB, KiwiSDR und Testsignal behalten ihre eigenen Abtastraten.

## 2.5.0.20 – Einstellbare Empfangsfilter und Favoriten

- Die Filterbreite steht für alle Betriebsarten im Fenster „Betriebsart“ zur Verfügung, auch bei gestopptem Empfang. Bei laufendem Empfang lassen sich die Filtergrenzen in Spektrum und Wasserfall ziehen.
- UKW-Rundfunk (WFM) bietet acht Stufen von 60 bis 220 kHz. Die Voreinstellung bleibt bei 150 kHz. DAB und DVB erhalten ein einstellbares I/Q-Filter vor der Decodierung.
- Favoriten speichern die Empfangsbreite je Sender. Sie lässt sich im Favoritendialog bearbeiten und bleibt in der Sicherung erhalten.

## 2.5.0.19 – Frequenzbänder und Wellenlängen

- Die Bandwahl fasst VLF, LF, MF, VHF und UHF unter „Frequenzbänder“ zusammen. Die Rundfunkbänder sind separat benannt.
- Bandwahl und Radioskala verwenden dieselben Bandnamen. Ein Punkt trennt auf der Skala mehrere Belegungen.
- Die Erklärungsfenster der Bandwahl und Radioskala nennen die Frequenzgrenzen und die zugehörigen Wellenlängen in Metern oder Zentimetern.
- Der eigene Bereich „Amateurfunk-Baken“ entfällt. Die Baken bleiben in Senderliste und Radioskala erhalten.

## 2.5.0.18 – Filteranzeige bei Empfangsstopp

- Beim Empfangsstopp verschwinden die beiden Filterlinien und die Einfärbung aus Spektrum und Wasserfall. Beim Neustart erscheinen sie wieder mit der eingestellten Filterbreite.

## 2.5.0.17 – Empfangsfilter in Spektrum und Wasserfall

- Zwei senkrechte Linien und eine leichte Einfärbung zeigen den Empfangsbereich. Ein Doppelpfeil kennzeichnet verschiebbare Grenzen. Beim Ziehen erscheint die Filterbreite.
- Das Filter rastet in den verfügbaren Stufen ein. Die Abstimmfrequenz bleibt unverändert. Escape stellt während des Ziehens die ursprüngliche Breite wieder her.
- Die CW-Auswahl für KiwiSDR beginnt bei 100 Hz, entsprechend der bereits verwendeten Mindestbreite.

## 2.5.0.16 – Weniger Fehlzeichen bei CW

- Der CW-Decoder prüft Tonreinheit, Pegel und Frequenz über mehrere Tastungen. Einzelne Störimpulse und schmalbandiges Rauschen lösen dadurch seltener eine Textausgabe aus.
- Bei einer neuen Aussendung wartet der Decoder auf mindestens zwei zusammenpassende Tastungen. Die erste wird mit ausgewertet. Die NDB-Auswertung in AM bleibt unverändert.

## 2.5.0.15 – CW bei versetztem Ton und schwankendem Pegel

- Der CW-Decoder sucht auch bei schmalen Empfangsfiltern im vorhandenen Audio mindestens 150 Hz oberhalb und unterhalb der eingestellten Tonhöhe. Der Empfangsfilter und die Abstimmung bleiben unverändert.
- Die Tonauswertung folgt langsamen Frequenzänderungen und berücksichtigt lokale Pegel und Tastpausen. Unsichere Zeichenfolgen im laufenden Text erscheinen als „…“. Die NDB-Auswertung in AM bleibt unverändert.

## 2.5.0.14 – DGNSS auf Langwelle

- Die Senderliste und die Radioskala öffnen für DGNSS den RTCM-2-Decoder mit automatischer Erkennung von MSK mit 100 oder 200 bit/s. Die Taste G aktiviert den Decoder auf der eingestellten Frequenz.
- Das Empfangsfenster zeigt Signalqualität, Referenzstations-ID, Nachrichtentypen, Korrekturwerte, Fehler und Sequenzlücken. Das synthetische Testsignal steht auf 293,5 und 284 kHz zur Verfügung.

## 2.5.0.13 – CW und NDB-Kennungen

- Das neue CW-Fenster unter RTTY zeigt Morsetext, Tempo in Wörtern pro Minute und die gemessene Tonhöhe. Der Qualitätsbalken in der Kopfzeile bewertet Ton und Tastung. Ein Rechtsklick öffnet das Menü zum Kopieren und Leeren.
- In AM erkennt OpenSDR die Morsekennungen von NDB-Funkfeuern. Stimmen Kennung und Empfangsfrequenz mit der Senderliste überein, erscheinen auch Standort und Land. Wiederholte unbekannte Kennungen werden als unbestätigt gekennzeichnet.

## 2.5.0.12 – Längst- und Langwelle

- Bandwahl, Senderliste und Radioskala unterstützen VLF und LF von 3 bis 300 kHz. Die weltweite Zusammenstellung umfasst Zeitzeichen, Seefunk, Funknavigation, Funkrundsteuerung, Rundfunk und SAQ Grimeton.
- Beim Anklicken werden Empfangsart und Filter eingestellt. Für Datendienste ohne Decoder unterscheidet das Erklärungsfenster zwischen Sendemodulation und Hörkontrolle. DCF77 und DWD 2 Pinneberg starten mit dem jeweiligen Decoder.

## 2.5.0.11 – DCF77-Signalqualität

- Die Kopfzeile im DCF77-Fenster zeigt die Qualität der empfangenen Sekundenmarken als grünen Balken mit Prozentwert. Das Erklärungsfenster nennt die Bewertungskriterien, den Empfangsstatus und die letzte gemessene Marke.

## 2.5.0.10 – DCF77 und RSPduo bis 2 GHz

- **DCF77 Mainflingen** auf **77,5 kHz** lässt sich in der Senderliste, auf der Radioskala oder mit **T** auswählen. Das neue Fenster zeigt die Sekundenmarken, das Datum, MEZ oder MESZ und UTC. Ein Testsignal steht bereit.
- Die beiden SMA-Eingänge des RSPduo lassen sich bis **2 GHz** abstimmen. Für High-Z gelten maximal **30 MHz**, für RTL-SDR weiterhin **1766 MHz**.

## 2.5.0.9 – Empfang ab 1 kHz

- Die Frequenz lässt sich bis **1 kHz (0,001 MHz)** einstellen, auch per Zifferntasten, Spektrum und RC-28. Favoriten und die letzte Empfangsfrequenz bleiben unter 100 kHz erhalten. Bei KiwiSDR gilt zusätzlich der vom Empfänger gemeldete Bereich.

## 2.5.0.8 – SSTV in der Senderliste

- Für die 21 festen SSTV-Frequenzen steht **SSTV** in der Spalte **Sender**. Die Spalte **Sprache** zeigt **LSB**, **USB** oder **FM**. Die Radioskala behält die vollständige Beschriftung.

## 2.5.0.7 – SSTV-Bildempfang

- Die neue Betriebsart **SSTV** mit der Taste **S** erkennt 14 analoge Bildformate. Das Fenster unter RTTY zeigt die empfangenen Zeilen und speichert auf Wunsch ein PNG.
- Senderliste und Radioskala enthalten 21 terrestrische SSTV-Frequenzen. SSTV-Satelliteneinträge und entsprechend gekennzeichnete DX-Spots starten ebenfalls den Decoder.
- Die Modulation und der Audiofilter werden automatisch eingestellt. Die Quelle **Testsignal** liefert auf 14,230 MHz ein Robot-36-Farbbild.

## 2.5.0.6 – Kopfzeile über der maximierten Weltkarte

- Die OpenSDR-Kopfzeile bleibt sichtbar. Die maximierte Weltkarte hält 32 Pixel Abstand zur Kopfzeile sowie zum linken, rechten und unteren Fensterrand. Der Abstand bleibt auch bei mehrzeiliger Kopfzeile erhalten.

## 2.5.0.5 – Längerer FT4/FT8-Verlauf

- Die Empfangsliste behält die letzten 1.000 Meldungen von FT4 und FT8 gemeinsam. Bei einem neuen Eintrag entfällt die zeitlich älteste Meldung.
- Filter und Weltkarte nutzen den gesamten Verlauf, auch für die Locator der Gegenstationen.

## 2.5.0.4 – Rufzeichen auf der Weltkarte auswählen

- Ein Klick auf ein FT4- oder FT8-Rufzeichen filtert Empfangsliste und Karte. Ein Klick auf eine andere Station wechselt den Filter. Ein zweiter Klick auf dasselbe Rufzeichen hebt ihn auf.
- **Esc** löscht zuerst den Filter. Bei leerem Filter schließt **Esc** die Karte. Das **X** schließt die Karte und behält die Auswahl.
- Die Schaltfläche links neben dem **X** maximiert die Weltkarte mit acht Pixeln Abstand zum Fensterrand. Ein weiterer Klick stellt die vorherige Größe wieder her.

## 2.5.0.3 – Kontaktlinien beim Öffnen der Weltkarte

- Steht ein vollständiges Rufzeichen im FT4/FT8-Filter, zeigt die Weltkugel sofort die Verbindungen zu den bekannten Gegenstationen. Das funktioniert bei Eingabe und beim Anklicken eines Rufzeichens.
- Beim Überfahren eines anderen Rufzeichens zeigt die Karte vorübergehend dessen Kontakte. Danach erscheinen wieder die Linien des gefilterten Rufzeichens.

## 2.5.0.2 – Gegenstationen beim Filtern nach Rufzeichen

- Die Weltkugel rechts neben **Filter …** öffnet die Weltkarte mit aktivierter **FT4 / FT8**-Anzeige. Der Filter bleibt erhalten.
- Für direkte Kontakte aus den sichtbaren Meldungen ergänzt die Karte fehlende Locator aus den letzten 500 Meldungen. Das gilt auch für später empfangene Locator. Ausgefilterte Meldungen erzeugen keine weiteren Verbindungen.

## 2.5.0.1 – Gemeinsamer Filter für FT4 / FT8 und Weltkarte

- Das Feld **Filter …** und ein Klick auf ein Rufzeichen filtern die Empfangsliste und die FT-Anzeige der Weltkarte gemeinsam. Nur sichtbare Meldungen liefern Standorte und Kontaktlinien. **Esc** oder das **X** hebt den Filter auf.
- Die Liste zeigt die neuesten Meldungen unten und sortiert innerhalb jeder UTC-Sekunde nach aufsteigender Tonfrequenz. Auch verspätet dekodierte Meldungen und die kopierten Zeilen folgen dieser Reihenfolge.

## 2.5.0 – FT4 und FT8 auf der Weltkarte

- **FT4 / FT8** startet beide Decoder auf der eingestellten Frequenz. Die Tasten **4** und **8** wählen dieselbe Betriebsart. Das Testsignal auf **5,357 MHz** enthält beide Verfahren.
- Das gemeinsame Fenster zeigt FT4 in Violett und FT8 in Gelb. Der Qualitätsbalken zeigt die beste Übereinstimmung mit einem Synchronmuster in den letzten acht Sekunden. Ein hoher Wert garantiert keine lesbare Meldung.
- Die Suche kombiniert Begriffe mit UND. Rufzeichen lassen sich anklicken. **Esc** löscht die Suche im Decoderfenster und in der Senderliste.
- **Bandwahl / Senderliste** und **Radioskala** enthalten weitere FT4- und FT8-Frequenzen. Die Decoder werten das gefilterte Audio auch bei stummem Empfang aus.
- **Weltkarte** zeigt auf Wunsch selbst empfangene Rufzeichen mit Locator. Beim Überfahren eines Rufzeichens erscheinen die Großkreislinien zu seinen Gegenstationen. Die Einstellungen stehen rechts über den Angaben für SP und LP.
- Die Webseite erklärt neun Empfangsfenster mit vergrößerbaren Bildschirmfotos und zeigt zwei umschaltbare Kartenbeispiele. Die Anleitungen für RTTY und WSPR bleiben verfügbar.

## 2.4.0.10 – FT4- und FT8-Kontakte auf der Weltkarte

- Beim Überfahren eines Rufzeichens zeigen türkisfarbene Großkreislinien die Gegenstationen aus direkt adressierten Meldungen. Beide Locator müssen im Empfangsverlauf bekannt sein.
- Teilen sich mehrere Stationen einen Locator, entscheidet die Zeile unter der Maus. Die Linien verschwinden beim Verlassen des Rufzeichens.

## 2.4.0.9 – Empfangsfenster und Synchronqualität

- Die Webseite zeigt neun Empfangsfenster mit Kurzbeschreibungen und vergrößerbaren Bildschirmfotos in einer Übersicht. Die ausführliche RTTY-Anleitung bleibt erhalten.
- Beim ersten Start und nach **Layout zurücksetzen** steht **FT4 / FT8** direkt über **RTTY**. Gespeicherte Anordnungen bleiben erhalten.
- Der Balken in der Kopfzeile von **FT4 / FT8** zeigt bereits vor der ersten vollständigen Meldung, wie gut die empfangenen Töne zum Synchronmuster passen. Das Erklärungsfenster nennt Betriebsart und Tonfrequenz des besten Treffers der letzten acht Sekunden.

## 2.4.0.8 – Gemeinsame Taste für FT4 und FT8

- **FT4 / FT8** startet beide Decoder auf der eingestellten Frequenz. Sowohl **4** als auch **8** wählen die gemeinsame Taste. Senderliste, Radioskala und Favoriten behalten ihre Frequenzen.
- Die Umrechnung der Abtastrate vermeidet bei KiwiSDR-Aufnahmen zusätzliche Kopien derselben FT-Meldung auf unterschiedlichen Tonfrequenzen.

## 2.4.0.7 – FT4 und FT8 auf 60 m, Suche und Weltkarte

- Auf 5,357 MHz arbeiten beide Decoder parallel, auch mit der Quelle **Testsignal**. Jede Meldung trägt die erkannte Betriebsart. FT4 erscheint violett, FT8 gelb. Beide Angaben lassen sich suchen und kopieren.
- **Esc** setzt die Suche in **FT4 / FT8** und **Bandwahl / Senderliste** wie das X im jeweiligen Suchfeld zurück.
- Die SP- und LP-Anzeige schließt mit dem unteren Kartenrand ab. Der Farbbalken entfällt.

## 2.4.0.6 – Weltkarte

- Der Schalter **FT4 / FT8** zeigt die Rufzeichen beider Betriebsarten gemeinsam an.
- Peilung und Entfernung für SP und LP stehen rechts unten unter den Schaltern. Die bisherige Fußzeile entfällt.

## 2.4.0.5 – Betriebsartentasten und Weltkarte

- Alle Betriebsartentasten sind gleich breit und stehen in drei Spalten.
- Das Kartenfenster passt sich an den verfügbaren Platz an. Die Weltkarte behält ihr Seitenverhältnis von 2:1 mit einer eigenen Spalte für die Einstellungen.

## 2.4.0.4 – FT4, Rufzeichensuche und Weltkarte

- FT4 ist über die Taste **4**, die Senderliste und die Radioskala erreichbar. Der Decoder erkennt mehrere Stationen pro Durchgang und unterstützt auch das Testsignal. Die Taste **8** wählt weiterhin FT8.
- Die Senderliste enthält weitere FT4- und FT8-Frequenzen. Auf 80 m bleiben beide Empfangsfenster trotz Überlappung getrennt anklickbar.
- Die Suche über den Meldungen verknüpft alle durch Leerzeichen getrennten Begriffe mit UND. Ein Klick auf ein hervorgehobenes Rufzeichen setzt den Filter, ein weiterer hebt ihn auf.
- Alle Einstellungen der Weltkarte stehen rechts untereinander. Zwei Schalter blenden die selbst empfangenen FT4- und FT8-Rufzeichen mit Locator ein.

## 2.4.0.3 – FT8 bei schwachen und überlagerten Signalen

- Eine zweite Suche mit genauerem Signalabzug und zusätzlicher Fehlerkorrektur erkennt schwache Meldungen auch bei stark schwankendem Pegel. Die Prüfung von Parität und CRC bleibt aktiv.
- Die Referenzliste enthält jetzt auch die 116 mit WSJT-X bestätigten Meldungen. Der Decoder erkennt auf den 38 unveränderten Aufnahmen alle 1.052 Referenzen, darunter die bisher fehlenden 46. Zusätzliche Ausgaben weist der Test getrennt aus.

## 2.4.0.2 – Empfindlicherer FT8-Empfang

- Der Decoder trennt überlagerte Signale und wertet für schwache Stationen mehrere aufeinanderfolgende Symbole gemeinsam aus.
- Auch bei unvollständiger Synchronisationsfolge am Anfang oder Ende einer Aufnahme können Meldungen erkannt werden.
- In 38 FT8-Testaufnahmen erkennt der Decoder 890 von 936 Referenzmeldungen. Die Vorversion erkannte 620. Das Vergleichsskript ist in der README beschrieben.

## 2.4.0.1 – FT8

- Die Betriebsart **FT8** (Taste **8**) empfängt mehrere Stationen gleichzeitig über USB mit 3 kHz Bandbreite. FT8-Einträge in Bandwahl, Radioskala und DX-Cluster wählen den Decoder direkt.
- Die erste gültige Meldung öffnet das FT8-Fenster unter der Bandwahl. Jede Zeile enthält UTC, Tonfrequenz und Text. Das Kontextmenü bietet **Kopieren** und **Leeren**.
- Die Quelle **Testsignal** ermöglicht einen Empfangstest auf 7,074 MHz ohne angeschlossenen Empfänger.

## 2.4.0 – RTTY und WSPR-Empfangswege

- Der ITA2-Decoder zeigt Funkfernschreiben im eigenen Fenster und auf Wunsch im Laufband. Für DDH47 auf 147,3 kHz und Amateurfunk-RTTY gibt es passende Profile. Ein Testsignal ermöglicht den Einstieg ohne Empfänger.
- Das Abstimmkreuz, die gemessenen Mark- und Space-Frequenzen und die Signalqualität helfen beim Abstimmen. Favoriten speichern das RTTY-Profil und den Audiofilter. Die bisherige Grenze von 30 Senderfavoriten entfällt.
- Auf der Weltkarte zeigt **WSPR** bis zu 120 gemeldete Empfangswege der letzten 15 Minuten. Bei fehlenden MUF-Messdaten stehen das aktuelle NOAA-Modell und der letzte gespeicherte Stand zur Verfügung.
- Die Senderliste und die Radioskala enthalten zusätzliche Flugfunkfrequenzen, Funkfeuer, Satelliten-Downlinks, Schweizer Standorte, Aoki-, DRM- und NOAA-Einträge.
- **Signalanalyse** sichert eine Aufnahme auch bei vorzeitigem Stopp als ZIP. **Alle Fenster** schaltet zwischen der zur Betriebsart passenden und der vollständigen Fensteransicht um.

## 2.3.3.21 – Senderfavoriten und Weltkarte

- Beim Speichern, Laden und Sichern bleiben auch mehr als 30 Senderfavoriten erhalten. Ein neuer Favorit verdrängt keinen Eintrag mehr.
- Die MUF-Vorhersage und der Zeitregler entfallen. Bei fehlenden aktuellen Messdaten bleibt das aktuelle NOAA-Modell als Ersatz verfügbar.

## 2.3.3.20 – MUF-Vorhersage in der Weltkarte

- Bei fehlenden oder über eine Stunde alten KC2G-Daten übernimmt für MUF(3000) das Modell NOAA WAM-IPE. Fehlt auch ein aktuelles Modell, bleibt die letzte verfügbare Karte sichtbar.
- Der Zeitregler bietet die verfügbaren Vorhersagestunden bis zum Ende des 48-Stunden-Modelllaufs. Datum, UTC-Zeit und Tag-Nacht-Grenze folgen der Auswahl. **Jetzt** stellt die Live-Ansicht wieder her.

## 2.3.3.19 – Letzter Datenstand in der Weltkarte

- MUF und foF2 bleiben bei einem Ausfall sichtbar. Ist der Datenstand älter als eine Stunde, erscheint die UTC-Uhrzeit rot. Sobald wieder aktuelle Daten eintreffen, wechselt die Uhrzeit zur normalen Farbe.

## 2.3.3.18 – Abstände im RTTY-Laufband

- Auch bei verzögert eintreffendem Text bleibt das Tempo gleich. Ein Leerzeichen bleibt erhalten, mehrere ergeben vier und ein oder mehrere Zeilenwechsel acht Leerzeichen. Zwischen Textteilen entstehen keine zusätzlichen Lücken.

## 2.3.3.17 – Gleichmäßiges RTTY-Laufband

- Das RTTY-Laufband puffert den Text etwa 2,5 Sekunden und behält das Tempo unabhängig von der wartenden Textmenge bei. Neue Zeichen verlängern die laufende Animation.

## 2.3.3.16 – RTTY-Laufband

- Ein oder mehrere Zeilenwechsel ergeben zusammen acht Leerzeichen. Einzelne Leerzeichen bleiben erhalten. Zwei oder mehr Leerzeichen innerhalb einer Zeile werden zu vier.

## 2.3.3.15 – RTTY-Fenster unter der Bandwahl

- Im Standardlayout steht RTTY direkt unter **Bandwahl / Senderliste**. Das Fenster öffnet sich beim ersten lesbaren Zeichen einer Aussendung. Individuelle Fensterpositionen bleiben erhalten.

## 2.3.3.14 – Abstände im RTTY-Laufband

- Einzelne Leerzeichen bleiben erhalten. Zwei oder mehr aufeinanderfolgende Leerzeichen werden zu vier Leerzeichen. Ein oder mehrere Zeilenwechsel ergeben zusammen 16 Leerzeichen.

## 2.3.3.13 – Signalanalyse vorzeitig speichern

- Ein Klick auf die Prozentanzeige lädt die bisherige Aufnahme als ZIP-Datei herunter. Der Empfang läuft weiter. Auch **Empfang stoppen** sichert die laufende Aufnahme. Die Meldung bietet einen direkten Downloadlink.
- WAV-Dateien, Spektrum und Wasserfall berücksichtigen nur die empfangenen Daten. Bei einer leeren Aufnahme erscheint ein Hinweis.

## 2.3.3.12 – Abstände im RTTY-Laufband

- Das RTTY-Laufband trennt Zeilen mit vier Leerzeichen. Innerhalb einer Zeile bleiben höchstens zwei Leerzeichen hintereinander stehen.

## 2.3.3.11 – RTTY-Tonmessung und Amateurfunk

- Mark und Space zeigen die getrennt im gefilterten Audio gemessenen Frequenzen. Ein Strich kennzeichnet fehlende Messwerte.
- Bei Amateurfunk-RTTY mit 45,45 Baud und 170 Hz Shift folgt der Decoder auch versetzten Tonpaaren, etwa bei der Abstimmung auf einen der beiden Träger.
- Die zwei schmaleren RTTY-Doppelfilter entfallen je Profil. Der Standardbandpass, der breiteste Doppelfilter und eigene Favoriten bleiben erhalten.

## 2.3.3.10 – RTTY-Favoriten und Audiofilter

- Beim Abstimmen bleiben Baudrate, Shift und Filter erhalten. Die Anzeige berechnet Mark und Space relativ zur Sendermitte.
- RTTY-Favoriten speichern das gewählte Profil, die Polarität, den Frequenzversatz, die Empfangsbandbreite und den Audiofilter.
- Der Decoder verarbeitet das gefilterte Audio vor der Lautstärkeregelung. Ein durchgehender Bandpass erhält die Tonwechsel. Die bisherigen Doppelfilter bleiben verfügbar.
- Das Laufband begrenzt Abstände im Text auf zwei Leerzeichen und trennt Zeilen mit sechs Leerzeichen.

## 2.3.3.9 – RTTY-Feinabstimmung

- Zwei grüne Lissajous-Ellipsen zeigen die Abstimmung von Mark und Space anhand der empfangenen Töne. Bei korrekter Abstimmung stehen die Ellipsen waagerecht und senkrecht.
- Neben der Anzeige stehen der Synchronstatus und die beiden Sollfrequenzen. Die Zuordnung folgt der automatisch erkannten oder manuell gewählten Polarität. Der Qualitätsbalken bleibt in der Kopfzeile.

## 2.3.3.8 – Fortlaufender RTTY-Text

- Im Laufband erscheinen RTTY-Zeichen mit kurzem Vorlauf vom rechten Rand aus. Auch nach Empfangspausen springt neuer Text nicht mehr mitten ins Bild.
- Das Laufband passt die Geschwindigkeit allmählich an das Tempo des Fernschreibens an. Der Abstand von zehn Leerzeichen zwischen den Zeilen bleibt erhalten.

## 2.3.3.7 – RTTY und KiwiSDR-Audio

- Synchronstatus und Audiofrequenzen stehen im Erklärungsfenster des Qualitätsbalkens. Die Auswahlfelder heißen **Baud / Shift** und **Polarität**.
- OpenSDR plant die Wiedergabe jedes KiwiSDR-Audioblocks vor der RTTY-Auswertung ein. Fenster, Laufband und Qualitätsbalken werden unabhängig vom Eintreffen der Audiopakete aktualisiert.

## 2.3.3.6 – RTTY-Anzeige und Fensterwahl

- **Alle Fenster** ist standardmäßig ausgeschaltet. Bestehende Einstellungen und Sicherungen behalten ihre bisherige Wirkung.
- Im RTTY-Fenster stehen Baud/Abstand und Polarität in eigenen Zeilen. **Auto** zeigt die verwendeten Werte in Klammern. Der Balken in der Kopfzeile zeigt die Signalqualität in Prozent.
- Ein Rechtsklick in den RTTY-Text öffnet **Kopieren** und **Leeren**. Das Laufband trennt RTTY-Zeilen durch zehn Leerzeichen und begrenzt Abstände im Text auf drei Leerzeichen.

## 2.3.3.5 – Fenster nach Betriebsart und RTTY im Laufband

- **Nur passende Fenster** unter **Radioskala** ist standardmäßig eingeschaltet. Bei Empfangsstopp blendet OpenSDR die Empfänger- und Decoderfenster aus. **Nein** zeigt jederzeit alle Fenster an.
- Das RTTY-Fenster steht im Standardlayout links unten. Das Laufband zeigt auch decodierte Funkfernschreiben an.
- **Laufband** ist bei WFM, DAB und RTTY verfügbar, **Werbung Stumm** bei WFM und DAB.

## 2.3.3.4 – RTTY-Decoder

- **RTTY** oder Taste **R** öffnet ein eigenes Fenster für Funkfernschreiben. Der ITA2-Decoder erkennt die Polarität automatisch und verarbeitet lokale Empfänger sowie KiwiSDR.
- DWD 2 Pinneberg stellt für DDH47 auf 147,3 kHz und für die beiden Kurzwellenfrequenzen die passenden Empfangsparameter ein. Beim Testsignal steht eine künstliche RTTY-Aussendung bereit.
- Die RTTY-Filter folgen beiden Tönen, bei DDH47 exakt 557,5 und 642,5 Hz. Der bisherige Audiofilter bleibt für andere Betriebsarten erhalten.

## 2.3.3.3 – Signalanalyse und DWD 2 Pinneberg

- Der Button in der Kopfzeile heißt „Signalanalyse“. Die Aufnahme verarbeitet auch KiwiSDR-Abtastraten mit Nachkommastellen und überspringt leere Datenpakete. Bei Fehlern zeigt das Fenster den Grund an.
- Bei DDH47 auf 147,3 kHz wählen Senderliste, Radioskala und Frequenzsuche den CW-Empfang mit 250 Hz Bandbreite für beide RTTY-Töne. Das Analyseprotokoll enthält die bekannten Signalparameter.

## 2.3.3.2 – Signal analysieren

- Ein Klick auf „Signal analysieren“ in der Kopfzeile zeichnet das eingestellte Signal bis zu 20 Sekunden lang auf. Die ZIP-Datei enthält die verfügbaren Abtastwerte, ein Spektrum und die Empfangseinstellungen.
- Der lokale Import eigener Senderlisten entfällt. Alle mitgelieferten Senderdaten bleiben erhalten.

## 2.3.3.1 – Weltweite Senderlisten und WSPR

- Senderliste und Radioskala enthalten weltweit Flugfunk, NDB- und VOR-Funkfeuer sowie Satelliten-Downlinks.
- Schweizer Radio- und Fernsehstandorte, zusätzliche Kurzwellenfrequenzen, DRM, NOAA Weather Radio und Wetterfax erweitern die Auswahl.
- Die Weltkarte zeigt auf Wunsch WSPR-Empfangswege. Beim Überfahren erscheinen Rufzeichen, Zeit, Frequenz, Signal-Rausch-Abstand und Entfernung.

## 2.3.3 – Weltkarte, DX-Cluster und Amateurfunk-Baken

- Die Weltkarte zeigt die Tag-Nacht-Grenze, ein zoomabhängiges Locator-Raster und auf Wunsch DX-Spots. Mit eigenem Locator erscheinen Peilung und Entfernung für den kurzen und den langen Funkweg.
- Der DX-Cluster liefert der Senderliste, der Radioskala und der Weltkarte die Meldungen der letzten 15 Minuten. OpenSDR fragt bei Bedarf alle 30 Sekunden neue Spots ab. Ein Klick in der Liste oder auf der Skala stimmt den Empfänger ab.
- Die Senderliste enthält 3.188 Bakeneinträge aus aller Welt. Die Radioskala zeigt für 18 Baken auf fünf Frequenzen den aktuellen Sendeplatz nach dem IBP-Zeitplan.
- Relais zeigen Eingabefrequenzen, Versatz und bekannte Öffnungstöne einschließlich CTCSS und 1750 Hz. Auch mehrere Eingaben und Crossband-Relais werden unterstützt.
- Bei der Auswahl einer Alternative leert sich die Suche. Bereich und Band bleiben erhalten, wenn sie zur Frequenz passen.
- Die RSPduo-Stabilitätsanzeige erfasst auch kurze USB-Unterbrechungen und Paketlücken.
- Die Quellenangaben für Karte, Baken und DX-Cluster stehen unter **Quellen und Lizenzen**. Die Projektseite zeigt die Weltkarte mit einem aktuellen Screenshot in allen acht Sprachfassungen.

## 2.3.2.20 – Alternativen und manuelle Sendersuche

- Ein Klick auf eine Alternative leert die Suche. Passen der vorige Bereich und das Band zur Frequenz, gelten beide wieder. Andernfalls bestimmt die gewählte Frequenz das Zielband.
- Eine manuelle Eingabe setzt Bereich und Band auf „Alle“, auch im DX-Cluster und bei den Baken. Nach dem Klick bleibt der manuell eingegebene Suchtext erhalten.
- Nur im Erklärungsfenster folgt auf das Rufzeichen „(DX)“ oder „(Bake)“. Die Namen in der Liste bleiben unverändert.

## 2.3.2.19 – Weltkarte und Bandwahl für DX-Treffer

- Die Weltkarte hat die Auswahl MUF(3000) / foF2 unten neben der Deckkraft. Senkrechte Linien trennen die Optionen. Der bisherige Quellenzähler entfällt.
- Karte und Senderliste verwenden lokalisierte Länder- und Gebietsnamen. Die DX-Hinweise sind kürzer. Die Suche findet auch die ursprünglichen Bezeichnungen.
- Ein Senderklick behält ein gewähltes Band bei. Nach „Alternativen…“ setzt der erste DX-Treffer bei „Alle Bänder“ das passende Band. Es bleibt auch beim Leeren der Suche aktiv.

## 2.3.2.18 – DX-Spots auf der MUF-Weltkarte und Bedienung der Senderliste

- „DX-Spots“ zeigt auf der MUF- und foF2-Karte Meldungen der letzten 15 Minuten. Nahe Meldungen erscheinen gruppiert. „≈“ kennzeichnet eine ungefähre Lage im gemeldeten Funkgebiet. Der Zoom reicht mit und ohne Locator-Raster gleich weit.
- Der Titel des Empfängerfensters nennt das Gerät nur bei laufendem Empfang.
- Das Rechtsklickmenü schließt beim Verlassen von Senderzeile und Menü. Der direkte Wechsel zwischen beiden bleibt möglich.
- Bei laufendem Empfang erhält der Zeilenwechsel unter der Maus Vorrang vor dem nächsten Zeichnen der Diagramme. Die Performance-Diagnose erfasst die Wartezeit der Mausereignisse.
- Die Radioskala speichert gemessene Schriftbreiten pro Schrift und Zeichenfläche. Neue oder abgelaufene DX-Spots außerhalb des sichtbaren Ausschnitts lösen keinen Neuaufbau mehr aus.

## 2.3.2.17 – Amateurfunk-Baken und DX-Cluster

- Die Senderliste bietet die Bereiche „Amateurfunk-Baken“ und „DX-Cluster“ mit weltweiter Bandwahl. Die Baken stehen auch offline zur Verfügung. Oberhalb von 1.766 MHz dient die Liste als Verzeichnis.
- Die Radioskala wechselt auf den fünf Frequenzen des International Beacon Project alle zehn Sekunden zum planmäßigen Rufzeichen. Die Liste enthält alle 18 Standorte.
- „DX“ kennzeichnet aktuelle Meldungen von SpottedHam. Ein Klick stimmt den Empfänger ab. Die Erklärung enthält UTC, meldende Station und Kommentar. Die UTC-Spalte verlinkt auf das jeweilige Rufzeichen bei SpottedHam.
- Liste und Radioskala teilen sich einen Abruf alle 30 Sekunden. In ausgeblendeten Tabs pausieren die Abfragen. Nach 15 Minuten verschwinden alte Spots auch bei einem Verbindungsfehler.

## 2.3.2.16 – Locator-Raster auf der MUF-Weltkarte

- Der Schalter „Locator“ neben „Tag/Nacht“ blendet auf der MUF- und foF2-Karte das Maidenhead-Raster ein. Er ist beim Start ausgeschaltet.
- Mit zunehmendem Zoom wechselt die Beschriftung von Feldern wie JN über Quadrate wie JN37 zu Kleinfeldern wie JN37SV. Am Mauszeiger erscheint jeweils der nächstfeinere Locator.
- Mit aktivem Raster lässt sich weiter hineinzoomen. Beim Ausschalten bleibt der Kartenausschnitt erhalten.

## 2.3.2.15 – Tag/Nacht-Schalter und Ladeanzeige

- Neben „Deckkraft“ schaltet „Tag/Nacht“ auf der MUF- und foF2-Karte die Schattierung und die Trennlinie gemeinsam ein oder aus. Bei ausgeschalteter Anzeige pausiert die minütliche Aktualisierung der Tag-Nacht-Grenze.
- Der grüne Ladebalken entfällt. Ladekreis, Startmeldung und Fehleranzeige bleiben erhalten.

## 2.3.2.14 – Tag und Nacht auf der MUF-Weltkarte

- Auf der MUF- und foF2-Karte trennt eine feine Linie die hellere Tagseite von der leicht abgedunkelten Nachtseite. Die Grenze wird bei sichtbarer Karte jede Minute aus der aktuellen UTC-Zeit berechnet.
- Bei geöffnetem Rechtsklickmenü in der Senderliste bleibt die Erklärung ausgeblendet. Ab einer Menüzeile Abstand zum Menü schließt es sich automatisch.
- Der grüne Ladebalken zeigt den Fortschritt beim Seitenaufbau, beim Laden der Startdateien und bei der Initialisierung an.

## 2.3.2.13 – Öffnung von Amateurfunk-Relais

- Bei 8.491 FM- und Multimode-Einträgen zeigt das Erklärungsfenster in Senderliste und Radioskala die bekannte Öffnung hinter der Eingabefrequenz. Mögliche Angaben sind 1750 Hz, CTCSS mit Frequenz und Träger.
- Unterschiedliche Öffnungsarten bleiben auch bei Crossband und gleichnamigen Relais der richtigen Eingabe und dem richtigen Standort zugeordnet. 306 italienische Relaisausgaben erhielten erstmals Eingabefrequenzen.

## 2.3.2.12 – Ladeanzeige

- Unter dem Ladehinweis läuft ein schmaler grüner Balken in Textbreite. Bei reduzierter Bewegung bleibt er ruhig. Sobald OpenSDR bereit ist oder ein Startfehler auftritt, verschwindet er.

## 2.3.2.11 – Relais in Frankreich und der Schweiz

- Von 335 bisher fehlenden Eingaben ließen sich 306 einem Frequenzpaar zuordnen. 23 weitere sind als unbestätigt gekennzeichnet. Drei Simplexzugänge und drei ungeklärte Einträge bleiben ohne getrennte Eingabe.
- Bei 92 Einträgen wurden die Betriebsarten ergänzt oder korrigiert. Die Liste enthält 445 zusätzliche Ausgaben. 33 doppelte Zeilen wurden zusammengeführt.
- Mehrere Eingaben einschließlich Crossband bleiben an der jeweiligen Ausgabe. Die Senderliste und die Radioskala unterscheiden auch Standorte mit gleichem Rufzeichen und Frequenzpaar.

## 2.3.2.10 – DMR-Relais und F1ZBU

- 120 deutsche Einträge wurden abgeglichen. Die Liste enthält 41 zusätzliche DMR-Frequenzpaare, davon 23 mit historischem Hinweis, sowie 18 Paare für andere Betriebsarten. Bei DB0RAB entfällt die doppelte, vertauschte Ausgabe. DB0SEN ist auf 439,54375 MHz als D-STAR erfasst.
- 39 unbestätigte Frequenzen sind im Rechtsklickmenü gekennzeichnet. Nach der ersten Auswahl wechselt Plus auf dem Ziffernblock in beide Richtungen. Simplex und ungeklärte Paare erhalten keine erfundene Eingabefrequenz.
- F1ZBU in Uxegney ist für DMR, D-STAR und C4FM auf 433,025 MHz mit der Eingabe 431,425 MHz verzeichnet.

## 2.3.2.9 – Frequenzversatz bei Amateurfunk-Relais

- Die letzte Zeile im Erklärungsfenster von Senderliste und Radioskala zeigt Versatz und Eingabefrequenz, etwa **-7.6 MHz : 431.000 MHz**. Bei mehreren Eingaben steht jedes Paar auch einzeln im Rechtsklickmenü.

## 2.3.2.8 – Eingabefrequenzen von Amateurfunk-Relais

- Das Rechtsklickmenü der Senderliste stimmt auf die gewählte Eingabe ab. Plus auf dem Ziffernblock schaltet zwischen dieser Eingabe und der Ausgabe um.
- Die letzte Zeile im Erklärungsfenster von Senderliste und Radioskala zeigt alle bekannten Eingaben. Auch Crossband-Relais und mehrere Eingaben pro Ausgabe werden unterstützt.

## 2.3.2.7 – RSPduo-Stabilitätsanzeige

- Der Balken meldet USB-Fehler, Transferpausen und Wiederholungen sofort gelb. Paketlücken, Datenverlust und Stillstand erscheinen rot. Störungen bleiben mindestens fünf Sekunden sichtbar, auch bei wieder vollem Durchsatz.
- Das Erklärungsfenster enthält Ereigniszähler und UTC-Zeiten. Bei nicht korrigierbaren DVB-T2-Blöcken zeigt die Browserkonsole das geschätzte Empfangszeitfenster und den Zeitpunkt der Decodierung.

## 2.3.2.6 – Umkreis und Bandwahl bei der Sendersuche

- Die Suche schaltet **Umkreis** zusammen mit **Spektrum** aus. Nach der Frequenzwahl oder am Ende der Suche kehrt jeder Schalter zu seiner vorherigen Einstellung zurück.
- Ein Klick auf einen Suchtreffer setzt **Bereich** und **Band** passend zur Frequenz. Die Suche bleibt bandübergreifend aktiv.

## 2.3.2.5 – Senderdetails, Schiffsfunk und regionale BOS-Kanäle

- Senderliste und Radioskala zeigen Rufzeichen oder Namen, Frequenz, Betriebsart, Leistung, Betreiber oder Land, Zielgebiet, Standort, Koordinaten, Peilung, Entfernung, Senderichtung und Sendezeiten. Fehlende Angaben entfallen. Bekannte Ortsverbände sind auch über die Suche auffindbar.
- Der Umkreisfilter berücksichtigt 205 Schleusen und Hebewerke sowie sechs weitere Schleusen an der Küste. Die Positionsangabe bezieht sich bei beiden Duplexfrequenzen auf die feste Anlage.
- Die analogen BOS-Kanäle enthalten regionale Hinweise aus Baden-Württemberg, darunter den Freiburger Gebäudefunk nach der Richtlinie von 2017.

## 2.3.2.4 – Weitere Amateurfunk-Relais

- Die Senderliste und die Radioskala enthalten 1.572 deutsche Relaisausgaben. Die Landeslisten von afu.tools ergänzen HearHam um 1.068 Einträge. Bestätigte Vereinsangaben haben Vorrang.
- Die Suche nach DB0YE findet DB0DB auf 439,175 MHz am Hochblauen. Eine aus dem Locator geschätzte Position ist mit „≈“ gekennzeichnet.

## 2.3.2.3 – Suche und Favoriten in der Senderliste

- Während der Suche ist **Spektrum** ausgeschaltet. Bei der Auswahl einer Frequenz oder am Ende der Suche wird der vorherige Schalterzustand wiederhergestellt.
- Enthält ein Sendername auf derselben Frequenz den Namen eines Favoriten, entfällt dessen zusätzliche Zeile in der Senderliste. Die gespeicherten Favoriten bleiben unverändert.

## 2.3.2.2 – Amateurfunk-Relais und Umkreisfilter

- Senderliste und Radioskala enthalten die Ausgabefrequenzen der Amateurfunk-Relais von HearHam. Der Schalter **Umkreis** filtert VHF und UHF nach Entfernung ab dem Locator. Sender ohne Koordinaten bleiben sichtbar.
- Die Markierung folgt auch bei UKW, DAB und DVB der Empfangsfrequenz. **Spektrum** bleibt bei einer Suche unverändert. Die Liste beginnt direkt mit dem Suchfeld. Die Senderdetails enthalten weder den Radioskala-Vorspann noch die Bandbreite.
- In der MUF-Weltkarte erscheint beim Ziehen eine greifende Hand, sonst ein Fadenkreuz. Für Bänder außerhalb des MUF-Bereichs bleibt der Punkt ohne Link sichtbar.
- Beim RSPduo zeigt ein Balken in der Empfänger-Kopfzeile das Verhältnis von gemessenem zu benötigtem USB-Durchsatz.

## 2.3.2.1 – Short Path und Long Path auf der MUF-Weltkarte

- Vom Locator zum Mauszeiger zeigt die Karte den kurzen Weg (SP) durchgezogen und den langen Weg (LP) gestrichelt.
- Rechts unten stehen für beide Funkwege die Antennenpeilung in Grad und die Entfernung in Kilometern. Die Frequenzangabe dort entfällt.

## 2.3.2 – MUF-Weltkarte und Senderliste

- **Einstellungen → MUF-Weltkarte…** unter **Umkreis (km)** oder ein Klick auf den farbigen Punkt in der Bandwahl öffnet die Weltkarte. Die Karte lässt sich verschieben und zoomen. **MUF(3000)** und **foF2** stehen in der Kopfzeile zur Wahl. Der Regler **Deckkraft** verändert die Transparenz der Farbflächen.
- Mit Locator zeigt die Karte den kürzesten Weg zum Mauszeiger als Großkreislinie, dazu Peilung und Entfernung. Die Bandpunkte vergleichen die Bandgrenzen mit der MUF(3000) am Locator. Die Werte sind Schätzungen. Der Locator bleibt im Browser.
- Die Sendersuche bleibt bei einem Klick auf einen Treffer aktiv. Einträge auf derselben Frequenz werden gemeinsam markiert. Im Kontextmenü sucht **Alternativen…** nach weiteren Frequenzen des Senders. **Favorit…** übernimmt genau den gewählten Eintrag.
- Alle bekannten Sendeleistungen stehen einmalig hinter Frequenz und Modulation. Die Angaben zu Sendezeiten und Sprachen bleiben vollständig erhalten.
- Die Projektwebseite erklärt die Bandpunkte anhand eines einstellbaren Beispiels in acht Sprachen.

## 2.3.1.6 – MUF-Karte in den Einstellungen

- Unter **Umkreis (km)** öffnet **MUF-Karte…** die Weltkarte auch bei eingeklappter Senderliste. Beim Schließen kehrt der Fokus zu **Einstellungen** zurück.

## 2.3.1.5 – Sendeleistungen in der Senderliste

- Die zweite Zeile der Senderdetails zeigt alle bekannten Leistungen hinter Frequenz und Modulation, auch wenn einzelne Sendezeiten keine Angabe enthalten. Für Channel 292 steht dort **3,955 MHz · AM · 1 kW**.
- Senderliste und Radioskala nennen jede Leistung einmal und lassen die Sendezeiten frei von Leistungsangaben.

## 2.3.1.4 – Antennenpeilung, foF2 und Senderauswahl

- Die Weltkarte bietet MUF(3000) und foF2. Eine dünne Großkreislinie verbindet den Locator mit dem Mauszeiger. Unten rechts stehen Peilung, Entfernung und Kartenwert.
- Ein Klick in die Senderliste markiert alle sichtbaren Einträge auf derselben Frequenz. **Rechtsklick → Favorit…** übernimmt genau den angeklickten Sender, ohne den Empfang umzustellen.
- Die Senderdetails schreiben das Zielgebiet Europa aus. Die Leistungszeile und der Kartenkopf verzichten auf Quellenhinweise.

## 2.3.1.3 – Alternative Frequenzen und MUF-Datenstand

- Ein Rechtsklick auf eine Senderzeile öffnet **Alternativen…**. Die Suche übernimmt den Sendernamen und findet auch Namen mit Dezimalkomma.
- In der MUF-Karte entfällt die Bandangabe. Der Datenstand in UTC steht direkt vor der Aktualisierungstaste.
- Die Taste bleibt gesperrt, bis eine neue Karte zu erwarten ist. Nach einem Fehler ist ein erneuter Abruf sofort möglich.

## 2.3.1.2 – Sendersuche und MUF-Karte

- Beim Auswählen eines Treffers in der Senderliste bleibt die Suche aktiv. Eine Frequenzänderung außerhalb der Liste beendet sie.
- Der MUF-Punkt und der Bandname zeigen dieselben Bandinformationen. Die Karte reagiert feiner auf Mausrad und Trackpad und startet mit 45 Prozent Deckkraft.
- Die Karte zeigt den Standort als Punkt. Zoomtasten, Locator-Beschriftung und Bedienhinweis entfallen. Die Datenquelle steht auf der Projektwebseite.

## 2.3.1.1 – MUF in der Bandwahl

- Ein Punkt vor dem Band zeigt, wie seine Frequenzen zur MUF(3000) am eingetragenen Locator liegen. Der Bandhinweis enthält den Frequenzbereich und den UTC-Zeitstand.
- Ein Klick auf den Punkt öffnet die verschiebbare Weltkarte mit beschrifteten MUF-Linien, regelbarer Deckkraft und Zoom. Die Abstimmung bleibt erhalten.
- OpenSDR nutzt die globalen Konturen von KC2G und bei Bedarf aktuelle Ionosondenmessungen. Die Auswertung des Locators erfolgt im Browser.

## 2.3.1 – Bandwahl und Senderliste

- **Bandwahl / Senderliste** vereint Bandwahl, direkte Frequenzeingabe und Suche nach Name, Standort oder Sprache. Die Suche und der UTC-Zeitplan filtern Liste und Radioskala gemeinsam. **Spektrum** begrenzt die Liste auf den sichtbaren Ausschnitt.
- Senderdetails zeigen alle Sendezeiten mit Tagen und Sprachen. Der Abgleich von EiBi und HFCC ergänzt Leistungen, Standorte und Antennenrichtungen. Das unterstrichene Länderkürzel öffnet die Satellitenansicht in Google Maps.
- Band und Bereich folgen der Abstimmung. Die Liste markiert passende Sender und Bandabschnitte. Favoriten übernehmen den gewählten Namen. Radioskala und Wasserfall bewegen sich beim Abstimmen mit dem ICOM RC-28 gemeinsam.
- Im Empfängerfenster stehen Quelle und Datenrate. Bei KiwiSDR zeigt das Erklärungsfenster die Datenraten für Ton und Wasserfall, Paketlücken und Audiopuffer.
- Die Projektwebseite zeigt die Senderdetails von KBS World Radio und NHK Radio Japan in allen acht Sprachen.

## 2.3.0.23 – Antennenrichtung in den Standortangaben

- In den Senderdetails steht die Ausrichtung der Sendeantenne hinter Peilung und Entfernung. Mehrere Richtungen erscheinen jeweils einmal, durch Schrägstriche getrennt. Die Sendezeiten bleiben in eigenen Zeilen.

## 2.3.0.22 – Bandmenü und vollständige Sendezeiten

- Nach einem Bereichswechsel öffnet sich die Bandauswahl. Sie nutzt die verfügbare Fensterhöhe und enthält nur konkrete Bänder. **Alle** bleibt im Feld **Bereich** verfügbar.
- Senderliste, Bandgrenzen und Erklärungsfenster zeigen Frequenzen über 1.000 kHz in MHz an.
- Sender wie Shortwave Radio Gold auf 3,975 MHz erscheinen je Standort und Betriebsart einmal. Auch bei aktivem Zeitplan enthalten die Erklärungsfenster in Liste und Skala alle Sendezeiten. Unterschiedliche Leistungsangaben stehen bei der jeweiligen Sendung.
- Die Senderdetails enthalten keine zusätzlichen Favoritennamen.

## 2.3.0.21 – Direkt auf ein Band abstimmen

- **Bereich** grenzt nur die Auswahl im Bandmenü ein. Empfang, Suche und Senderliste bleiben bis zur Bandwahl unverändert.
- Die Wahl eines Bands übernimmt direkt Frequenz, Betriebsart, Filterbreite und Zoom. Der Zielbutton entfällt. Der Schalter **Spektrum** geht aus, **Zeitplan** bleibt unverändert.

## 2.3.0.20 – Automatische Bandwahl, HFCC und 60 m Tropenband

- Bereich und Band folgen der Empfangsfrequenz auch beim Drehen am ICOM RC-28, beim Verschieben des Wasserfalls und bei der direkten Abstimmung.
- Der Abgleich mit dem HFCC-Sendeplan B26 ergänzt 2.137 fehlende Leistungsangaben und 126 Standorte. Senderliste und Radioskala erhalten 55 zusätzliche Frequenzen.
- Der Senderhinweis unterscheidet bei Abweichungen zwischen der geplanten Leistung und der Standortangabe. Die Antennenrichtung steht bei der zugehörigen Sendezeit.
- Eine gemeinsame Bandwahl zeigt beide Teile des 60-m-Tropenbands und die fünf einzelnen Zeitzeichensender bei 4.996 und 5.000 kHz.

## 2.3.0.19 – Favoritennamen und Radioskala

- Neue Favoriten übernehmen auch bei manueller Abstimmung den passenden Sendernamen aus der Senderliste. Ein gezielt ausgewählter Name hat Vorrang.
- Ein Klick auf einen Sender in der Radioskala markiert wie der Wasserfall alle passenden Sender in der Liste. Für den Favoriten bleibt der angeklickte Name erhalten.

## 2.3.0.18 – Sender und Listenposition

- Die Senderliste markiert neben dem Bandabschnitt auch den eingestellten Sender über die Breite seines Signalrahmens. Beim Feinabstimmen bleibt die Auswahl eines Gleichwellensenders erhalten.
- Der Zeitplanschalter behält die Position der betrachteten Station nach Möglichkeit bei. Wenn der Filter sie ausblendet, bleibt die Liste in der Nähe ihrer Frequenz.
- Am Listenanfang und -ende stehen die verfügbaren Sender ohne künstliche Leerzeilen. Kurze Listen beginnen oben.

## 2.3.0.17 – RC-28 und Bandabschnitte

- Beim Drehen des ICOM RC-28 bewegen sich Wasserfall, Spektrum und Radioskala gemeinsam. Der Wasserfall übernimmt den vorhandenen Bildausschnitt und berechnet beim Verschieben nur den neu sichtbaren Rand.
- Die Senderliste markiert den aktuellen Bandabschnitt auch zwischen den Anfangsfrequenzen und bei abweichender Betriebsart. Auf 40 m beginnt SSB bei 7.060 kHz. Von 7.074 bis unter 7.077 kHz ist FT8 markiert.
- Der Spektrumfilter berücksichtigt auch Bandabschnitte, die vor dem sichtbaren Ausschnitt beginnen.

## 2.3.0.16 – Senderliste, Radioskala und Wasserfall

- Die Senderliste zentriert die markierten Einträge gemeinsam. Kurze Listen beginnen am oberen Rand.
- Beim Verschieben der zweizeiligen Radioskala behalten sichtbare Sender ihre Zeile.
- Der Signal-Wasserfall bewegt sich zwischen Messungen in kleineren Schritten. Laufgeschwindigkeit, Messwerte und Zeitbezug bleiben erhalten.

## 2.3.0.15 – Senderauswahl und Favoriten

- Der gewählte Sender steht mittig im sichtbaren Teil der Liste. Die Hervorhebung kommt ohne seitlichen Strich aus.
- Senderliste und Radioskala zeigen für unbenannte Piratensender den Namen **Pirat**.
- Neue Favoriten übernehmen den gewählten Sendernamen als bearbeitbaren Vorschlag.

## 2.3.0.14 – Empfänger und Senderliste

- Die Kopfzeile des Empfängers zeigt mittig die gemessene Datenrate und rechts die Quelle. Die KiwiSDR-Verbindungsdetails bleiben am Balken abrufbar. Die Schaltfläche **Analyse** entfällt.
- Die PTT-Taste des RC-28 reagiert sofort auf jeden Druck. Der Doppeldruck zum Starten und Stoppen entfällt.
- Der Bandplan folgt dem KiwiSDR-Standort, dem Locator oder der Browserregion. Die manuelle Länder- und Regionswahl entfällt. Der Bandhinweis entspricht dem Eintrag im Menü.
- Die Senderliste hebt den eingestellten Sender hervor. **Piratensender** bündelt Meldungen auf Mittelwelle und Kurzwelle.

## 2.3.0.13 – Frequenzeingabe in der Senderliste

- **Enter** übernimmt die Frequenz aus dem Suchfeld und wählt die Betriebsart anhand von Sender, Kanal oder Bandplan. Das funktioniert auch ohne Treffer in der Liste.
- Hinter der Trefferzahl stehen die Frequenzgrenzen in ganzen kHz. Die Abstimmung, die Senderzeilen und die Bandhinweise behalten die volle Genauigkeit.
- Die Erklärungen zu ITU-Region und Land zeigen, wie beide Einstellungen zusammenwirken.

## 2.3.0.12 – Bandwahl und Senderliste

- **Bandwahl / Senderliste** enthält ITU-Region und Land, eine durchsuchbare Bandauswahl mit Frequenzgrenzen und das Fadenkreuz für die Abstimmung.
- Die Suche filtert Liste und Skala gemeinsam. Löschen stellt die vorige Bandwahl wieder her. Ein Treffer oder ein Klick in der Radioskala wählt Bereich und Band passend zur Frequenz.
- Die sortierbare Spalte **Sprache** folgt der aktuellen oder ausgewählten UTC-Zeit. Der Suchbegriff **Piratensender** findet entsprechend bezeichnete Sendungen.
- Bei laufendem Empfang protokolliert OpenSDR einen vom Browser angehaltenen Ton in der Konsole. Nach einer Unterbrechung wird die Ausgabe bei der nächsten zulässigen Eingabe erneut angefordert.

## 2.3.0.11 – Radioskala, Tonausgabe und Senderdetails

- Die Radioskala staffelt die Namen eng benachbarter CW-Baken wie OK0EU so, dass die Verbindungslinien frei bleiben.
- Der Ton startet automatisch, sofern **Stumm** ausgeschaltet ist. Bei einer Autoplay-Sperre genügt die erste vom Browser akzeptierte Eingabe.
- Das Erklärungsfenster der Senderliste zeigt Ort, Koordinaten sowie Richtung und Entfernung in drei eigenen Zeilen.
- Deutsche Zielgebiete wie **Süd-Europa** und **Nord-Amerika** sind auch ohne Bindestrich auffindbar.

## 2.3.0.10 – Empfangsstart, Senderdetails und Radioskala

- **Jetzt** aktualisiert Datum und Uhrzeit der Senderliste jede Sekunde in UTC. Der Zeitplan wechselt zur vollen Minute.
- Doppel-PTT am Icom RC-28 startet den Empfang nach dem Neuladen auch bei noch gesperrtem Ton. Die Schaltfläche **Ton aktivieren** erscheint bei Bedarf.
- Enge Kanalgruppen erhalten geordnete Beschriftungen auf beiden Seiten der Abstimmfrequenz.
- Das Erklärungsfenster zeigt die verfügbare Sendeleistung, das ausgeschriebene Land und kompakte Standortangaben. Jede Sendezeit nennt die zugehörige Sprache. Der letzte Hörbericht entfällt.

## 2.3.0.9 – KiwiSDR-Datenrate und Senderdetails

- Ein kleiner Balken im Empfängerfenster zeigt bei KiwiSDR die empfangene und die benötigte Datenrate. Das Erklärungsfenster zeigt die Einzelwerte für Ton und Wasserfall, Paketlücken und Audiopuffer.
- Die Senderliste trennt Trefferzahl, Frequenzspanne und Band mit Punkten. Das Erklärungsfenster zeigt Standort und letzten gemeldeten Empfang im Klartext. Interne Saisonkennungen entfallen.
- Die Radioskala zeichnet schmale CW-Rahmen. Die Einbuchstabenbaken im 40-m-Band lassen sich dadurch einzeln erkennen.

## 2.3.0.8 – Sendersuche, Standorte und Empfangssteuerung

- **Spektrum** ist ein eigener Schalter über **Zeitplan**. Beide lassen sich mit Bereich und Band kombinieren. Die Filter und das Suchfeld haben Erklärungsfenster.
- Die Suche schaltet beide Schalter aus und verknüpft alle Suchbegriffe mit UND. **BBC English** und **BBC Englisch** liefern dieselben englischsprachigen Sendungen. EiBi-Sprachen und Zielgebiete erscheinen ausgeschrieben.
- Die Karten verwenden präzisere Koordinaten für Datteln, Woofferton, Yamata, Blauen und Freiburg-Lehen. Bei auf Bogenminuten gerundeten KW-Standorten ist der Ausschnitt größer.
- Doppel-PTT am Icom RC-28 betätigt die Empfangsschaltfläche. Die USB-Auswahl berücksichtigt bereits erteilte Freigaben. **Esc** schließt Warnungen und Fehlermeldungen.
- Beim Empfangsstopp schließt OpenSDR die beiden KiwiSDR-WebSockets mit dem normalen Abschlusscode 1000.

## 2.3.0.7 – Senderbereiche und KW-Standorte

- **Bereich** grenzt die Auswahl unter **Band** ein. Das Suchfeld hat die Höhe der Auswahllisten. **Zeitplan beachten** steht am Schalter und die Anzahl ist mit einem Mittelpunkt vom Bandnamen getrennt.
- Senderliste und Radioskala berücksichtigen dieselbe Zeitplanauswahl. Auch UKW-Beobachtungen ohne Programmnamen sind auf der Skala auffindbar.
- Die Senderliste bietet die Anfangsfrequenzen der Amateurfunkabschnitte an. Im deutschen CB-Plan stimmt ein Klick auf Kanal 1 bis 40 in AM und auf Kanal 41 bis 80 in NFM ab. Die Erklärungen zeigen die Betriebsarten.
- Die Erklärungen zeigen bekannte KW-Sendestandorte und bei eingetragenem Locator Richtung und Entfernung. Ein Klick auf das Länderkürzel öffnet den Standort in Google Maps.

## 2.3.0.6 – Senderliste und Signalauflösung

- **Alle** positioniert die Senderliste an der Empfangsfrequenz. **Spektrum** folgt dem sichtbaren Ausschnitt. Die weiteren Bänder richten sich nach dem regionalen Bandplan. Die Trefferzahl steht über den vier sortierbaren Spalten. Frequenzen bleiben einzeilig.
- **Zeitplan** schaltet die Auswahl von UTC-Datum und Uhrzeit ein. Bei ausgeschaltetem Zeitplan erscheinen zusammengehörige Sendezeiten in einer Zeile. Betriebsart und Zeiten bleiben im Erklärungsfenster verfügbar.
- Bei bekannten Standorten zeigt das Erklärungsfenster die Koordinaten und mit Locator auch Richtung und Entfernung. Ein Klick auf das verlinkte Länderkürzel öffnet die Satellitenansicht in Google Maps.
- Der Signalzoom per ICOM RC-28 passt die Auflösung auch bei KiwiSDR an. Im Rechtsklickmenü von Spektrum und Wasserfall ist die Auflösung jederzeit manuell wählbar.

## 2.3.0.5 – KiwiSDR-Analyse, Signalzoom und Senderliste

- Bei KiwiSDR speichert **Analyse** die letzten 60 Sekunden als lokale JSON-Datei. Lücken in der Paketfolge lassen bereits gepufferten Ton weiterlaufen. Der Direct-Sampling-Hinweis erscheint nur bei RTL-SDR.
- Mausrad, Trackpad, Tastatur und RC-28 zoomen stufenlos. Das Rechtsklickmenü zeigt den aktuellen Faktor und bietet 1×, 2×, 4×, 8×, 16× und 32× an. Der Wasserfall verwendet beim Zoomen bereits berechnete Farbwerte.
- Die Senderliste zeigt den sichtbaren Frequenzausschnitt und startet nach Frequenz aufsteigend. Alle fünf Spalten sind sortierbar. Die Anzeige verwendet bis einschließlich 1 MHz kHz und darüber MHz. Details und Herkunft der Daten stehen im Erklärungsfenster.

## 2.3.0.4 – KiwiSDR, ICOM RC-28 und Radioskala

- Die KiwiSDR-Auswahl stoppt den Empfang. Beim Verbindungsstart ist die Statusabfrage auf zwei Sekunden begrenzt. Bei einer Zeitüberschreitung erscheint **Nicht erreichbar** mit den technischen Details im Erklärungsfenster.
- F1 und F2 zusammen schalten den RC-28 auf Signalzoom um. Eine Mausbewegung oder dieselbe Kombination beendet den Modus. Ein PTT-Doppelklick startet oder stoppt den Empfang.
- Eine dünne Linie kennzeichnet die eingestellte Frequenz auf der Radioskala.

## 2.3.0.3 – Signalspektrum beim Abstimmen

- Beim Drehen des ICOM RC-28 und bei anderen Frequenzänderungen verschiebt sich das Signalspektrum mit der Skala. Im gemeinsamen Frequenzbereich bleiben Glättung, Spitzenwerte und 3D-Verlauf erhalten.
- Die Senderzeile unter den Frequenzziffern in **Abstimmung** entfällt.

## 2.3.0.2 – Betriebsart per Tastatur

- Beim Wechsel per Tastenkürzel öffnet sich das eingeklappte Fenster **Betriebsart**.

## 2.3.0.1 – Fensteranordnung und Senderliste

- Rechts stehen im Standardlayout Audio, Bandwahl, Senderliste und DVB · Video in dieser Reihenfolge. Gespeicherte Fensterpositionen bleiben erhalten.
- Die Auswahlfelder der TMC-Region und der Senderliste verwenden wie DVB-T / T2 eine Schriftgröße von 14 px.
- Die Senderliste beginnt mit dem Suchfeld. Bei DAB und DVB bleiben die Programminformationen sichtbar.
- Die [Kurzwellenstatistik](public/shortwave/README.md) vergleicht EiBi, HFCC und Aoki/NDXC. Für die Anzeige der Kurzwellenpläne verwendet OpenSDR weiterhin EiBi.

## 2.3.0 – DVB-T und DVB-T2 im Browser · 18. Dezember 2026

- Die neue Betriebsart **DVB** (Taste **V**) empfängt unverschlüsselte Fernsehprogramme mit dem SDRplay RSPduo und einer UHF-Antenne. Der Suchlauf erkennt DVB-T und DVB-T2 automatisch auf den Kanälen 21 bis 48. Die Auswahl des Datenstroms (PLP) bleibt je Kanal gespeichert.
- Ein eigenes Videofenster zeigt das gewählte Programm mit Ton, Vollbild und USB-Durchsatz. Für H.264 und HEVC werden passende Browsercodecs benötigt. Bei messbarer Entlastung des Hauptthreads übernimmt WebGL 2 die Bildausgabe.
- Ohne Empfänger lässt sich die Wiedergabe über **Testsignal → DVB → Kanal 21 (474 MHz)** ausprobieren.
- Verbesserte DVB-T2-Fehlerkorrektur, stabilere Senderliste und Warnungen bei zu geringem USB-Durchsatz. Die Wiedergabe hängt weiterhin von Empfangsqualität, Rechenleistung und Codec-Unterstützung ab.
- Der ICOM RC-28 ermöglicht die Abstimmung über WebHID mit fünf Geschwindigkeitsstufen.
- Auf GitHub enthält `main` den aktuellen Release-Stand. Zwischenstände sind über `develop` erhältlich.

## 2.2.10.37 – DVB-Videofenster

- Der USB-Pegel steht in der Mitte der Kopfzeile, der Sendername am rechten Rand. Die Erklärung zeigt den vollständigen Namen auch bei schmalen Fenstern.
- Bei aufwendiger Canvas-Ausgabe vergleicht OpenSDR die Zeit auf dem Hauptthread mit WebGL 2. Die schnellere Ausgabe bleibt aktiv, bei Grafikfehlern übernimmt Canvas 2D. Die Erklärung über dem Bild nennt die aktive Ausgabe.

## 2.2.10.36 – DVB-Video und USB-Durchsatz

- Die Videokopfzeile zeigt beim RSPduo den USB-Durchsatz in Prozent des Sollwerts. Die Erklärung über dem Bild und der Anzeige enthält die gemessene und benötigte Datenrate in MB/s.
- Kanal und PLP sind linksbündig ausgerichtet und haben eigene Erklärungen.
- Die Aussetzer-Aufzeichnung samt I/Q-Ringpuffer, Messverlauf und ZIP-Export entfällt. Die Warnung bei zu geringem Durchsatz bleibt aktiv.
- Für H.264 und HEVC bevorzugt WebCodecs einen Hardwaredecoder. Bei Ablehnung übernimmt die automatische Browserauswahl.

## 2.2.10.35 – USB-Durchsatz des RSPduo

- Im Empfänger stehen gemessener und benötigter USB-Durchsatz in MB/s. Eine Warnung erscheint bei zwei Messintervallen unter 95 % des Sollwerts, einem Intervall ohne Daten oder einem USB-Lesetimeout.
- Die DVB-Diagnose erfasst beide Werte vor der Signalverarbeitung und protokolliert Engpässe getrennt von Paketlücken und verworfenen Pufferdaten.

## 2.2.10.34 – DVB-Senderliste und RSPduo

- Bei kurzen Empfangslücken bleiben PLP-Auswahl, Sendertasten und Programmname an ihrem Platz. Die Senderliste behält bei unveränderten DVB-Programmen den Fokus und die Scrollposition.
- Der Decoder verarbeitet eine geänderte Programmzuordnung erst nach Eingang aller Abschnitte. Unveränderte Programme desselben Transportstroms bleiben verfügbar.
- Bei 8 MS/s stehen 32 USB-Leseaufträge zu je 192 KiB bereit. Damit hat der RSPduo wieder rund 258 ms Reserve für Verzögerungen beim Nachreichen von Aufträgen.

## 2.2.10.33 – RSPduo bei DVB-Empfang

- Die Frist von 160 ms beginnt auch bei einem USB-Fehler zwischen zwei Lesevorgängen oder beim ersten offenen Auftrag. Weitere Fehler verlängern sie nicht. Neue Daten heben die Frist auf.
- Bei 8 MS/s verwendet OpenSDR wie der native OpenRSP-Treiber 192 KiB pro USB-Transfer. 16 Aufträge bleiben gleichzeitig offen. Der Rohpuffer fasst 32 fertige Blöcke.
- Die App lädt den RSPduo-Worker mit der aktuellen Versionsnummer. Die DVB-Diagnose nennt bei einem Wiederanlauf die Worker-Version und bei einem Lesestillstand auch die Transfergröße und den Zeitpunkt des ersten Fehlers.

## 2.2.10.32 – DVB-T2 auf Kanal 33 und RSPduo

- Wenn bei 8 MS/s ein späterer USB-Leseauftrag fehlschlägt und der älteste weiterhin keine Daten liefert, beginnt die Wiederherstellung nach 160 ms. Treffen rechtzeitig neue Daten ein, läuft der Empfang weiter.
- Nach einer Empfangslücke überspringt der HEVC-Decoder beim Wiedereinstieg Bilder, die auf fehlende frühere Referenzen angewiesen sind. Bei ununterbrochenem Empfang bleiben diese Bilder erhalten.
- Bei verschachtelter 64-QAM mit Coderate 3/5 kann die Fehlerkorrektur einzelne Blöcke mit bis zu 20 LDPC-Durchläufen prüfen. Das zusätzliche Rechenbudget setzt freie Verarbeitungskapazität und erfolgreiche Korrekturen in derselben Gruppe voraus.

## 2.2.10.31 – DVB-T2 und RSPduo

- Die Fehlerkorrektur verarbeitet LDPC, BCH und 64-QAM schneller. Bei stark überbewerteten Trägern kann der zweite Korrekturversuch zwei weitere Durchläufe aus dem bestehenden Rechenbudget nutzen.
- Die Empfangssteuerung unterscheidet wartende Rohdaten von bereits demodulierten Daten. Bei anhaltender Überlast ersetzt sie bevorzugt die älteste noch nicht gestartete Korrekturgruppe.
- Bei 8 MS/s hält der RSPduo 16 USB-Leseaufträge bereit. Die Diagnose erfasst beide Wartezeiten getrennt und zählt dieselbe USB-Lücke auch bei verworfenen Rohdaten nur einmal.

## 2.2.10.30 – ICOM RC-28

- Die fünf Stufen der Empfindlichkeit zeigen die Impulse pro Frequenzschritt direkt im Auswahlmenü an. Die Voreinstellung „Normal (16x)“ entspricht 16 Impulsen bei langsamer Drehung.

## 2.2.10.29 – DVB-T2 und ICOM RC-28

- Bei DVB-T2 mit verschachtelter 64-QAM und Coderate 3/5 begrenzt der Decoder den Einfluss einzelner stark überbewerteter Träger. Ein zweiter Korrekturversuch gilt dann nur für den betroffenen Block. Das Rechenbudget bleibt gleich.
- Beim ICOM RC-28 entspricht die neue Voreinstellung Normal der bisherigen Stufe Sehr niedrig. Niedrig und Hoch stimmen viermal langsamer bzw. schneller ab. Der größere Aufklapppfeil steht links vor dem Gerätenamen.

## 2.2.10.28 – DVB-T2 bei gestörten P2-Piloten und RSPduo-Wiederanlauf

- Bei 16K mit PP2 und Schutzintervall 19/128 berücksichtigt die Kanalschätzung den gemeinsamen Rauschanteil benachbarter Referenzpiloten. Das Gewicht der Datenpiloten passt sich stufenlos an. Die Aussetzerdiagnose enthält die verwendeten Werte.
- Bleibt die USB-Schnittstelle nach einem Lesestillstand kurz belegt, versucht OpenSDR die Übernahme beim Empfangsneustart und vor dem Firmware-Neustart erneut. Die Diagnose protokolliert die Phase und den fehlgeschlagenen Versuch.

## 2.2.10.27 – DVB-T2 bei gebündelten Blockfehlern

- Bei 64-QAM mit Coderate 3/5 passt sich die Gewichtung schwacher Träger an den Korrekturaufwand des ersten Blocks an. Nach einem erfolglosen zweiten Versuch erhalten die übrigen Blöcke Vorrang für zusätzliche LDPC-Runden. Die Obergrenze je Gruppe bleibt unverändert.
- Die Aussetzerdiagnose speichert zu jedem unkorrigierten FEC-Block die Blocknummer, die ausgeführten Runden und den Grund für den Abbruch. Die zugehörigen Signalwerte enthalten Pegel, Präfixkorrelation, Pilotabweichung, Frequenzversatz und Verstärkungsregelung.

## 2.2.10.26 – RSPduo nach USB-Abmeldung

- Bei laufendem, synchronisiertem Empfang mit 8 MS/s beginnt die Wiederherstellung nach einer Sekunde ohne vollständigen USB-Block. Beim Start und bei anderen Abtastraten gelten weiterhin vier Sekunden.
- Scheitert beim Wiederanlauf bereits die Freigabe des Leseendpunkts, richtet OpenSDR diesen einmal neu ein. Geht die Verbindung während der Statusabfrage nach dem Busreset verloren, wartet OpenSDR innerhalb des bisherigen Zeitlimits auf die erneute Anmeldung desselben Geräts.
- Die DVB-Diagnose erfasst USB-An- und Abmeldungen sowie den letzten Dateneingang und Transferfehler vor dem Schließen.

## 2.2.10.25 – DVB-T2 bei wechselnden Echos und RSPduo-Wiederanlauf

- Bei 16K mit PP2 und Schutzintervall 19/128 korrigiert der Decoder zeitliche Änderungen einzelner Empfangspfade anhand der aktuellen Piloten. Ein Vergleich zweier Pilotabstände begrenzt die Korrektur bei Rauschen.
- Nach USB-Lesestillstand und einem Transferfehler beim Leeren des Endpunkts richtet OpenSDR den Endpunkt einmal neu ein. Nach einem Busreset prüft eine kurze Leseanfrage die Erreichbarkeit vor dem Firmware-Neustart.
- „Aussetzer speichern“ enthält auch die USB-Wiederherstellungsversuche und Empfangsfehler. Nach Empfangsstopp bleibt der Verlauf bis zum nächsten Empfang als JSON verfügbar.

## 2.2.10.24 – DVB-Aussetzer speichern

- Ein Klick auf „Aussetzer speichern“ ersetzt die zwei bisherigen Diagnosebuttons. Die lokale ZIP enthält die Klickmarke, bis zu 60 Sekunden Messwerte, Decoderparameter und die I/Q-Daten rund um den Aussetzer.
- Beim RSPduo umfasst die Aufnahme etwa fünf Sekunden vor dem Klick und eine Sekunde danach. Die 16-Bit-Werte bleiben verlustfrei erhalten. Bei einem Empfangsstopp während der Aufnahme wird der vorhandene Ausschnitt gesichert.

## 2.2.10.23 – DVB-T2-Fehlerkorrektur

- Die BCH-Fehlersuche verwendet das Berlekamp-Spurverfahren. Die äußere Fehlerkorrektur prüft bereits ab dem vierten LDPC-Durchlauf auf reparierbare Restfehler.
- Bei schwierigen Blöcken folgen bis zu vier zusätzliche LDPC-Durchläufe. Bei zeitverschachteltem 64-QAM ohne Rotation kann der Decoder die Träger neu gewichten und erneut prüfen. Ein festes Zusatzbudget begrenzt die Arbeit bei schlechtem Empfang.
- Die Diagnose unterscheidet erfolgreiche Nachkorrekturen, erfolglose Versuche, ausgeschöpftes Zusatzbudget und ausgefallene Worker.

## 2.2.10.22 – Bild nach einem Videodecoderfehler

- Nach einem vorübergehenden HEVC- oder H.264-Decoderfehler nutzt OpenSDR das erste noch gepufferte Schlüsselbild und die nachfolgenden Bilder. Die Tonwiedergabe bleibt erhalten.
- Die 60-Sekunden-Diagnose erfasst Paketfehler der ausgewählten Bild- und Tonspur sowie den Zeitpunkt des Decoderfehlers und die Anzahl erhaltener und verworfener komprimierter Bilder.

## 2.2.10.21 – Laufende DVB-Diagnose und Bildsynchronisation

- „60-s-Diagnose speichern“ exportiert den bisherigen Empfangsverlauf mit Bild-, Ton-, Worker- und USB-Messwerten als JSON. Der Verlauf bleibt bis zum nächsten Empfang nach einem Stopp abrufbar. „Diagnose aufzeichnen“ erstellt weiterhin die separate I/Q-ZIP.
- Bei kurzen Unterbrechungen bleiben bereits gepufferte Bilder erhalten. Der Decoder setzt nach der Lücke am nächsten Schlüsselbild ein. Die Bildausgabe berücksichtigt den längeren Zeitvorlauf von HEVC gegenüber der Tonspur.

## 2.2.10.20 – DVB-T2 auf Kanal 33 und gespeicherte Suchläufe

- Der Decoder verwendet bei 16K, PP2 und Schutzintervall 19/128 das dichtere P2-Pilotraster zur Entzerrung bei Mehrwegeempfang. HbbTV-Internetangebote mit gemeinsamem Hinweisbild und ohne Tonspur sind als solche gekennzeichnet.
- Die DVB-Senderbuttons haben die Breite der DAB-Buttons. DAB und DVB wechseln zwischen „Alle Kanäle“ und „Suchergebnis“. Die Kanalfilter bleiben lokal gespeichert, bei DVB auch der erkannte Standard und die letzte manuelle PLP-Wahl je Kanal.

## 2.2.10.19 – Empfindlichkeit des Icom RC-28

- Unter Einstellungen → Icom RC-28 stehen vier Empfindlichkeitsstufen zur Wahl. Die Voreinstellung Mittel halbiert die bisherige Drehgeschwindigkeit der Abstimmung. Hoch entspricht der bisherigen Empfindlichkeit.
- Bei bestehender Verbindung entfällt die Schaltfläche „Trennen“. Die automatische Wiederverbindung bleibt aktiv.

## 2.2.10.18 – RSPduo nach USB-Reset

- Beim Lese-Timeout prüft OpenSDR den Abschluss alter USB-Aufträge. Nach einem USB- oder Firmware-Neustart erhält die Schnittstelle bei vorübergehenden Zugriffsfehlern mehrere kurze Wiederholungsversuche. Die Konsole protokolliert den Verlauf.

## 2.2.10.17 – Icom RC-28

- Der USB-Drehgeber lässt sich unter Einstellungen direkt über WebHID verbinden. Die Abstimmung beschleunigt beim schnellen Drehen. F1, F2 und PTT sind frei belegbar. Die LEDs zeigen Verbindung, Tastenbetätigung und Stummschaltung an.

## 2.2.10.15 – Signalaufteilung und DVB-Video

- Nach dem Zurücksetzen des Layouts sind die Filterfavoriten eingeklappt. Vom Platz unter dem Pegelmesser erhält das Signal-Spektrum ein Drittel und der Wasserfall zwei Drittel. Die Mindesthöhen betragen 120 und 180 Pixel.
- Das DVB-Testsignal auf Kanal 21 liefert I/Q-Daten für Spektrum und Wasserfall.
- Ein Doppelklick auf Kopfzeile oder Höhenregler passt die Fensterhöhe an das Videoformat an. Auflösung und Codecs stehen in der Hilfe am Bild.

## 2.2.10.14 – DVB-Prüfton

- Beim DVB-Testsignal auf Kanal 21 wiederholt sich der dekodierte 440-Hz-Ton ohne die kurze Stille am Schleifenübergang. Bild und Ton folgen einem gemeinsamen Zeitplan. Pro Sekunde werden genau 48.000 Audiosamples je Kanal ausgegeben.

## 2.2.10.13 – DVB-Bild und Ton

- Die Hinweiszeile und die technischen Empfangsdaten unter der Kanalauswahl entfallen. Die Diagnose-ZIP enthält weiterhin die Empfangsparameter und Fehlerzähler.
- Die DVB-Bildausgabe folgt den Zeitstempeln der hörbaren Audioblöcke. Der Decoder puffert vorauseilende H.264- und HEVC-Daten komprimiert. Bei verspäteter Anzeige werden überholte Bilder übersprungen.

## 2.2.10.12 – Umkreissuche bei Locatorfeldern ohne Landfläche

- Gültige Maidenhead-Locatoren über Wasser erlauben die Umkreissuche in Radioskala und Senderliste. Bei JN22AA und 150 km werden im Automatikbetrieb Standorte in Spanien und Frankreich berücksichtigt.

## 2.2.10.11 – Empfangslücken und Empfängerfenster

- Die Beschriftungen für Tuner, Antenneneingang, LNA-Stufe, Filterbreite, Abtastrate, Rauschsperre, UKW-Deemphasis, Puffer / Latenz und Lautstärke stehen links neben dem jeweiligen Bedienelement.
- Der RSPduo hält bei 8 MS/s acht USB-Leseaufträge offen und kopiert die dekodierten Werte direkt in den Ausgabepuffer. Paketlücken werden dem betroffenen Abschnitt im I/Q-Strom zugeordnet.
- DVB-T2 erkennt Zeitsprünge auch anhand des Schutzintervalls und sucht sofort wieder den nächsten Rahmen. Die FFT nutzt die Symmetrie ihrer letzten Stufe. Die Entflechtung bei unrotierter 64-QAM benötigt keinen Zwischenpuffer mehr.

## 2.2.10.10 – Kanalwahl und DVB-Empfang

- In DAB und DVB steht „Kanal“ direkt links neben der Auswahl.
- Bei kurzen Empfangslücken bleiben DVB-Sender und Programmauswahl erhalten. Die Synchronisation richtet sich nach der verarbeiteten Signalzeit. Nach einem beschädigten HEVC- oder H.264-Bild versucht die Wiedergabe am nächsten Schlüsselbild erneut zu starten.
- Bei DVB-T2 mit 32K und PP4 glättet der Decoder verrauschte Referenzpiloten und versucht bei Bedarf zwei zusätzliche Korrekturschritte.
- Die DVB-T2-Fehlerkorrektur verarbeitet mehrere Prüfschritte parallel und erkennt unlösbare BCH-Fehlermuster früher. Bei anhaltender Überlast kann sie ganze Gruppen auslassen, ohne die Funksynchronisation zu verwerfen. Die Diagnose zählt die übersprungenen Basisbandrahmen separat.

## 2.2.10.9 – DVB-Ton und RSPduo-Wiederherstellung

- OpenSDR erkennt AC-3 und Dolby Digital Plus (E-AC-3) in den DVB-Programmtabellen und dekodiert den Ton lokal. Bei 5.1-Ton enthält die Stereoausgabe auch den Dialogkanal.
- Scheitert nach einem USB-Lesestillstand auch der Steuertransfer zur Vorbereitung des Firmware-Neustarts, versucht OpenSDR einmalig, die USB-Verbindung zurückzusetzen. Der eigentliche Neustartbefehl wird höchstens einmal gesendet.
- Nach erfolgreicher Wiederherstellung synchronisiert sich der DVB-Decoder neu. Die Diagnose erfasst die Anzahl der Empfangsneustarts.

## 2.2.10.8 – DVB-T2 bei geschwächten Trägern

- Die Entzerrung bei 32K und PP4 verwendet das dichtere P2-Pilotraster schon bei schwächeren Echos. Die Fehlerkorrektur gewichtet die Träger nach ihrer Empfangsstärke und begrenzt Ausreißer.
- Bis zu vier Worker korrigieren unabhängige DVB-T2-Blöcke parallel. Die FFT kombiniert die Teilfolgen in WebAssembly.
- Ein Schloss kennzeichnet verschlüsselte Programme. Sind alle Programme verschlüsselt, zeigt das DVB-Fenster den Grund für die fehlende Wiedergabe an.

## 2.2.10.7 – DVB-Diagnose

- **Diagnose aufzeichnen** speichert beim RSPduo zwei Sekunden I/Q-Rohdaten, Decoderparameter und Fehlerstatistiken als lokale ZIP-Datei. Die Aufnahme funktioniert auch ohne Bild und Ton.
- Die Diagnose unterscheidet Fehler der DVB-T2-Fehlerkorrektur von ungültigen Basisband-Headern und erfasst USB-Lücken und Rückstau.

## 2.2.10.6 – Automatischer DVB-Empfang und DVB-T2 bei Mehrwegeempfang

- DVB-T und DVB-T2 werden bei Suche und Empfang immer automatisch erkannt. Die manuelle Auswahl entfällt, auch bei älteren gespeicherten Einstellungen.
- Bei 32K, PP4 und Schutzintervall 1/16 nutzt der Decoder bei Bedarf die dichter verteilten P2-Piloten zur Entzerrung von Echos. Die LDPC-Fehlerkorrektur verarbeitet Nutzdaten schneller.
- Neue Tests prüfen den Weg vom synthetischen 32K-Signal mit 64-QAM und Coderate 2/3 bis zu Bild und Ton, auch mit verzögertem Zweitsignal.

## 2.2.10.5 – DVB-Kanalsuche und Standardwahl

- Im DVB-Fenster stehen **Automatisch**, **DVB-T** und **DVB-T2** zur Wahl. Die Einstellung gilt für Suchlauf und Empfang und wird gespeichert.
- Der Suchlauf erkennt Kanäle anhand der DVB-Signalisierung. Er wartet höchstens 1,6 Sekunden pro Kanal einschließlich Abstimmung. Die Trefferliste zeigt den erkannten Standard.
- Bei Datenlücken und Rückstau synchronisiert sich der Empfänger neu. Die Kanalauswahl bleibt dabei erhalten. Einzelne Decoderfehler beenden nicht mehr den gesamten Suchlauf.

## 2.2.10.4 – Experimenteller DVB-T2-Empfang

- Die Betriebsart **DVB** erkennt DVB-T und DVB-T2 automatisch. Die Kanalsuche prüft die UHF-Kanäle 21–48 mit dem RSPduo bei 8 MS/s.
- DVB-T2 Base mit 8K, 16K und 32K, Pilotmuster, PLP-Auswahl und lokaler LDPC-/BCH-Fehlerkorrektur. Unterstützte Profile und Grenzen sind in der Anleitung beschrieben.
- HEVC Main und Main 10 werden dem Browser über WebCodecs übergeben. AAC-LATM wird für Programme mit einer Audioschicht unterstützt. Verschlüsselte Programme bleiben gesperrt.
- Regressionstests prüfen die Dekodierung vom synthetischen I/Q-Signal bis zu den Transportpaketen und zum Bild. Der Antennenempfang ist noch ungeprüft.

## 2.2.10.2 – Experimenteller DVB-T-Empfang

- Die neue Betriebsart **DVB** (Taste **V**) öffnet unter DAB die Programmwahl und ein eigenes Videofenster. Ein Doppelklick auf das Bild schaltet das Vollbild um.
- Die Kanalsuche prüft die UHF-Kanäle 21–48. Die Senderliste zeigt erkannte TV-Programme, Favoriten speichern die Programm-ID.
- Der lokale Decoder verarbeitet DVB-T der ersten Generation mit 8 MHz Kanalbreite. Für den RSPduo stellt OpenSDR 8 MS/s ein. DVB-T2 HD und verschlüsselte Programme werden nicht unterstützt.
- Die Quelle **Testsignal** enthält auf Kanal 21 zwei Programme zum Prüfen der Anzeige ohne Empfangsgerät.

## 2.2.10.1 – Lesbarkeit der Radioskala

- Band und Bandbelegung haben wieder einen deckenden Hintergrund. Die Senderrahmen bleiben transparent.

## 2.2.10 – Interaktive Radioskala und Umkreissuche

- Unter **Einstellungen → Radioskala** lassen sich Sender, Kanäle, Betriebsarten und Bandgrenzen direkt im Signal-Wasserfall anzeigen. Ein Klick auf den Namen oder Rahmen stellt Frequenz und Betriebsart ein. Die Einträge zeigen mögliche Belegungen, auch für CB, Amateurfunk, DAB, DVB-T2, Flugfunk und Schifffahrt. DVB-T2 wird nicht dekodiert.
- Die europäischen Senderlisten berücksichtigen bei automatischer Länderwahl den Maidenhead-Locator oder die Browsersprache. Ein Umkreis begrenzt UKW und Flugfunk in Skala und Senderliste auf bekannte Standorte. Die Abdeckung variiert regional.
- Beim Zoomen passt sich die FFT-Auflösung von 1024 bis 16384 Punkten an. Sie bleibt manuell wählbar. Bei einem Wechsel der Abtastrate bleibt der Verlauf von Spektrum und Wasserfall erhalten.
- Die Tasten W, U, L, A, N, C und D wählen WFM, USB, LSB, AM, NFM, CW und DAB. Ein erneuter Klick auf einen aktiven Filterfavoriten schaltet ihn aus.
- Programm und Webseite sind zusätzlich auf Spanisch, Niederländisch, Polnisch und Portugiesisch verfügbar.

## 2.2.9.9 – Umkreissuche und Betriebsarten per Tastatur

- W, U, L, A, N, C und D wählen WFM, USB, LSB, AM, NFM, CW und DAB.
- Die Radioskala dunkelt den Hintergrund ab. Die Innenseiten der Rahmen bleiben transparent.
- Senderliste und Skala fassen bekannte Kurz- und Langnamen desselben Programms am selben Standort und auf derselben Frequenz zusammen. Empfangene Namen erscheinen nur einmal.
- Unter dem Locator begrenzt ein optionaler Radius in Kilometern die UKW- und Flugfunkeinträge auf bekannte Standorte. Die automatische Länderwahl berücksichtigt dabei auch Nachbarländer.

## 2.2.9.8 – Locator und europäische Senderlisten

- Einstellungen → Locator wählt in der automatischen Länderwahl alle Länder im Maidenhead-Feld. Ein leeres Feld verwendet die Browsersprache. Senderliste und Radioskala nutzen dieselben Ortsdaten.
- Die Skala erhält die Helligkeit des Wasserfalls. Ein Rechtsklick auf Sender oder Rahmen bleibt ohne Wirkung, daneben öffnet er das Menü mit Zoom und Auflösung.
- Bereits aufgeführte Sendernamen werden durch Favoriten nicht wiederholt. Die Zielfrequenz steht mit Abstand unter der bei Bedarf scrollbaren Liste.
- Weitere UKW- und Flugfunkdaten sowie beobachtete DAB- und DVB-Programmnamen ergänzen die Kanalraster. Die Abdeckung variiert je Land und Dienst. Details stehen in [BANDPLAN.md](BANDPLAN.md).

## 2.2.9.7 – HF-Auflösung, europäische Radioskala und Sprachen

- Beim Zoomen passen sich die FFT-Punkte im Signalspektrum an. Bei 1×, 2×, 4×, 8×, 16× und 32× sind es 1024, 2048, 4096, 4096, 8192 und 16384. Manuelle Einstellungen gelten bis zur nächsten Zoomänderung.
- Beim Wechsel der Abtastrate bleiben Spektrum und Wasserfall frequenzrichtig sichtbar. Neue Randbereiche füllen sich erst mit neuen Messwerten.
- Die Radioskala und die Senderliste verwenden die Browserregion oder ein manuell gewähltes Land. 57 weitere europäische Länder und Gebiete ergänzen das deutsche Skalenpaket.
- Spanisch, Niederländisch, Polnisch und Portugiesisch ergänzen die bisherigen vier Sprachen in Anwendung und Projektwebseite.

## 2.2.9.6 – Senderbeschriftungen und HF-Zoom

- Bei nicht gewählten Sendern hebt die Maus Name, Verbindungslinie und Rahmen gemeinsam hervor. Auch die Senderliste reagiert auf den Mauszeiger.
- Die Radioskala vergleicht mehrere Anordnungen der Namen und bevorzugt die Reihenfolge mit möglichst wenigen verdeckten Verbindungslinien.
- Das 2D-Spektrum und der Signal-Wasserfall behalten die Pegel über die gesamte empfangene Bandbreite. Nach dem Herauszoomen sind die zuvor ausgeblendeten Frequenzen sofort wieder sichtbar, auch bei gestopptem Empfang. Schmale Träger bleiben beim Verkleinern der Darstellung erkennbar.

## 2.2.9.5 – Senderliste und Radioskala

- Gleich hohe Signal- und Bandrahmen, gestaffelte Namen und Kanalnummern. Über einem Namen oder Rahmen zeigt das Erklärungsfenster die Zielfrequenz und die zugehörige Betriebsart.
- Bandwahl und Skala verwenden dieselben Bandgrenzen, einschließlich der BOS-Bereiche und des gesamten DAB-Kanalrasters bis 13F.
- Die Senderliste ergänzt EiBi und OnAir um lokale Sender, Flugplätze, Schleusen, Kanalraster und Favoriten. Die Suche funktioniert bei ausgeschalteter Skala. Beim Scrollen folgen weitere Treffer.

## 2.2.9.4 – CB, DVB-T2 und gemeinsame Signalrahmen

- CB-Kanäle 1–80 und DVB-T2-Kanäle 21–48 ergänzen das deutsche Profil. Bei DVB-T2 stellt ein Klick die Kanalmitte ein.
- Band, Betriebsart und Leerzeile behalten feste Plätze. Nur überlappende Frequenzbereiche werden gestapelt. Auch bei dichtem Kanalraster bleiben die einzelnen Rahmen anklickbar.
- Sender auf derselben Frequenz teilen sich einen Rahmen. Ihre Namen stehen auf der Skala durch Kommas getrennt und im Erklärungsfenster untereinander. Dort steht „Kanal“ ausgeschrieben. Die üblichen Messwerte bleiben außerhalb der Rahmen und Namen sichtbar.

## 2.2.9.3 – Direkt über die Radioskala abstimmen

- Ein Klick auf Signalrahmen oder Sendernamen stellt die genaue Frequenz und Betriebsart ein. Bei FT8 wählt OpenSDR die USB-Abstimmfrequenz. Ziehen verschiebt weiterhin den Ausschnitt.
- Die Beschriftungen stehen über den Rahmen und verwenden die Schriftgröße der Favoriten. Die Signalrahmen sind so hoch wie die Bandbeschreibung. Überlappende Belegungen stehen je nach Platz in bis zu drei Zeilen übereinander.

## 2.2.9.2 – Radioskala im Signal-Wasserfall

- Unter **Einstellungen → Radioskala** lässt sich die mitlaufende Skala ein- und ausblenden. Die Einstellung und der eigene Suchtext unter **Bandwahl** bleiben gespeichert.
- Goldene Rahmen markieren mögliche Sender und Kanäle. Bandgrenzen und ausgewählte Betriebsarten wie CW, SSB und FT8 folgen der Frequenzachse. Favoriten und empfangene RDS- oder DAB-Namen haben Vorrang.
- Das deutsche Zusatzpaket enthält UKW-Sender, Flugplätze und Schleusen. Die Skala berücksichtigt außerdem UTC-Sendezeiten, BOS-Kanalblöcke und See- und Binnenfunk. [Abdeckung und Quellen](BANDPLAN.md)

## 2.2.9.1 – Filterfavoriten ein- und ausschalten

- Über festen Filterfavoriten erscheint der normale Mauszeiger. Die Greifhand kennzeichnet selbst angelegte, verschiebbare Favoriten.
- Ein erneuter Klick auf einen aktiven Filterfavoriten schaltet den Audiofilter aus. Die Kurve bleibt erhalten. Der nächste Klick aktiviert den Filter wieder.

## 2.2.9 — 15. Dezember 2026

### KiwiSDR direkt im Browser

- Der Browser fragt den Status direkt beim KiwiSDR ab und empfängt Audio und Wasserfall über WebSockets. Der Vermittlungsdienst aus 2.2.8 entfällt. Statisches Hosting genügt.
- Die Auswahl prüft bis zu zwölf Empfänger gleichzeitig, je Listeneintrag höchstens drei Sekunden. Für eine eigene Adresse gelten zehn Sekunden. Die Prüfung belegt keinen Empfangsplatz.
- **HTTP-Zugriff prüfen** (gelb) weist auf einen nicht lesbaren Status hin. **Zugriff blockiert** (rot) kennzeichnet eine gemeldete Sperre. Die Anleitung für Chrome auf Mac und Windows bietet die Adresse der Website-Einstellungen zum Kopieren an. **Webseite neu laden** prüft anschließend dieselbe Auswahl erneut.
- Alternativ lässt sich **OpenSDR-Kiwi.html** direkt in der Auswahl herunterladen und lokal in Chrome öffnen. Der Empfang erfordert Internetzugang. HTTP bleibt unverschlüsselt.
- OpenSDR bevorzugt Kanäle mit Wasserfall. Nach fünf Sekunden ohne Spektrumsdaten fordert es den Datenstrom erneut an. Bricht die Wasserfallverbindung bei laufendem Ton ab, versucht OpenSDR einmal, sie wiederherzustellen. Reine Audiokanäle bleiben nutzbar.

### Bedienung

- Gespeicherte KiwiSDR sind unter **Einstellungen** nach Anzeigename sortiert. Nummern folgen der Zahlenfolge, etwa **DE Berlin 2** vor **DE Berlin 10**.
- Die Projektlinks stehen in einem festen Fenster am Schriftzug **OpenSDR** in der Kopfzeile. Das Logo öffnet die Startseite der aktuellen Domain.
- Abschaltbare Erklärungsfenster ersetzen die übrigen Kurzinfos. Die Projektwebseite erklärt den direkten Empfang auf Deutsch, Englisch, Französisch und Italienisch.

[KiwiSDR einrichten](../docs/kiwisdr.md) · [Installation](INSTALLATION.md)

## 2.2.8.8 – KiwiSDR-Auswahl neu laden und gespeicherte Empfänger sortieren

- Der Button **Webseite neu laden** beendet den laufenden Empfang und lädt OpenSDR im selben Tab neu. Die KiwiSDR-Auswahl öffnet sich anschließend automatisch und prüft die gewählte Region oder die zuletzt geprüfte eigene Adresse erneut.
- Unter **Einstellungen** stehen gespeicherte KiwiSDR alphabetisch nach Anzeigename. Nummerierte Einträge folgen der Zahlenfolge, etwa Berlin 2 vor Berlin 10.

## 2.2.8.7 – Erklärung zum HTTP-Zugriff auf KiwiSDR

- Das Erklärungsfenster beschreibt die mögliche Browsersperre kürzer und nennt die aktuelle Domain für die Ausnahme. Die Anleitung für Mac und Windows bleibt erhalten.

## 2.2.8.6 – Chrome-Einstellungen für KiwiSDR

- Bei einer möglichen Browsersperre kopiert ein Button die Adresse der Chrome-Einstellungen für die aktuell geöffnete OpenSDR-Website. Die Anleitung zeigt die Tastenkürzel für Mac und Windows.
- Falls das Kopieren fehlschlägt, zeigt die Anleitung den Weg über das Reglersymbol neben der Adresse.

## 2.2.8.5 – Projektlinks in der Kopfzeile

- Über dem Schriftzug **OpenSDR** öffnet sich ein feststehendes Fenster mit den bisherigen Links aus der Fußzeile. Die Links sind auch per Klick, Tastatur und Touch erreichbar.
- Das Logo öffnet die Startseite der aktuellen Domain im selben Tab. Die bisherige Fußzeile entfällt und gibt mehr Platz für die Empfangsfenster frei.

## 2.2.8.4 – KiwiSDR mit bevorzugter Spektrumsanzeige

- OpenSDR fordert zuerst einen Kanal mit Wasserfall an. Fehlt dieser, kann der Ton trotzdem starten.
- Nach fünf Sekunden ohne passende Spektrumsdaten fordert OpenSDR den Wasserfall erneut an. Bei einem Verbindungsabbruch versucht es einmal, den Wasserfall in derselben Sitzung wieder zu verbinden.
- Eine Meldung im Frequenzspektrum zeigt den erneuten Versuch oder das fehlende Spektrum an. Sobald wieder Daten eintreffen, verschwindet die Meldung.

## 2.2.8.3 – Schnellere KiwiSDR-Auswahl und einheitliche Erklärungen

- Die kompakte Auswahl aus 2.2.8 zeigt wieder standardmäßig verfügbare Empfänger. Der Browser prüft direkt bis zu zwölf Empfänger gleichzeitig. Eine Listenanfrage wartet höchstens drei Sekunden, eine manuelle Prüfung bis zu zehn Sekunden. Die Anzeige bündelt Änderungen.
- Bei Zugriffsproblemen öffnet ein farbiger Button in der Kopfzeile eine Anleitung. Gelb bedeutet, dass der HTTP-Status nicht lesbar ist. Rot kennzeichnet eine gemeldete Sicherheitssperre. Der Download der lokalen HTML-Datei steht unten im Auswahlfenster.
- Die letzten nativen Kurzinfos sind durch abschaltbare Erklärungsfenster ersetzt. Gespeicherte Quellen zeigen nur eine Erklärung.

## 2.2.8.2 – HTTP-KiwiSDR auf der HTTPS-Webseite

- OpenSDR überlässt die Entscheidung über HTTP und unverschlüsselte WebSockets dem Browser. Das gilt für die Liste, eigene Adressen und gespeicherte Empfänger. Ein freier Platz und die Freigabe für externe Programme bleiben Voraussetzung.
- Scheitert der HTTP-Abruf ohne Antwort, bleibt der Link zur Originalseite in der ungefilterten Liste sichtbar. Die lokale HTML-Datei steht weiterhin zur Verfügung.
- Die Startdatei ruft Programmcode und Stylesheet mit der Versionsnummer ab, damit ein Update die passenden Dateien lädt.

## 2.2.8.1 – KiwiSDR direkt aus dem Browser

- Der Browser fragt den Status direkt beim KiwiSDR ab und öffnet die beiden WebSockets für Audio und Wasserfall. Die Laufzeit wird am eigenen Anschluss gemessen. OpenSDR benötigt dafür keinen Vermittlungsdienst.
- Auf der HTTPS-Webseite lassen sich HTTPS-Empfänger mit sicheren WebSockets direkt nutzen. Für unverschlüsselte HTTP-Empfänger gibt es eine lokale HTML-Datei zum Herunterladen und einen Link zur jeweiligen Originaloberfläche. Browser und Empfänger müssen die Direktverbindung zulassen.
- Die Auswahl, die Hinweise zum Datenschutz und die Webseite erklären die beiden Zugangswege auf Deutsch, Englisch, Französisch und Italienisch.

## 2.2.8 — 14. Dezember 2026

- **KiwiSDR** ermöglicht Kurzwellenempfang über öffentliche Empfänger im Internet. Unter **Einstellungen → Quelle → KiwiSDR…** nach Kontinent, Land und Ort filtern oder eine eigene Adresse prüfen. Die sortierbare Liste zeigt freie Plätze, Frequenzbereiche, Verfügbarkeit und farbige Laufzeiten der Statusabfragen. Die Prüfung belegt keine Empfangsplätze.
- **Gespeicherte Quellen** lassen sich mit **+** benennen und starten, per Klick wieder verbinden, per Rechtsklick umbenennen und mit **−** entfernen. Die Einstellungssicherung enthält die Verbindungen und die Regionsauswahl.
- **Empfang** in AM, USB, LSB, CW und NFM mit Audiofiltern und, sofern verfügbar, Wasserfall und 2D-/3D-Spektrum. Frequenz und Betriebsart gelangen über das Relay zum ausgewählten KiwiSDR. Der lokale Startserver enthält das Relay. Für HTTPS ist eine [Weiterleitung einschließlich WebSockets](../docs/kiwisdr.md) erforderlich.
- **SSB Weit** ergänzt die Filterfavoriten um einen Durchlassbereich von 200–3000 Hz bei 48 dB/Oktave. Insgesamt stehen 15 feste Vorgaben zur Verfügung. Der Audiofilter lässt Betriebsart und Empfangsbandbreite unverändert.
- **Projektwebseite** mit KiwiSDR-Anleitung und Originalaufnahme der Empfängerauswahl in der deutschen Oberfläche. Alle Beschreibungen stehen in vier Sprachen bereit.

## 2.2.7.16 – Feste KiwiSDR-Fenstergröße beim Öffnen

- Das KiwiSDR-Fenster öffnet sofort in seiner kompakten Maximalhöhe und behält diese beim Laden, Filtern und Prüfen der Verbindungen. Die Liste nutzt den verfügbaren Innenraum und scrollt; die Verzeichnislinks bleiben unten.

## 2.2.7.15 – KiwiSDR-Darstellung und Fußzeile

- Die KiwiSDR-Auswahl verwendet wieder die vorherige Größenbegrenzung statt der gesamten Browserhöhe. Der Listenbereich ist auf 48 % der Browserhöhe begrenzt, auf schmalen Bildschirmen auf 42 %.
- Die Laufzeit wird bis 100 ms grün und ab 1.000 ms rot dargestellt, dazwischen mit fließendem Übergang über Gelb. Fehlende Messwerte bleiben neutral.
- Der Einleitungstext mit den Links zu Web RTL-SDR und Signals entfällt aus der Programmfußzeile.

## 2.2.7.14 – KiwiSDR-Laufzeiten und Quellenbenennung

- Neue numerisch sortierbare Spalte „Laufzeit“ in Millisekunden. Gemessen wird die Statusabfrage vom Relay zum Empfänger; der Statuscache erhält die letzte Messung. Fehlende Messwerte stehen in beiden Sortierrichtungen am Ende.
- Neue Quellen erhalten als Namensvorschlag ISO-Ländercode und bereinigten Ort, bei Namensgleichheit eine laufende Nummer ab 2. Die Grenze von 20 sichtbaren Zeichen bleibt inklusive Nummer erhalten; der Name kann im Dialog geändert werden. Ohne bekannte Region wird „??“, ohne Ort der Hostname verwendet.
- Beim Löschen einer gespeicherten KiwiSDR-Quelle bleibt das Einstellungsmenü offen, auch wenn dabei der aktive Empfang beendet wird.
- Weitere landessprachliche Ländernamen werden aus Ortsangaben entfernt. Reine Ländernamen entfallen aus der Ortsauswahl, auch bei „Land: Alle“; die Empfänger bleiben vorhanden.
- Das KiwiSDR-Fenster nutzt stets die maximale Browserhöhe mit kleinem Rand. Die Liste füllt den verbleibenden Platz und scrollt innerhalb des Fensters.

## 2.2.7.13 – Ortsnamen und Verfügbarkeitsfilter

- Länderzusätze in der Ortsauswahl werden auch nach einem Leerzeichen entfernt, beispielsweise „Berlin Germany“ → „Berlin“.
- Der standardmäßig aktive Schalter „Verfügbar“ ersetzt „Alle anzeigen“ und filtert auch die Ortsauswahl. Orte ohne verfügbare Empfänger entfallen; eine dadurch ungültige Ortsauswahl wird auf „Alle“ zurückgesetzt. Gespeicherte Orte bleiben während ihrer Prüfung erhalten.
- Nicht erreichbare Empfänger werden als Ergebnis der Statusabfrage mit HTTP 200 gemeldet. Die Browserkonsole enthält dafür nur die Diagnosewarnung mit URL, Port und aufgelösten IP-Adressen; die zusätzliche rote HTTP-502-Meldung entfällt. Alte Relay-Antworten bleiben kompatibel.

## 2.2.7.12 – Kürzere Ortsnamen bei ausgewähltem Land

- In der Ortsauswahl entfällt ein eindeutig abgetrennter, passender Länderzusatz, beispielsweise „Berlin, Germany“ → „Berlin“. Unterstützt werden die Ländernamen aller angebotenen Länder in Deutsch, Englisch, Französisch und Italienisch sowie die wahrscheinliche Landessprache und verbreitete Kurzformen.
- Bei „Land: Alle“ bleiben Länderzusätze sichtbar. Eigenständige Orts-/Regionsnamen und unklare Angaben werden beibehalten. Gleich benannte Orte werden nach der Kürzung zusammengefasst; gespeicherte Originalangaben filtern weiterhin korrekt.

## 2.2.7.11 – Ortsauswahl für KiwiSDR

- Zusätzlich zu Kontinent und Land filtert „Ort“ nach den Standortangaben der geladenen Verbindungen. Gleiche Angaben werden unabhängig von Groß-/Kleinschreibung und mehrfachen Leerzeichen zusammengefasst und alphabetisch sortiert. „Alle“ zeigt auch Empfänger ohne Ortsangabe.
- Die Ortsauswahl wird mit den Einstellungen gespeichert und gesichert. Beim Länder- oder Kontinentwechsel wird sie zurückgesetzt; ein Ortswechsel bricht ausstehende Prüfungen ab und prüft die neue Auswahl.

## 2.2.7.10 – KiwiSDR-DNS-Diagnose

- Fehlermeldungen in der Browserkonsole zeigen zusätzlich alle aufgelösten IPv4-/IPv6-Adressen. Die Details enthalten den aufgelösten Host, den Zielport und die konkret gesperrten IP-Adressen.
- DNS-Diagnosen bleiben bei Verbindungsfehlern, Weiterleitungen und fehlgeschlagenen WebSocket-Upgrades erhalten. Es erfolgt keine zusätzliche DNS-Abfrage; private Ziele bleiben gesperrt.

## 2.2.7.9 – Durchgehende KiwiSDR-Liste und Verbindungsdiagnose

- KiwiSDR-Auswahl ohne Seitenbegrenzung. Name/Standort, Host/Port, Frequenzbereich, freie Plätze und Status sind jeweils auf- und absteigend sortierbar. Bestehende Tabellenzeilen bleiben bei Statusänderungen erhalten.
- Gespeicherte KiwiSDR-Namen und Namensdialoge unterstützen 20 Zeichen. Das Einstellungsmenü bleibt bei Größenänderungen und längeren Namen innerhalb des sichtbaren Browserfensters.
- HTTP- und WebSocket-Verbindungen folgen bis zu fünf geprüften Weiterleitungen. Fehlende Kiwi-Proxyziele, Schleifen und fehlende Weiterleitungsadressen erhalten eindeutige Diagnosecodes. Private IP-Adressen bleiben gesperrt.
- Das WebSocket-Relay erkennt Schließrahmen auch über Paketgrenzen und leitet danach keine weiteren Frames derselben Gegenstelle weiter.

## 2.2.7.8 – KiwiSDR-Auswahl und Namen

- Kontinent und Land (mit „Alle“) werden gespeichert und in Einstellungssicherungen übernommen. Ohne gespeicherte Auswahl wird die Browserregion verwendet.
- Alle Empfänger der geografischen Auswahl werden bei geöffnetem Suchfenster geprüft. Schließen oder Regionswechsel bricht ausstehende Prüfungen ab; höchstens drei Anfragen laufen parallel.
- Kompakte Eingabefelder, Statuszähler rechts neben Kontinent/Land und Verzeichnislinks am unteren Fensterrand. Hinweistext und „Weitere 20 suchen“ entfallen.
- „KiwiSDR...“ und eigene Erklärungen im Quellenmenü; Auswahlpfeil rechts. Beim Hinzufügen erscheint ein Namensdialog mit höchstens acht Zeichen.
- Rechtsklick auf gespeicherte KiwiSDR-Verbindungen oder Filterfavoriten öffnet den Namensdialog. Laufender Empfang und Filterwerte bleiben beim Umbenennen erhalten.

## 2.2.7.3 – KiwiSDR-WebSocket-Handshake

- Der Vermittlungsdienst bestätigt WebSocket-Upgrades ausdrücklich mit HTTP/1.1. Der vollständige HTTP-Handshake wird zusätzlich ohne Netzwerkzugriff geprüft.


## 2.2.7.2 – KiwiSDR

- Öffentliche KiwiSDR-Empfänger unter Einstellungen → Quelle mit Suche, Statusprüfung und manueller Adresse.
- Plus speichert eine Verbindung und startet den Empfang; Minus entfernt die ausgewählte Verbindung. Quellen bleiben auch in Einstellungssicherungen erhalten.
- AM, USB, LSB, CW und NFM mit Audio, 2D-/3D-Spektrum und Wasserfall; Statusabfragen belegen keine Empfangsplätze.
- Vermittlungsdienst im lokalen Python-Server für öffentliche HTTP-Empfänger; Einrichtung für HTTPS in `../docs/kiwisdr.md`.
- Betreiberfreigaben, Verbindungsabbrüche und belegte Kanäle werden berücksichtigt.


## 2.2.7.1 · Zwischenstand

- **Webseite:** Vollständige Aufnahme des 3D-Spektrums aus Release 2.2.7 ersetzt den abgeschnittenen Screenshot; Bildformat und Abmessungen stimmen mit der Aufnahme überein.

## 2.2.7 — 12. Dezember 2026

OpenSDR 2.2.7 ergänzt 3D-Spektren, schnellere Verarbeitung, SDRplay-RSPduo-Unterstützung und ein durchgängiges Hilfesystem.

- **3D-Signal- und Audiospektrum:** Räumlicher Verlauf von Frequenz, Pegel und Zeit; umschaltbar zwischen 2D und 3D. Einstellbarer Fluchtpunkt, sieben Farbpaletten, Glättung und FFT-Auflösungen von 1.024 bis 16.384 Punkten. Messwerte erscheinen an der Mausposition. Empfangspausen erhalten die Historie.
- **Geschwindigkeitsverbesserungen:** Bis zu **80 % weniger Rechenzeit bei steilen Audiofiltern** gegenüber 2.2.6; bei UKW-Demodulation rund **15 % weniger bei Mono** und **13 % bei Stereo** im lokalen Vergleich. Die Zeichenzielrate steigt von etwa 12 auf bis zu 30 Läufe/s (**150 % mehr**), die 3D-Historie auf bis zu 20 neue Profile/s. DSP- und WebGL-Worker, eine gemeinsame Stereo-FFT und wiederverwendbare Puffer entlasten die Oberfläche. Die Angaben betreffen konkrete Rechenwege bzw. Zielraten, nicht die Gesamt-CPU-Last. [Messwerte, Rohdaten und Verfahren](PERFORMANCE.md).
- **SDRplay RSPduo:** Experimenteller direkter Empfang über WebUSB und OpenRSP zusätzlich zu RTL-SDR. Gemeinsame USB-Geräteauswahl beim Empfangsstart, automatisch passende Empfängerregler und Gerätewechsel während des Empfangs. Tuner 1/2, SMA/Hi-Z, LNA, ZF-AGC/manuelle Verstärkungsreduktion, Sperrfilter und Bias-Tee; bis zu 10 MS/s, Hardwarefilter bis 8 MHz. Ein Tuner gleichzeitig; andere SDRplay-Modelle sind noch nicht unterstützt. [Einrichtung und Grenzen](RSP.md).
- **USB-Stabilität:** Geordnetes Stoppen und Auslesen von Restdaten beim Tunerwechsel, begrenzte Wiederholungen und automatische Wiederherstellung bei geeigneten Transferfehlern. Paketlücken und Pufferprobleme stehen mit Empfangseinstellungen in der Browserkonsole.
- **Hilfesystem:** Einheitliche Erklärungsfenster für Empfänger, Betriebsarten, Filter, Favoriten, Sender und Einstellungen. Die Hilfe folgt dem Mauszeiger, berücksichtigt deaktivierte Felder und Tastaturbedienung und ist global abschaltbar. Neutrale Texte ohne direkte Anrede in Deutsch, Englisch, Französisch und Italienisch.
- **Laufband:** Neue RDS-, DLS-, TMC- und TPEG-Texte laufen in der Kopfzeile durch; identische Texte erscheinen pro Seitenaufruf nur einmal. Geschwindigkeit und fortlaufende Anzeige bleiben bei neu eintreffenden Meldungen erhalten. Globaler, gespeicherter Ein/Aus-Schalter.
- **Bedienung und Pegel:** Überarbeitete dBFS-Anzeigen, gespeicherte Höhenaufteilung, zuverlässigeres Ziehen von Fenstern, Achsen und Trennern. Fokussierte Bedienelemente erhalten keine grünen Rahmen. Leertaste über Fenstertiteln klappt auf/zu, M schaltet stumm.
- **Fehler und Diagnose:** Eigenes Fehlerfenster mit Kopierfunktion, zusätzliche Konsolenmeldungen für Empfang, Audio, Decoder, Grafik und unbehandelte JavaScript-Fehler. Wiederholungen werden begrenzt zusammengefasst. Optionale Performance-Messungen bleiben lokal; DAB-Diagnosezähler bleiben beim Programmwechsel erhalten.
- **Webseite:** Vorstellung der Neuerungen und nachvollziehbare Leistungsangaben in vier Sprachen. Original-Screenshot des 3D-Spektrums mit ausdrücklich gekennzeichnetem FM-Testsignal.

RSPduo und DAB/DAB+ bleiben experimentell. Ein erster echter RSPduo-Empfang ist bestätigt; Tests mit simulierten USB-Fehlern ersetzen keine vollständige Prüfung aller Geräte, Einstellungen und Betriebssysteme. USB benötigt Chrome/Edge mit HTTPS oder localhost. Die zusätzlichen CW-/RTTY-/Bilddecoder und entfernten WebSDR-Empfänger bleiben geplant.

Der Stand ist als Release **v2.2.7** freigegeben.

## 2.2.6.48 · Zwischenstand

- **Fokusdarstellung:** Auch die gewählte Frequenzziffer bleibt ohne grünen Rahmen oder Unterstreichung; die freie Eingabe nutzt einen neutralen Rand.
- **Fehlerdiagnose:** Unbehandelte JavaScript-Fehler, Promise-Ablehnungen und spätere Dateiladefehler werden mit verfügbaren Fehlerdetails protokolliert.

## 2.2.6.47 · Zwischenstand

- **Fokusdarstellung:** Fokusrahmen und grüne Fokuslinien an Schaltern, Eingaben, Pegeln, Achsen, Filtergriffen und Höhentrennern entfernt.
- **Browserkonsole:** Fehlerfenster, Kopierfehler, Ladefehler und Workerfehler werden protokolliert. Ereignisse erhalten Zeitstempel und verfügbare Empfangsdaten. Die erste Meldung erscheint sofort, identische Wiederholungen werden in Fünf-Sekunden-Abständen zusammengefasst; der Speicherbedarf bleibt begrenzt.
- **Empfangsdiagnose:** USB-Transferstörungen, volle Rohpuffer, Paketlücken und automatische Wiederherstellung; Audio-Leerstand, knappe Puffer und Rückstau; wiederholt überschrittene DSP-Blockdauer, RDS-/DAB-Synchronisationsverluste und Wiederfang. DLS-Prüfsummenfehler, TPEG-Datenfehler, nicht unterstützte oder verschlüsselte Dienste und fehlende eindeutige TMC-Ortstabellen werden sichtbar. Grafikwechsel und Versionsprüfungsprobleme werden ebenfalls protokolliert.
- **Normalbetrieb:** Erstes Pufferfüllen, regulärer Empfangsstopp und geplante Decoder-Neustarts erzeugen keine Störungsmeldung. Detaillierte Performance-Messungen bleiben separat anforderbar.

## 2.2.6.46 · Zwischenstand

- **Neutrale Formulierungen:** Erklärungsfenster ohne direkte Anrede; entsprechende Übersetzungen sowie Grafik- und Kurzwellenhinweise angepasst. Die Schreibweise ist für künftige UI-Texte im Projekt festgehalten.

## 2.2.6.45 · Zwischenstand

- **Einheitliche Erklärungsfenster:** Die gesamte Empfänger-Einstellungszeile reagiert auf die Maus. Bisherige native Hinweise an Filtern, Favoriten, Sendern, Achsen und weiteren Bedienelementen verwenden dieselbe abschaltbare, mitwandernde Hilfe. Auch nachträglich erzeugte Elemente und modale Dialoge werden unterstützt.
- **Laufband und Empfänger:** Das Laufband erklärt seine Funktion statt alle Meldungen als Hinweis aufzulisten. RSPduo-Grenzen von 10 MS/s und 8 MHz Hardwarefilter stehen in der Hilfe zur Abtastrate. Dauerhafte USB-Statustexte entfallen; neue Paketlücken werden mit Anzahl und Empfangseinstellungen einmalig in der Browserkonsole protokolliert.
- **Filterfavoriten:** Kein grüner Fokusrahmen mehr um die Titelzeile.

## 2.2.6.44 · Zwischenstand

- **Erklärungsfenster:** Geöffnete Hilfe bleibt innerhalb der zugehörigen Einstellung sichtbar und folgt dem Mauszeiger. Globaler, gespeicherter Ein/Aus-Schalter direkt über Laufband; auch Sicherung, Wiederherstellung und Standardwerte berücksichtigen ihn.
- **Weitere Erklärungen:** Alle sieben Betriebsartbuttons erläutern Zweck und tatsächlich verfügbare Filterbandbreiten. TMC-Region, ITU-Region, Land, Bandgruppe, Bandsuche, Stumm und Einstellungen erhalten ebenfalls Hilfe in allen vier Sprachen.
- **Aufgeräumte Anzeige:** DAB-Moduswahlhinweis entfernt; Fenstertitelelemente zeigen keine grünen Fokusrahmen mehr.

## 2.2.6.43 · Zwischenstand

- **Erklärungen ohne Klick:** Info-Symbole entfernt. Kurzes Verweilen auf einer Empfängereinstellung öffnet den Erklärungstext ohne Überschrift am Mauszeiger; Bewegung schließt ihn, nach erneutem Verweilen erscheint er wieder. Auch deaktivierte Felder und die Tastaturbedienung werden unterstützt.
- **Hilfe im Einstellungsmenü:** Quelle, Laufband, Werbung Stumm, Laden, Sichern sowie beide Zurücksetzen-Befehle erhalten dieselbe Hilfe in allen vier Sprachen. Beim Klicken, Ziehen und Scrollen bleibt die Bedienung frei; die aktuelle Werbestumm-Zeit bleibt in der Erklärung erhalten.

## 2.2.6.42 · Zwischenstand

- **Maus und Tastatur:** Kreuzcursor in Signal-/Audiospektrum und Wasserfall; beim Signalziehen weiterhin eine greifende Hand. Fenstertitel zeigen beim linken Drücken sofort die greifende Hand und keine Bedienhinweise mehr. Leertaste über einem Titel klappt das Fenster auf/zu, M schaltet Stumm; Texteingaben und modale Dialoge bleiben ausgenommen.
- **Messfenster und 3D:** Zeitangabe im Wasserfall steht nach Frequenz und dBFS. Die 3D-Pegelskala nutzt die volle Höhe; Projektion und Messwertabfrage bleiben dazu passend, entfernte Spitzen bleiben innerhalb der Anzeige.
- **Empfängerhilfe:** Alle 23 sichtbaren Bedienelemente für RTL-SDR und RSPduo erhalten ein Info-Icon. Klick öffnet den Erklärungstext neben dem Mauszeiger; Mausbewegung schließt ihn. Die Texte stehen in Deutsch, Englisch, Französisch und Italienisch bereit.
- **Einstellungen:** Werbung Stumm als Ja/Nein-Schalter direkt unter Laufband. Der aktivierte grüne Laufbandrahmen bleibt auch ohne Meldung sichtbar; Animation und Geschwindigkeit bleiben unverändert.

## 2.2.6.41 · Zwischenstand

- **Grafikwarnung:** Beim Verwenden der 3D-Anzeige fehlendes WebGL, bekannte Software-Renderer, gemeldete Leistungseinschränkungen sowie fehlende Worker-Unterstützung und Grafikfehler unterscheiden. Ein eigenes Fenster im Stil der Fehlermeldung lässt sich mit **OK** oder **X** schließen; derselbe Grund erscheint pro Seitenaufruf nur einmal, auch bei zwei Spektren.
- **Diagnose:** `graphicsCapabilities` enthält den Status und, soweit vom Browser freigegeben, den Renderer beider 3D-Anzeigen. Verdeckte Treiberinformationen werden nicht als fehlende Hardwarebeschleunigung gewertet. Die Prüfung verwendet den tatsächlichen Grafikkontext und erzeugt keine zusätzlichen Testkontexte.

## 2.2.6.40 · Zwischenstand

- **Audioanzeige:** Audioanalyse in 20-ms-Abschnitten passend zur Wiedergabe statt beim Eintreffen kompletter Decoderblöcke. DAB-Blöcke von 120 ms liefern dadurch mehrere echte Spektren; Audio-3D kann seinen Zieltakt von 20 neuen Profilen pro Sekunde erreichen. Pegel, 2D-Spektrum und Wasserfall verwenden dieselbe Analyse.
- **Wiedergabe:** Startzeiten und PCM des Audiostroms bleiben unverändert. Die Anzeige folgt dem Hardware-Ausgabezeitstempel, ersatzweise der Audiouhr mit gemeldeter Latenz. Stop, Unterlauf und Betriebsartwechsel verwerfen alte Analysedaten; die Warteschlange bleibt auch bei Hintergrundtabs begrenzt.
- **Diagnose:** `Audioanalyse-Abstand zur Wiedergabe` misst die Zeit zwischen dem zuletzt analysierten Sample und der aktuellen Ausgabeposition. Bestehende Audio-Block-/Clipping-Messungen zählen weiterhin die vollständigen Decoderblöcke.

## 2.2.6.39 · Zwischenstand

- **UKW-Demodulation:** Vorhandenen FFT-Kanalfilter der Signals-Bibliothek verwenden, mit unverändertem Filterkern. Vergleichstests prüfen FM-Multiplex, Mono/Stereo, Pegel und 50/75-µs-Deemphasis; zusätzliche feste Verzögerung rund 1,08 ms. Ein reproduzierbarer Benchmark vergleicht den bisherigen und neuen Rechenweg.
- **RDS/TMC:** Separate TMC-Teilzeit im Performance-Bericht. Der bereits mit SIMD arbeitende RDS-Kanalfilter bleibt nach Vergleich mit langsameren Alternativen erhalten.
- **DAB/DLS/TPEG:** Eigene Messwerte für Worker, OFDM/Kanaldecoder, Codec/Nachbereitung, DLS und TPEG sowie Audioaufbereitung und Anzeige auf dem Hauptthread. Warteschlange, Synchronisationsverluste und Audiofehler werden mitgemessen. Veraltete Antworten nach Messungs-/Senderwechsel fließen nicht in neue Messungen ein.

## 2.2.6.38 · Zwischenstand

- **RDS:** Wiederverwendbare Mischpuffer sparen Speicherzuweisungen je IQ-Block. Basisbandsamples und dekodierte Meldungen werden gegen den bisherigen Rechenweg geprüft; Audiofilter und Wiedergabetaktung bleiben unverändert.
- **Performance-Diagnose:** RDS-Verarbeitung, Demodulation, Audiofilter und PCM-Kopie einzeln messen. Dazu kommen IQ-Wartezeit, offene DSP-Aufträge, Audiopuffer, Blockpegel und getrennte Zähler für Start, knappen/leeren Puffer, Rückstau und Pegel ab 0 dBFS.
- **RSP-Diagnose:** Rohpufferfüllung, IQ-Restpuffer, verworfene Bytes und Paketlücken im Messbericht. Audioeinstellungen und Browserlatenzen erleichtern Vergleiche. Messungen bleiben auf Anforderung begrenzt.

## 2.2.6.37 · Zwischenstand

- **Audioanzeige:** Beide Stereokanäle gemeinsam in einer komplexen FFT auswerten. Kanalgewichtung, Gegenphase, DC-Abzug und Auflösung bleiben erhalten. Frequenzraster und Achsenbeschriftung werden bei unveränderten Einstellungen wiederverwendet; das verdeckte 2D-Raster entfällt in 3D.
- **3D-Taktung:** Kleine Verspätungen nicht mehr aufaddieren. Die Historie folgt ihrem 20-Hz-Takt auch bei 30 Zeichenläufen pro Sekunde, ohne nach Pausen alte Bilder nachzuholen.
- **3D-Datenübertragung:** Nur neue Historienzeilen an die Grafik-Worker kopieren. Unveränderte Profile bleiben in einem begrenzten Worker-Cache; Zoom, Größenwechsel und Neustart erhalten weiterhin korrekte Messwerte.
- **Performance-Diagnose:** `graphics` zählt unterschiedliche tatsächlich angezeigte 3D-Bilder getrennt von `drawFps`. Antwortzeit und Laufzeit der Grafikaufträge werden während der Messung ergänzt.

## 2.2.6.36 · Zwischenstand

- **3D-Zeichnung:** Signal- und Audiospektrum zeichnen ihre Flächen und Konturen mit WebGL in getrennten Grafik-Workern. Der Hauptthread übernimmt fertige Bilder; pro Anzeige bleibt höchstens ein Zeichenauftrag offen. FFT-Auflösung, Historientiefe, Farben, Fluchtpunkt und Spitzenwerte bleiben erhalten.
- **Robustheit:** Ohne WebGL oder bei einem Grafikfehler wird automatisch die bisherige Canvas-Zeichnung verwendet. Veraltete Bilder werden nach Frequenz-, Zoom- oder Größenänderungen verworfen und Bildspeicher wird freigegeben. Messwerte beziehen sich auf das tatsächlich angezeigte 3D-Profil.
- **Performance-Diagnose:** `signalRenderer` und `audioRenderer` zeigen an, ob die jeweilige Ansicht über `webgl` oder `canvas2d` zeichnet.

## 2.2.6.35 · Zwischenstand

- **Spektrum und Wasserfall:** Fadenkreuz und Browser-Tooltip mit dem Hinweis auf die Diagrammeinstellungen entfernt. Das kleine Messwertefenster mit Frequenz, dBFS und Wasserfallzeit bleibt erhalten. Normaler Mauszeiger beim Darüberfahren; die Verschiebehand erscheint im Signalbereich bei gedrückter linker Maustaste.

## 2.2.6.34 · Zwischenstand

- **Fadenkreuz:** Signal- und Audiospektrum sowie beide Wasserfälle zeigen Frequenz und dBFS an der Mausposition; Wasserfälle zusätzlich die gespeicherte Zeilenzeit in UTC. Historische Pegel bleiben beim Vergrößern und Verschieben zugeordnet, auch die 3D-Perspektive wird berücksichtigt. Die Verschiebehand erscheint nur bei gedrückter linker Maustaste im Signalbereich.
- **Empfangsverarbeitung:** RDS, analoge Audio-Demodulation und Audiofilter in einen eigenen Worker ausgelagert, damit Spektrum, Wasserfall und Bedienung während der Verarbeitung weiterlaufen können. Die bisherigen Decoder und Filter bleiben erhalten.
- **Datenfluss:** Höchstens zwei IQ-Blöcke gleichzeitig in Verarbeitung; der nächste Leseauftrag folgt erst nach der DSP-Antwort. Senderwechsel, Betriebsartwechsel und Audiostopp verwerfen überholte Ergebnisse. Fehler und ausbleibende Worker-Antworten werden an die Empfangssteuerung weitergegeben.
- **Performance-Diagnose:** Separate Zeiten für Worker-Verarbeitung, Versand, Antwort und Audio-/RDS-Ausgabe auf dem Hauptthread. Die vorhandenen Konsolenbefehle bleiben gleich.

## 2.2.6.33 · Zwischenstand

- **3D-Spektrum:** Die Abstimmfrequenz bleibt als normale Rasterlinie hinter den Spektrumsflächen; die zusätzliche hervorgehobene Linie im Vordergrund entfällt.
- **Fluchtpunktgriff:** Höhe auf 13 Pixel reduziert, entsprechend der Breite des vertikalen Verschiebegriffs im Audiofilter.

## 2.2.6.32 · Zwischenstand

- **3D-Fluchtpunkt:** Kleiner verschiebbarer Griff auf einer dünnen Linie statt beschriftetem Schieberegler. Winkelfeld von −45° bis +45° direkt nach der Ansichtsauswahl in beiden Spektrummenüs, in 2D deaktiviert. Griff und Menü bleiben synchron, Doppelklick zentriert; gespeicherte Fluchtpunkte werden übernommen.
- **Performance-Diagnose:** `OpenSDRPerformance.start(10)` misst auf Anforderung zehn Sekunden lang Zeichenrate, Abstände und Laufzeiten für Signal/Wasserfall, Audioanzeige/FFT, Filter, Pegel und synchrone IQ-Verarbeitung. Unterstützte Browser liefern zusätzlich lange Hauptthread-Tasks und lange Browser-Frames. Ergebnis als Tabelle und JSON in der Konsole; Diagnose endet automatisch und bleibt ansonsten ausgeschaltet.

## 2.2.6.31 · Zwischenstand

- **Einstellungen:** Zusätzlicher Trennstrich zwischen Quelle und Laufband.
- **3D-Spektrum:** Schieber für den horizontalen Fluchtpunkt oberhalb von Signal- und Audiospektrum. Die vordere Frequenzachse, der Ursprung und die aktuelle Kurve bleiben fest; nur die Tiefe verschiebt sich. Getrennte gespeicherte Einstellungen, nur in 3D sichtbar, Doppelklick stellt die Mitte wieder her.

## 2.2.6.30 · Zwischenstand

- **Laufband:** Gespeicherter Ein/Aus-Schalter direkt unter „Quelle“ im Einstellungsmenü. Ausschalten entfernt Rahmen, Texte und Animation sofort; ausgeschaltete Meldungen werden später nicht gesammelt nachgereicht. „Signalquelle“ heißt jetzt „Quelle“.
- **Darstellung:** Gleichmäßiger Zeichentakt mit bis zu 30 Bildern/s statt bisher etwa 12. Der 3D-Verlauf verarbeitet bis zu 20 neue Profile/s und verwendet bereits verdichtete FFT-Profile wieder, einschließlich korrekter Aktualisierung bei Zoom, Größen- und Frequenzänderungen. Wasserfallzeilen werden über einen kleinen wiederverwendbaren Bildpuffer übertragen; Pegelsortierung verwendet einen festen numerischen Puffer. Farben, Konturen und Grundlinien-Ausnahme bleiben erhalten.

## 2.2.6.29 · Zwischenstand

- **3D-Spektrum:** Konturlinien pro Abtastung wiederhergestellt. Nur waagerechte Abschnitte auf der Grundlinie entfallen; Flanken, Signalspitzen, Farbflächen und Raster bleiben erhalten. Gilt für Signal- und Audiospektrum.

## 2.2.6.28 · Zwischenstand

- **3D-Spektrum:** Die zusätzlichen Konturlinien jeder einzelnen Abtastung entfernt. Farbflächen, Raster und optional aktivierte Spitzenwerte bleiben erhalten. Gilt für Signal- und Audiospektrum. Die fortlaufende Laufschrift aus 2.2.6.27 ist enthalten.

## 2.2.6.27 · Zwischenstand

- **Laufschrift:** Anstehende Meldungen folgen mit 96 Pixeln Abstand in einem fortlaufenden Nachrichtenstrom. Mehrere Texte können gleichzeitig sichtbar sein; neue Texte werden ohne Neustart oder Sprung angehängt. Verschwundene Texte werden entfernt, Wiederholungsschutz und Innenabstand bleiben erhalten.
- **3D-Spektrum:** Horizontale Rasterlinien entfernt, auch im Audiospektrum.

## 2.2.6.26 · Zwischenstand

- **Laufschrift:** Empfangene Texte erscheinen ohne Quellenkürzel und nur einmal bis zum Neuladen, auch nach Senderwechseln und über RDS/DLS/TMC/TPEG hinweg. Der Rahmen ist gleich hoch wie die Kopfzeilen-Buttons; links und rechts bleibt Abstand zum ein- und auslaufenden Text.
- **Empfang:** Routinemeldungen beim Starten und Stoppen entfallen. Fehler und hilfreiche Rückmeldungen bleiben erhalten.
- **Spektrum:** Äußere Frequenz-Rasterlinien entfallen in 2D und 3D. Die 3D-Regenbogenfläche zeigt blaues Rauschen mit helleren Konturen und kräftigere Signalspitzen; entfernte Ebenen werden nur leicht abgedunkelt.

## 2.2.6.25 · Zwischenstand

- **Kopfzeile:** Neue RDS/DLS- und TMC/TPEG-Meldungen laufen in einem grünen Rahmen von rechts nach links. Wiederholungen und gespeicherte Historie werden nicht erneut eingereiht; Senderwechsel leeren die Laufschrift.
- **Spektren:** Ansicht steht zuerst im Kontextmenü. Auch das Audiospektrum bietet eine gespeicherte 2D/3D-Auswahl mit logarithmischer Frequenzachse und eingefrorener Historie bei Empfangspausen. Regenbogen-3D verwendet dunkle Wasserfallfarben für das Rauschen.
- **Pegelanzeigen:** Kein grüner Rahmen beim Darüberfahren; Signal-Skalenstriche sind etwas kräftiger.
- **Wasserfall-Farbskalen:** Beide Skalen verwenden globale Ziehbehandlung. Verlorener Mausfang setzt den Wert nicht mehr zurück; Loslassen übernimmt, Escape oder echter Abbruch verwirft den Zug.

## 2.2.6.24 · Zwischenstand

- **Kopfzeile:** USB/Testsignal als ersten Punkt ins Einstellungsmenü verschoben, gefolgt von einer Trennlinie. Hardware-Slogan und Verbindungsstatus aus dem Kopf entfernt; Empfang starten/stoppen bleibt erhalten. Die Quellenauswahl bleibt während des Empfangs gesperrt.
- **3D-Spektrum:** Neue Auswahl 2D/3D im Kontextmenü des Frequenzspektrums. Die perspektivische Historie zeigt bis zu 48 echte Spektren, mit höchstens zehn neuen Ebenen je Empfangssekunde. Zoom, Pegelgrenzen, Farbwahl und Spitzenwerte bleiben nutzbar; bei Empfangspausen werden keine künstlichen Daten angehängt. 2D bleibt Standard. Die Ansicht wird in Einstellungen und Sicherungen gespeichert.

## 2.2.6.23 · Zwischenstand

- **DAB-Favoriten:** Solange der Sender noch unbekannt ist, werden die Favoriten des eingestellten DAB-Kanals markiert. Sobald der Sendername bekannt ist, wird die Markierung auf das ausgewählte Programm beschränkt: bevorzugt anhand der gespeicherten Programm-ID, bei älteren Favoriten anhand des Namens. Sendererkennung und Senderwechsel aktualisieren die Markierung sofort; eigene Favoritennamen mit Programm-ID bleiben zugeordnet.

## 2.2.6.22 · Zwischenstand

- **RSPduo-Wiederherstellung:** Nach zehn Sekunden erfolgreich gelieferter Samples werden sowohl Empfangs- als auch Firmware-Wiederherstellung wieder freigegeben. Ein früherer Firmware-Neustart sperrt damit spätere Fehler nicht mehr dauerhaft. Jeder Wiederherstellungsversuch beginnt die Stabilitätsfrist neu; schnelle Folgefehler bleiben begrenzt. Tests mit dem echten WASM-Kern stellen die gemeldete Folge aus USB-Timeout und NetworkError beim STOP-Flush nach.
- **Fenster verschieben:** Das gezogene Fenster behält seine volle Höhe. Innere Bereiche sämtlicher Fenster bleiben während der Dock-Vorschau unverändert und werden erst nach dem Ablegen angepasst; Zwischenhöhen werden nicht gespeichert.
- **Fehlerfenster:** Kopieren-Button und Kopierhinweis entfernt. Der Fehlertext wird weiterhin automatisch kopiert. Bei zunächst blockierter Zwischenablage wird der Versuch beim Klick in das Fenster oder auf X still wiederholt. Nur X schließt das Fenster.

## 2.2.6.21 · Zwischenstand

- **Spektrumfarben:** Linie und Füllfläche verwenden einen vertikalen, zur Pegelhöhe passenden Verlauf aus der Wasserfallpalette. Frequenzspalten werden nicht mehr durchgehend mit ihrer Spitzenfarbe gefüllt; monochrome Farben bleiben einfarbig.
- **Pegelanzeigen:** Dickere Farbbänder schon bei Mindesthöhe. Balken und Zeigerbogen werden mit der Höhe des jeweiligen Bereichs weiter dicker.
- **Höhengrenze:** Signal- und Audiopegel lassen sich auf höchstens 165 Pixel vergrößern, das 1,5-Fache der Standardhöhe von 110 Pixeln. Größere gespeicherte Höhen werden beim Laden entsprechend begrenzt.

## 2.2.6.20 · Zwischenstand

- **Spektrumfarben:** Mehrfarbige Linien verwenden die aktuellen Intensitäten des Wasserfalls bei weiterhin geglätteter Kurvenhöhe. Nur dunkle Regenbogenfarben werden aufgehellt; starke Signale behalten ihre satten Farben.
- **Pegelanzeigen:** Wieder durchgehende Farbbalken. Teilstriche ragen weiter über Balken und Zeigerbogen hinaus; die Farbbänder werden mit der Anzeigenhöhe dicker.
- **Höhentrenner:** Auch entfernte Bereiche können Höhe abgeben. Wird der unterste Bereich aufgezogen, werden alle dafür nutzbaren Trenner wieder aktiv.
- **Fehlerfenster:** Fehler erscheinen in einem eigenen Fenster, bleiben bis zum Schließen über X sichtbar und werden automatisch kopiert. Mehrere unterschiedliche Fehler bleiben gemeinsam lesbar. Escape, Klick daneben und Empfangsneustart schließen das Fenster nicht. Bei gesperrtem automatischem Zwischenablagezugriff kann „Kopieren“ verwendet werden.

## 2.2.6.19 · Zwischenstand

- **Farbauswahl:** „S/W“ heißt „Weiß“, die bisherige Palette „Standard“ heißt „Regenbogen“. Die Regenbogenlinie ist im Spektrum deutlich heller; Wasserfallfarben und bestehende Farbauswahlen bleiben erhalten.
- **Standardauflösung:** Funk- und Audiospektrum starten nach dem Zurücksetzen mit 1.024 FFT-Punkten. Gespeicherte Auflösungen bleiben erhalten.
- **Pegelanzeigen:** Sichtbare Beschriftung „Pegel“ entfernt, dBFS-Wert bleibt rechts. Die Balkenanzeige zeigt wieder einzelne Blöcke; vertikale Teilstriche sind kräftiger und mit der weißen Grundlinie verbunden.

## 2.2.6.18 · Zwischenstand

- **Spektrum:** Eigene Farbauswahl für Funk- und Audiospektrum mit den sieben Wasserfallpaletten. S/W, Rot, Grün und Blau bleiben einfarbig; Standard, Feuer und Viridis folgen der Intensität. Die Signallinie ist dünner und hat keinen Rahmen an den Füllflächenrändern.
- **Glättung und Auflösung:** Neue Stufe „Sehr schnell“ mit 50 ms. FFT-Auflösung im jeweiligen Spektrummenü von 1.024 bis 16.384 Punkten einstellbar. Bestehende Standardauflösungen bleiben erhalten. Wechsel während des Empfangs erhält USB-Verbindung, Audioausgabe und Wasserfallhistorie; auch die DAB-Spektralvorprüfung verträgt Größenwechsel. Einstellungen werden gesichert.
- **Pegelanzeigen:** Weiße Grundlinie unter dem Farbband; der Zeiger reicht über Band und Skala hinaus und bleibt auch an den Skalenenden sichtbar.

## 2.2.6.17 · Zwischenstand

- **Pegel in dBFS:** Signal- und Audiopegel verwenden dBFS. S-Wert, dBm-Korrektur und Kalibrierkennzeichnung entfallen; ältere Sicherungen bleiben lesbar.
- **Beide Pegel höhenverstellbar:** Auch der Audiopegel erhält einen eigenen Trenner mit der neuen Mausbehandlung. Die Standardhöhe beträgt 110 Pixel, der Bereich 72 bis 220 Pixel. Die Obergrenze gilt auch per Tastatur und für geladene Einstellungen. Beim Verkleinern des Audiofensters schrumpft der Pegel zuletzt; die Gesamthöhe bleibt beim inneren Ziehen gleich.
- **Darstellung:** Balken und Zeiger nutzen ein feines blaues Farbband mit rotem Endbereich, Teilstrichen und heller Pegelmarkierung. Die weiße Spitzenwertmarkierung bleibt erhalten.

## 2.2.6.16 · Zwischenstand

- **Fehlermeldungen:** Der letzte Empfangs- oder Verbindungsfehler bleibt bei beendetem Empfang stehen, bis der Empfang erfolgreich neu gestartet wurde.
- **Pegelanzeigen:** Zeigerbögen passen sich Breite und Höhe an. Der Signalpegel zeigt links den S-Wert, rechts dBm; Korrekturwert und Kalibrierkennzeichnung werden je physischem Empfänger gespeichert. Ohne bestätigte Kalibrierung bzw. bei AGC erscheinen „Unkalibriert“ und ein Näherungszeichen. Änderungen an Verstärkung, Eingang oder Abtastrate heben die Bestätigung auf. Audio bleibt in dBFS.
- **Höhenaufteilung:** Ein zusätzlicher Trenner stellt die Signalpegelhöhe ein. Beim Verkleinern der Signal- und Audiofenster schrumpfen die drei variablen Bereiche von unten nach oben bis zur jeweiligen Mindesthöhe. Inneres Ziehen verteilt bei gleichbleibender Gesamthöhe um; nur der aufgezogene Bereich wächst, benachbarte Bereiche geben von nah nach fern Höhe ab. Trenner zwischen zwei minimalgroßen Bereichen sind gesperrt.
- **Mausbedienung:** Auch Signaltrenner und äußere Fensterhöhen verwenden globale Zeigerereignisse. Verlorene Maus-Erfassung unterbricht einen Zug nicht mehr; Loslassen übernimmt sofort, Escape und echter Abbruch setzen zurück.

## 2.2.6.6 · Zwischenstand

- **RSPduo: Restdaten nach Stop auslesen.** Der bislang leere Flush-Schritt liest nach dem STOP-Befehl wie der OpenRSP-Transport höchstens 32 Pakete mit jeweils 100 ms Wartezeit aus. Dadurch werden Restdaten vor dem nächsten Tunerstart abgeholt. Ein am leeren Endpunkt wartender WebUSB-Leseauftrag wird über Alternate 0 abgebrochen; erst nach seinem Ende wird Bulk-Alternate 3 wiederhergestellt. Synchronisierung und Abbruch sind zeitlich begrenzt, Fehler schließen die alte Sitzung vor weiteren Befehlen. Ein Regressionstest mit dem echten WASM-Kern scheitert vor der Korrektur an nachgebildeten FIFO-Restdaten und durchläuft danach sieben Starts mit abwechselnden Tunern. Weitere Tests prüfen Abbruchreihenfolge, fehlgeschlagenen Abbruch und begrenztes Auslesen. Die Bestätigung am Gerät steht aus.

## 2.2.6.5 · Zwischenstand

- **RSPduo-Steuerfehler beim Tunerwechsel:** `NetworkError` in USB-Steuertransfers erreicht nun ebenfalls die einmalige Firmware-Wiederherstellung. Das umfasst Fehler beim Beenden des alten Tuners, beim Starten des neuen Tuners und beim Abstimmen. Nach einem solchen Steuerfehler werden keine weiteren Einzelbefehle auf die teilweise konfigurierte Sitzung geschrieben; die gewählten Einstellungen werden nach vollständiger Freigabe und Firmware-Neustart neu angewendet. Stoppfehler werden vor dem Ersetzen des USB-Transports geprüft und nicht mehr verworfen. Die Fehlermeldung enthält Richtung, Anforderung, Wert und Index des ersten gescheiterten Befehls. Berechtigungsfehler, Abziehen, Abbruch und Timeouts lösen keinen solchen Neustart aus. Regressionstests mit dem echten WASM-Kern reproduzieren die bislang unbehandelten Steuerfehler und prüfen wiederholte Tunerwechsel einschließlich 2 → 1; der Test am Gerät steht aus.

## 2.2.6.4 · Zwischenstand

- **RSPduo-Tunerwechsel nach Wiederherstellung:** Der einmalige Firmware-Neustart war bisher nach seiner ersten Verwendung für die gesamte Verbindung gesperrt. Ein bewusster Wechsel von Tuner, Eingang, Abtastrate oder einer anderen Einstellung mit vollständiger Neuinitialisierung erhält jetzt einen eigenen Wiederherstellungsversuch. Erfolgreiche Lesevorgänge, identische Einstellungen und Frequenz-/LNA-Abstimmung heben die Sperre nicht auf; anhaltende Fehler derselben Konfiguration erzeugen keine Neustart-Schleife. Neue Regressionstests reproduzieren den Fehler vor der Korrektur mit dem echten WASM-Kern und simulierten USB-Geräten und prüfen 1 → 2 → 1 → 2 sowie einen Ratenwechsel, jeweils mit Fehlern beim Konfigurieren oder beim anschließenden Lesen. Die Bestätigung am Gerät steht aus.

## 2.2.6.3 · Zwischenstand

- **RSPduo-Wiederherstellung:** Der USB-Busreset aus 2.2.6.2 behebt den gemeldeten Fehler am Gerät nicht. Die Wiederherstellung startet nun einmal die Geräte-CPU mit der bereits geladenen RAM-Firmware neu (OpenRSP-Startsequenz), wartet auf eine neue USB-Anmeldung und übernimmt danach die bisherigen Empfangseinstellungen. Das alte USB-Handle wird nicht wiederverwendet. Falls Chrome die neue Anmeldung nicht freigibt, fordert die Meldung ausdrücklich einen erneuten Klick auf „Empfang starten“ an. Keine EEPROM-Schreibzugriffe. Tests mit dem echten WASM-Kern und simulierten USB-Geräten prüfen Start-/Lesefehler, verlorene Neustartantworten, verzögerte Anmeldung und begrenzte Fehlerbehandlung; der Empfangstest am Gerät steht aus.

## 2.2.6.2 · Zwischenstand

- **RSPduo nach Gerätewechsel:** Bei dauerhaftem USB-Übertragungsfehler wird die alte USB-Sitzung vollständig geschlossen, der RSP einmal per USB zurückgesetzt, erneut über seine Gerätekennung ermittelt und mit den gewählten Einstellungen gestartet. Das gilt beim Start sowie beim Lesen; anhaltende Fehler führen zu keiner Reset-Schleife. Bereits geladene Firmware benötigt kein zusätzliches Öffnen/Schließen im Hauptthread mehr. Tests prüfen die Wiederherstellung mit dem echten WASM-Kern und simulierten USB-Fehlern; der Empfangstest am Gerät steht aus.

## 2.2.6.1 · Zwischenstand

- **Versionierung:** Zwischenstände erhöhen eine vierte Stelle; veröffentlichte Releases bleiben dreistellig. Die Update-Prüfung vergleicht beide Formen numerisch. Der Versionslink eines Zwischenstands führt zu `main`.
- **Empfängerfenster:** Die Regler erscheinen erst nach erfolgreichem Empfangsstart und verschwinden nach Stop oder Verbindungsabbruch. Die separate Vorauswahl entfällt; bei laufendem USB-Empfang bleibt „Gerät wechseln“ verfügbar. Die RSPduo-Zeile „experimentell · ein Tuner zur Zeit“ entfällt; der Hinweis zur LNA-Verstärkung erscheint beim Überfahren der LNA-Einstellung.
- **RSPduo-Übertragungsfehler:** Kurzzeitige `NetworkError`-Fehler beim USB-Lesen werden bis zu viermal wiederholt; Paketreste werden verworfen und die folgenden Daten neu ausgerichtet. Dauerhafte Fehler bleiben zeitlich begrenzt und sichtbar.

- **Gemeinsame USB-Auswahl:** Die Quellen heißen „USB“ und „Testsignal“. „Empfang starten“ öffnet direkt im Klick einen Browserdialog für RTL-SDR und RSPduo. Das Empfängerfenster zeigt automatisch die passenden Regler und Abtastraten. „Gerät wechseln“ wechselt bei laufendem Empfang mit kurzer Unterbrechung; Abbrechen erhält den bisherigen Empfang. Tuner- und Einstellungsänderungen brauchen keine erneute Geräteauswahl. Vorhandene SDRplay-Einstellungen werden übernommen; getrennte Abtastraten und Senderverläufe bleiben erhalten.

- **RSPduo-Neustart beim Tunerwechsel:** Vor der neuen Konfiguration wird die alte USB-Sitzung vollständig beendet und dasselbe freigegebene Gerät erneut geöffnet. Bulk-Endpunkt IN 1 wird vor den ersten Leseaufträgen synchronisiert. Der zusätzliche USB-Busreset entfällt entsprechend der OpenRSP-Referenz. Frequenzwechsel bleiben im laufenden Datenstrom. Tests prüfen wiederholtes Umschalten mit dem echten WASM-Kern, verzögertes Schließen, Endpunktsynchronisierung und Fehler beim erneuten Öffnen; die Bestätigung am echten RSPduo steht aus.

- **RSPduo-Geräteauswahl und USB-Freigabe:** Jeder Klick auf „Empfang starten“ öffnet den Browserdialog direkt, auch bei gespeicherter Auswahl. Nach einem Timeout teilen sich Abbruch und Bereinigung denselben Schließvorgang; weitere Schnittstellenwechsel und Resets sind gesperrt. Die ursprüngliche USB-Meldung bleibt erhalten. Regressionstests reproduzieren den bisherigen `selectAlternateInterface`-Konflikt mit dem echten WASM-Kern und prüfen gleichzeitiges Schließen sowie Firmware-/Stopp-Timeouts.

- **RSPduo-Tunerwechsel:** Vorübergehende USB-Bulk-Überläufe (`babble`) brechen den Empfang nicht mehr sofort ab. Entsprechend OpenRSP werden fehlerhafte Transfers verworfen und die Paketgrenzen erneut erkannt. Wiederholungen und Wartezeit bleiben begrenzt. Ein Regressionstest durchläuft Tuner 1 → 2 → 1 mit dem echten WASM-Kern, wartenden IQ-Leseaufträgen und simulierten Überlaufserien.

- **RSPduo-USB-Start:** Einzelne leere Transfers führen nicht mehr zum sofortigen Abbruch; kurze Transfers werden vollständig zusammengesetzt. Ein blockierter Bulk-Endpunkt wird einmal freigegeben. Dauerhafte Fehler bleiben zeitlich begrenzt und zeigen USB-Status, Endpunkt und Datenlänge statt der pauschalen Meldung „RSPduo-USB-Lesefehler“. Regressionstests prüfen die USB-Verarbeitung und den vollständigen WASM-Start mit simulierten Problemfällen.

- **RSPduo-Abstimmung:** Frequenzwechsel aktualisieren den laufenden Tuner ohne USB-Neustart. Die Bestätigung im Datenstrom wird abgewartet; alte IQ-Daten werden verworfen. Gleichbleibende Einstellungen lösen keine erneute Initialisierung aus. Ursprüngliche Abstimm-/USB-Fehler bleiben bei nachfolgenden Leseaufträgen erhalten. Automatische Tests decken beide Tuner, Bandwechsel, AGC, schnelle Wechsel und fehlende Bestätigungen ab; der Hardwaretest der Abstimmung steht aus.

- **RSPduo-Verbindung korrigiert:** Die USB-Geräteauswahl startet direkt im Klick auf „Empfang starten“, vor asynchronen Radio- und Geräteabfragen. Ein entfernter Empfänger löst keinen verspäteten Browserdialog aus.

- Experimenteller direkter RSPduo-Empfang im Browser ergänzt RTL-SDR. Beide Empfänger werden über die gemeinsame Quelle „USB“ ausgewählt.
- Auswahl des USB-Geräts und von Tuner 1/2, SMA/Hi-Z für Tuner 1, LNA, ZF-AGC/manuelle Verstärkungsreduktion, Notchfilter und Bias-Tee für Tuner 2.
- Getrennt gespeicherte Abtastraten: RSPduo 1,024 bis 10 MS/s, analoge Filterbreite maximal 8 MHz. DAB verwendet 2,048 MS/s.
- Freie OpenRSP-Firmware, WebAssembly-Kern, Quellen, Lizenz und reproduzierbarer Build liegen bei. Ein Tuner gleichzeitig; erster Signalempfang auf macOS bestätigt, weitere Hardwaretests stehen aus. Anleitung: RSP.md.


## 2.2.6 — 9. Dezember 2026

- **Grafische Audiofilter:** Tief und Hoch sowie bis zu 32 kombinierbare einzelne Filter lassen sich direkt im Diagramm einstellen. Frequenz, Bandbreite, absoluter Pegel und Flanke verwenden Ganzzahlen. Dauerhafte Flankengriffe ergänzen die Bedienung; im Menü stehen genaue Werte sowie Schiebeschalter für den einzelnen Filter und alle Filter gemeinsam bereit.
- **14 feste Filterfavoriten:** Drei CW-Breiten bei 600 Hz, drei RTTY-Doppelpeak-Filter bei 2125/2295 Hz, Wetterfax, NAVTEX/SITOR-B, SSTV, PSK31, PSK63, FT8/FT4 sowie SSB Normal und Schmal. Bis zu 30 eigene Favoriten lassen sich benennen, sortieren und zusammen mit allen Einstellungen sichern. Der Bereich „Filterfavoriten“ ist aufklappbar, startet zugeklappt und speichert seinen Zustand. Hinweise zeigen alle Filterparameter.
- **RTTY und Pegel:** RTTY-Vorgaben starten bei −96 dB Grundpegel und 0 dB absolutem Pegel pro Tonfilter. Getrennte Durchlassbereiche vermeiden Überhöhungen. Grundpegel und Skala reichen von −96 bis +18 dB; absolute Filterpegel bleiben beim Verschieben erhalten. Vorbereitete Filterzustände und kurze Überblendungen verhindern künstliche Pegelspitzen beim schnellen Ziehen.
- **Audioachsen und Höhen:** Gemeinsame Frequenzachsen für Spektrum, Wasserfall und Filter, standardmäßig ab 20 Hz. Höhen werden gespeichert. Beim Vergrößern des Filters schrumpft zuerst der Wasserfall; an dessen Mindesthöhe anschließend das Spektrum. Zurückziehen und Abbruch erhalten die ursprüngliche Aufteilung. Favoritenzeilen kommen zusätzlich zu den Zeichenflächen hinzu.
- **DAB und RDS / DLS:** Automatische Fensterhöhe zeigt den gesamten aufgeklappten Inhalt; manuelle Höhengriffe entfallen. RDS-Unterbereiche vergrößern und verkleinern das Fenster entsprechend ihrem Zustand. Alte feste Höhen begrenzen diese Fenster nicht mehr.
- **Filterbedienung korrigiert:** Das Frequenzfeld ist sichtbar. Löschen wählt den vorigen Listeneintrag. Nach Audiozoom übernehmen horizontal bewegte Tief-/Hoch-Griffe die Frequenz ihrer sichtbaren Position; vertikales Ziehen verändert den Pegel. Flankengriffe bleiben vor der X-Achse erreichbar.
- **Abstimmung per Tastatur:** Ziffern ersetzen die fokussierte Stelle und wechseln weiter. F fokussiert die Frequenz aus jedem OpenSDR-Fenster, Pfeiltasten stimmen ab, Leertaste öffnet die freie MHz-Eingabe. Texteingaben und Dialoge behalten ihre Tastaturbedienung.
- **Webseite und Mitarbeit:** Filter und Favoriten werden in vier Sprachen vorgestellt. Der Ausblick nennt KW-Decoder, DMR, detailliertere Bandpläne sowie Belegungs- und Sendereinblendungen. Kontakt für aktive Mitarbeit, Ideen und Wünsche: info@opensdr.io.

Die angekündigten zusätzlichen Decoder und Spektrum-Einblendungen sind geplant und noch nicht Bestandteil von 2.2.6. Die Filtervorgaben sind Audiofilter, keine Decoder.

Der Stand ist als Release **v2.2.6** freigegeben.

## 2.2.5 — 8. Dezember 2026

- **DLS und TPEG Unterstützung:** DAB-Radiotexte und DL+-Informationen erscheinen im Fenster „RDS / DLS“, unverschlüsselte TPEG2-TEC-Verkehrsmeldungen im Fenster „TMC / TPEG“.
- **Verbesserter AM Empfang in den unteren KW Bändern:** Automatische DC-Korrektur und eine interne Abstimmverschiebung unterdrücken den internen Störträger, während der gewünschte AM-Träger erhalten bleibt.

- **TPEG-Gültigkeit korrigiert:** Wiederholungen mit verlängerter Ablaufzeit halten Meldungen nun auch bei unveränderter Versionsnummer aktuell. Empfangszeit, Reihenfolge und grüne Markierung bleiben erhalten. Nach Empfangslücken können erneuerte, nur abgelaufene Meldungen wieder erscheinen; ausdrücklich aufgehobene Versionen bleiben gesperrt. Regressionstests prüfen Verlängerung, Ablauf, Wiederempfang und Aufhebung.
- **TPEG-Ursachentexte ergänzt:** Code 29 erscheint als „Zeitverlust“, Code 15 als „Rettungs- und Bergungsarbeiten“. Beide Texte sind auch auf Englisch, Französisch und Italienisch hinterlegt.
- **Diagnose entfernt:** Die vorübergehende TPEG-Diagnose einschließlich Rohdatensammlung entfällt nach Behebung der leeren Meldungsliste.
- **Startanzeige:** Ein Wartekringel verdeckt den Zwischenstand, bis Einstellungen, Fensterlayout, Senderliste und erste Diagramme vorbereitet sind. Die Skripte laden mit `defer`, ohne den HTML-Aufbau anzuhalten. Bei Ladefehlern erscheint ein Hinweis mit „Erneut laden“.
- **Versionsprüfung wiederhergestellt:** Die bisherige automatische und manuelle GitHub-Prüfung ist wieder aktiv. Bei einer neuen Version erscheint nur der Download-Link. Die Abfrage läuft unabhängig von der Startanzeige im Hintergrund.
- **Leere TPEG-Liste behoben:** Der Ablaufzeit-Timer wurde im Browser mit einem falschen Aufrufkontext gestartet („Illegal invocation“). Dadurch waren Meldungen bereits gespeichert, erreichten aber die Darstellung nicht. Timer-Aufrufe erfolgen jetzt ohne fremden Kontext; ein Regressionstest prüft Anzeige, Wiederholungen, Aufhebungen, Ablauf und Zurücksetzen mit entsprechend strengen Browser-Timern.
- **Gemeinsames RDS-/DLS-Fenster:** DAB-Radiotexte erscheinen mit denselben Verlaufs-, Wiederholungs-, Zähler- und „Werbung Stumm“-Regeln im Fenster „RDS / DLS“. DL+-Tags werden CRC-geprüft und vor der Anzeige Titel/Interpret, Wetter oder Verkehr zugeordnet. Titel lassen sich wie bei RDS kopieren und werden je DAB-Programm gespeichert, einschließlich JSON-Sicherungen. DLS verschwindet aus dem DAB-Fenster; zwischen Kanalauswahl und Ensembletitel ist mehr Abstand.
- **TPEG2-TEC:** Unverschlüsselte DAB-Verkehrsmeldungen werden automatisch im Fenster „TMC / TPEG“ dekodiert: zusätzlicher MSC-Paketpfad, RS-Fehlerkorrektur, CRC-Prüfung, SNI, MMC und TEC. Vorhandene TMC-Ortstabellen, Straßen-/Ländersortierung, Regionen und Zähler werden gemeinsam genutzt. Wiederholungen werden verworfen, neuere Versionen ersetzen ältere, Aufhebungen und abgelaufene Meldungen verschwinden sofort. Audioprogrammwechsel im selben Multiplex erhalten die Liste. OpenLR zeigt zunächst Koordinaten; verschlüsselte Inhalte und weitere TPEG-Anwendungen bleiben ausgeschlossen. Umfang und Tests: TPEG.md.
- **DAB-Anzeige aufgeräumt:** FIC-/Audioframe-Zähler, die dauerhafte Kanalanzahl und „Digitalempfang aktiv“ entfallen. Format, Bitrate und empfangene Abtastrate stehen zusammen mit dem vollständigen Sendernamen im Hinweis des jeweiligen Senderbuttons. Suchfortschritt, Wartehinweise und Fehler bleiben sichtbar.
- **Empfangsstart repariert:** Der für die DC-Korrektur benötigte Frequenzverschieber wird jetzt auch in der Browser-Bibliothek exportiert. Dadurch entfällt der Empfangsabbruch „FrequencyShifter is not a constructor“. Die ausgelieferte Bibliothek wird zusätzlich auf alle verwendeten Importe und die Verarbeitung von IQ-Blöcken geprüft.
- **DC-Korrektur:** Interne Gleichanteile werden vor Spektrum und Demodulation aus den IQ-Daten entfernt. Eine kleine interne Abstimmverschiebung schützt dabei echte AM- und CW-Träger. Angezeigte Frequenz und Empfangsfrequenz bleiben identisch; umgebrochene Spektrumsränder werden ausgeblendet.
- **DAB-Betriebsart:** Beim Wechsel zu DAB bleibt die eingestellte Frequenz erhalten. Erst die Kanalauswahl oder der Suchlauf stimmt um.
- **DAB-Kopfzeile:** Der ausgewählte Sendername steht mittig, die Anzahl der gefundenen Programme ganz rechts. Bei null Programmen bleibt der Zähler verborgen; beim Kanalwechsel werden Name und Zähler geleert.

Der Stand ist als Release **v2.2.5** freigegeben.

## 2.2.4 — 8. Dezember 2026

- **RDS-Sendername:** Der vollständig empfangene und bestätigte Sendername erscheint mittig in der Fensterkopfzeile, auch bei eingeklapptem Fenster. Unvollständige Namen werden dort nicht angezeigt. Beim Senderwechsel wird die Anzeige bis zur erneuten Bestätigung geleert.
- **TMC-Zähler korrigiert:** Bei gewählter Region steht links die Anzahl aller angezeigten Meldungen, einschließlich der immer sichtbaren ausländischen Meldungen und Meldungen ohne Ortszuordnung. Rechts steht die Gesamtzahl aller aktuellen TMC-Meldungen. Ohne Regionsfilter erscheint nur die Gesamtzahl; ohne Meldungen bleibt der Zähler verborgen.

Der Stand ist als Release **v2.2.4** freigegeben.

## 2.2.3 — 8. Dezember 2026

- **Werbung Stumm:** Der neue gespeicherte Schalter schaltet bei einer neuen vollständigen RDS-Meldung mit dem Wort „Werbung“ automatisch bis zur nächsten lokalen vollen oder halben Stunde stumm. Wiederholungen verlängern die Frist nicht. Ausschalten oder Senderwechsel beendet die automatische Stummschaltung; manuell stummgeschalteter Ton bleibt stumm. Der Empfang läuft weiter.

- RDS und TMC zeigen ganz rechts in der Fensterkopfzeile die Anzahl ihrer aktuellen Meldungen, auch bei eingeklapptem Fenster. Ohne Meldungen bleibt der Zähler verborgen. RDS zählt Radiotext, Wetter und RT+-Verkehr ohne gespeicherte Titel/Interpreten. TMC zeigt bei gewählter Region „Anzahl aus Region / Gesamtanzahl“, sonst nur die Gesamtanzahl. Ausland und unbekannte Orte gehören zur Gesamtsumme, nicht zur Regionsanzahl. Platzhalter und Wiederholungen erhöhen den Zähler nicht, aufgehobene TMC-Meldungen werden sofort abgezogen.

- **Werbung Stumm** beendet den Empfang nicht mehr mit „Illegal invocation“. Browser-Timer werden beim Stummschalten, Freigeben und in der verzögerten Radiotextanzeige ohne fremden Aufrufkontext verwendet.

- Ein Klick auf eine Zeile unter **Titel / Interpret** kopiert ihren angezeigten Text in die Zwischenablage. Die Bestätigung „in die Zwischenablage kopiert“ erscheint zwei Sekunden neben dem Mauszeiger statt als Meldung oben. Der Hinweis mit der Empfangszeit bleibt erhalten; die Zeilen sind auch per Tastatur bedienbar.

- RDS wartet bei angekündigtem RT+ vor der Anzeige auf die bestätigte Textkategorie. Titel/Interpreten blitzen dadurch nicht mehr im allgemeinen Radiotext auf. Ohne RT+ werden vollständige Radiotexte nach einer kurzen Wartezeit angezeigt.

- TMC verwirft alle bereits empfangenen Fassungen sofort, auch nach zwischenzeitlichen Änderungen oder einer Aufhebung. Wiederholungen ändern weder Empfangszeit noch grüne Markierung. Aufhebungen entfernen die Meldung sofort, auch wenn die Aufhebung wiederholt wird. Grün bleibt die zuletzt neu empfangene sichtbare Meldung; die Empfangsreihenfolge bleibt auch bei einer Korrektur der Systemuhr maßgeblich.

- Sobald eine neue Version verfügbar ist, erscheint nur der Download-Link. Der zusätzliche Button „Erneut prüfen“ wird ausgeblendet.

Der Stand ist als Release **v2.2.3** freigegeben.

## 2.2.2 — 8. Dezember 2026

- **TMC-Sortierung angepasst:** Zuerst bekannte Inlandsmeldungen, danach bekannte Auslandsmeldungen mit vorangestelltem Ländernamen (z. B. „Schweiz“ oder „Frankreich“). Beide Gruppen sind nach A-, B-, K- und L-Straßen und ihrer Nummer sortiert. Unbekannte Ortscodes folgen ganz am Ende. Die neueste sichtbare Meldung bleibt unabhängig von der Position grün.
- **Schweizer Ortstabelle hinzugefügt:** ASTRA-Tabelle 7.5 mit 21.124 Einträgen und 26 Kantonen lokal eingebunden. Länderkennung 4 / Tabelle 9 funktioniert auch ohne ECC und bei INTER-ROAD-Meldungen deutscher Sender. Beispielsweise werden 10425 als **A2 · Liestal** und 10083 als **A3 · Verzweigung Wiese** aufgelöst. Die Ausdehnung folgt den vorhandenen Nachbarcodes. Quellen- und Nutzungshinweise sind beigefügt; Version 7.6 wird wegen abweichender Nutzungsbedingungen nicht mitgeliefert.

Der Stand ist als Release **v2.2.2** freigegeben.

## 2.2.1 — 7. Dezember 2026

- **Regionen** steht vor der TMC-Auswahl. Meldungen sind nach A-, B- und K-Straßen und jeweils numerisch sortiert, danach folgen weitere Straßen. Die neueste sichtbare Meldung wird grün hervorgehoben. Änderungen ersetzen den vorherigen Stand desselben Vorfalls.
- RT+-Titel-/Interpret-Meldungen werden aus dem allgemeinen Radiotext entfernt, auch bei verspäteter Kennung. Erneut gesendete Radiotexte, Wetter-, Verkehrs- und Musikmeldungen ersetzen ihren älteren Eintrag; gespeicherte doppelte Musiktitel werden zusammengefasst.
- Eigener **Stumm**-Button neben **Einstellungen**, mit hervorgehobenem Zustand. Die Lautstärke bleibt erhalten, Empfang und Audioanalyse laufen weiter. Zustand bleibt bei Neustart, Betriebsartwechsel und Einstellungssicherungen erhalten.
- Projektwebseite und Beschreibungen in DE/EN/FR/IT überarbeitet, TMC als eigene Funktion vorgestellt und Download-/Versionslinks auf 2.2.1 aktualisiert.

- TMC hat nur noch eine Regionsauswahl passend zum automatisch erkannten Empfangsland. Ausländische Meldungen und Meldungen ohne Land-/Regionszuordnung bleiben immer sichtbar. Landauswahl und Checkbox entfallen; Regionspräferenzen bleiben je Land gespeichert.
- TMC-Verlauf und Wiederholungserkennung gelten nur für den laufenden Empfang, ohne Zehnerbegrenzung. Sender-/Frequenzwechsel leert die Liste. TMC-Daten werden weder lokal noch in Einstellungssicherungen gespeichert. Aufhebungen entfernen die zugehörigen Meldungen ohne eigenen Eintrag.
- Bei RDS werden ausschließlich die letzten zehn Titel/Interpreten je Sender dauerhaft gespeichert. Radiotext, Wetter und RT+-Verkehr zeigen jeweils die letzten zehn Meldungen des laufenden Empfangs. Leere RT+-Abschnitte bleiben verborgen. Alte Browserdaten und JSON-Sicherungen übernehmen ebenfalls nur die Musikverläufe.
- Eigenes TMC-Fenster, standardmäßig eingeklappt direkt unter RDS, auch bei älteren Layouts. Position, Größe und Aufklappzustand werden gespeichert.

- Hinweise an TMC-Meldungen zeigen nur Empfangsdatum und Uhrzeit; die redundante Angabe „Quelle: TMC“ entfällt.


- Finnische Fintraffic-Ortstabelle 3.5 mit 41.260 Orten lokal eingebunden (CC BY 4.0). Gebietsbezüge ergänzen Deutschland (16 Bundesländer) und Finnland (20 Regionen des Tabellenstands). Ortsnamen, Ereignistexte und ursprüngliche Empfangskennungen bleiben erhalten. Weitere europäische Ortstabellen sind noch nicht mitgeliefert; Quellen und konkrete Zugriffs-/Lizenzgrenzen stehen in TMC.md.

- RDS/TMC zeigt keine zusätzliche Tabellenstatuszeile, RT+-Erklärungszeile oder Gruppen-/Empfangszeitzähler mehr. TMC-Hinweise enthalten ausschließlich Datum und Uhrzeit; technische Angaben bleiben im Arbeitsspeicher.
- Neue WFM-Favoriten übernehmen den bestätigten RDS-Sendernamen als Namensvorschlag. Bearbeitete Favoriten behalten ihren bisherigen Namen; DAB verwendet weiterhin den gewählten Sendernamen.
- INTER-ROAD-Verweise wie 64777 werden mit ihrem tatsächlichen Zielort dekodiert. Die ersten 16 Nutzbits der Folgegruppe werden nicht mehr als Längen-/Zeitfelder missverstanden. Alte TMC-Verläufe werden nicht mehr übernommen.
- Auswahl und lokaler DAT-Import zusätzlicher TMC-Ländertabellen vorbereitet; ECC und mehrdeutige Zuordnungen werden berücksichtigt. Weitere Archive benötigen Originaldaten und Weitergaberechte; Deutschland und Finnland sind enthalten.
- Die empfangene Sender-ECC wird neben der Programm-ID angezeigt. Solange RDS-Gruppe 1A fehlt, bleibt der Wert leer; der Hinweis erklärt den Empfangsstatus. Sender- und TMC-Länderkennung bleiben getrennt, Frequenz-/Senderwechsel löschen die Empfangsanzeige.
- TMC-Ortsnamen werden unabhängig von Bandwahl und Ländereinstellung aufgelöst. Bei fehlender ECC und passendem TMC-Länder-/Tabellencode wird die deutsche Ortstabelle vorläufig verwendet. Empfangene abweichende ECC-Kennungen behalten Vorrang. Unbekannte Ortscodes bleiben sichtbar.
- **RDS/TMC:** Unverschlüsseltes ALERT-C mit ODA-Erkennung, Einzel-/Mehrgruppen, Dienst-/Länderkennung, Zusatzereignissen und Mengenangaben. Deutsche BASt-LCL 22.0 und ECL 4.01 lokal eingebunden (CC BY 4.0). Keine TMC-Serverabfragen. Verschlüsselte Dienste werden nicht dekodiert; unbekannte Ortscodes bleiben sichtbar.
- Oberfläche DE/EN/FR/IT; externe Ereignistexte DE/EN (FR/IT mit englischen Ereignistexten). Tests mit eigenen Gruppen, unabhängigen redsea-Vektoren und JSON-Rundlauf. Noch kein Live-Test am Empfänger. [Umfang und Grenzen](TMC.md).

Der Stand ist als Release **v2.2.1** freigegeben. DAB/DAB+ bleibt experimentell; RT+ und TMC benötigen passende Aussendungen. Umfangreiche Live-Tests mit verschiedenen Empfängern stehen weiterhin aus.

## 2.1.2 — 7. Dezember 2026

- Rechtsklick-Menüs „Spektrum“ und „Wasserfall“ mit X zum Schließen. Frequenzspektrum und Frequenzwasserfall verwenden einen gemeinsamen Zoom, auch bei Mausrad und Tastatur. Die oberen Zoomanzeigen und „Live-Signal“ entfallen. Audio-Menüs enthalten keine Zoomauswahl: Glättung und Spitzenwerte im Spektrum, Geschwindigkeit im Wasserfall. Gemeinsame Audio-Frequenzachsen und der gemeinsame dB-Pegelbereich bleiben direkt verstellbar und werden gespeichert. Der Audiowasserfall bleibt beim Stoppen einschließlich Zeitmarken erhalten; späte Audioblöcke können ihn nicht löschen. Neuer Empfang oder Änderung der Audio-Pegelskala beginnen eine neue Audiohistorie. Tastaturbedienung und Schließen per Escape bleiben erhalten, ohne grünen Diagrammrahmen. Ältere JSON-Sicherungen bleiben kompatibel; frühere getrennte HF-Zoomwerte werden zusammengeführt.

- Das Audiofenster startet mit seiner Mindesthöhe von 420 Pixeln. Damit ist der innere Trenner zwischen Audiospektrum und Wasserfall im Standard gesperrt. Beim Vergrößern wird die Aufteilung wieder bedienbar. „Layout zurücksetzen“ übernimmt die neue Standardhöhe.

- Geladene JSON-Einstellungen haben verbindlich Vorrang vor bisherigen Browserdaten. Empfangsparameter, Fensterlayout, Favoriten und RDS-Verläufe werden in einem einzigen Speichervorgang übernommen und beim Neustart gemeinsam gelesen. Alte Einzelwerte und Schreibzugriffe aus noch geöffneten Seiten können den Import nicht ersetzen. Weitere aktuelle OpenSDR-Tabs derselben Browseradresse laden den importierten Stand neu; der Empfang startet danach wieder per Klick. Auch erneutes Laden derselben Sicherung übernimmt sie ausdrücklich. Spätere Änderungen durch die Bedienung werden weiterhin gespeichert.

- Beim Laden einer Einstellungssicherung und beim vollständigen Zurücksetzen werden weitere RDS-Verarbeitungen bis zum Neuladen gesperrt. Noch eintreffende Empfangsdaten können importierte oder geleerte Senderverläufe dadurch nicht mehr mit dem alten Speicherstand überschreiben. Schlägt das Speichern fehl, bleibt der bisherige Verlauf erhalten und die Verarbeitung wird wieder freigegeben.

- Gemeinsames Repository für die viersprachige Projektwebseite (`index.html`) und die vollständige Anwendung (`OpenSDR/index.html` mit Quellen und Bibliotheken). Der Startbutton prüft die Browserunterstützung und verwendet `./OpenSDR/index.html`. Ein Git-Pull aktualisiert beide Teile. Startskripte, Build, CI und Installationsanleitungen berücksichtigen die neue Struktur.

- Auf- und Zuklappzustand aller elf Fenster sowie automatische und manuelle Fensterhöhen werden vollständig gespeichert und wiederhergestellt. Ältere vollständige Sicherungen werden entsprechend ergänzt; Teilsicherungen ändern weiterhin nur angegebene Werte. Fehler beim lokalen Speichern des Layouts werden angezeigt.
- Die Programm-ID im RDS-Fenster erhält ausreichend Breite für eine einzeilige Beschriftung.

- Einstellungssicherungen enthalten jetzt auch RDS/RT+-Senderverläufe mit Meldungen, Titeln, Frequenzzuordnungen und ursprünglichen Empfangszeiten. Ältere Sicherungen ohne Verläufe lassen vorhandene Meldungen unverändert. Vollständiges Zurücksetzen leert nach Bestätigung auch die RDS-Verläufe.

- Gespeicherte Titel-/Interpret-Zeilen mit einfachem Zeilenabstand und ohne zusätzliche vertikale Abstände.

Der Stand ist als Release **v2.1.2** freigegeben. DAB/DAB+ bleibt experimentell; RT+ benötigt passende Senderkennungen. Ein umfassender Live-Test mit verschiedenen Empfängern und Sendern steht weiterhin aus.

## 2.1.1 — 7. Dezember 2026

- RDS-Fenster ohne die doppelte Überschrift „RDS EXPERIMENTELL“ und ohne Erfolgsmeldung „RDS-Daten empfangen“. Warte- und Fehlerhinweise bleiben sichtbar. Gespeicherte Titel stehen ohne Trennlinien untereinander.

- RDS-Musikbereich heißt **Titel / Interpret** und zeigt Einträge als **Titel / Interpret** ohne zusätzliche Beschriftungen. Das gesamte RDS-Fenster scrollt gemeinsam.
- Je Sendername bleiben die letzten **zehn Meldungen pro Bereich** einschließlich Empfangszeiten lokal gespeichert. Beim Zurückschalten auf bekannte Frequenzen und nach Browser-Neustarts werden sie wiederhergestellt; Sendernamen werden erst nach zwei vollständigen gleichen PS-Zyklen als Speicherschlüssel übernommen.

- RT+ mit dynamischer ODA-Gruppenzuordnung und aufklappbaren Verläufen für Titel/Interpret, Wetter und Verkehr. Der aktuelle Radiotext bleibt darüber sichtbar, auch ohne RT+-Kennungen. Sender- und Textwechsel trennen Zuordnungen; RDS-Umlaute und Akzente bleiben erhalten. Die drei Bereiche starten zugeklappt; ihr Zustand wird gespeichert. Oberfläche in Deutsch, Englisch, Französisch und Italienisch.
- Ein Wechsel der Spitzenwertzeit zwischen 10/20/30 Sekunden und ∞ erhält die vorhandene Spitzenlinie. Eine neue Abklingzeit beginnt beim Wechsel; Aus und Messungswechsel setzen die Spitzen weiterhin zurück.

- Audio-Zeigeranzeige mit kräftigerem Farbbogen; die Zeigerspitze läuft direkt über das Farbband.
- Spitzenwerte mit Abklingzeit **10/20/30 Sekunden**, **∞** (unbegrenzt) oder **Aus**, Standard **Aus**. Die Spitzenlinie sinkt zeitbasiert zur aktuellen Kurve; Einstellungen und ältere Ein/Aus-Sicherungen bleiben verwendbar.

- Audiopegel standardmäßig als Balken; Zeigerskala nutzt auch bei breiten Fenstern nahezu die gesamte Breite. Gespeicherte Auswahlen bleiben erhalten.
- Spektrumglättung standardmäßig **Schnell**.
- RDS-Radiotext mit Zeilenumbruch, aktuellem Text oben und bis zu zehn gespeicherten Einträgen je Sender und RT+-Bereich. Hilfstexte zeigen Datum und Empfangsuhrzeit. Vollständige Texte werden aus 2A-/2B-Segmenten zusammengesetzt, Wiederholungen nicht mehrfach angehängt.

Der Stand ist als Release **v2.1.1** freigegeben. RT+ setzt passende Senderkennungen voraus; ein umfassender Live-Test mit verschiedenen Empfängern und Sendern steht weiterhin aus.

## 2.1.0 — 6. Dezember 2026

Erstes nummeriertes OpenSDR-Release: ein fester Stand der bisherigen Entwicklung mit DAB/DAB+.

- OpenSDR mit Projektadresse https://opensdr.io und Oberfläche in Deutsch, Englisch, Französisch und Italienisch entsprechend der Browsereinstellung.
- Lokaler RTL-SDR-Empfang mit WFM, NFM, AM, USB, LSB und CW; experimentelle Decoder für RDS und DAB/DAB+ (MP2, AAC/HE-AAC).
- DAB-Kanalsuche mit 500-ms-Zeitbudget pro Kanal, Programmauswahl, Ensembleinformationen und DAB-Favoriten.
- Spektrum, Wasserfall, Audiometer und Audiospektrum; frei anordnungsfähige Fenster, Frequenzziffern und direkte Frequenzeingabe.
- Bandpläne, lokale Senderdaten mit UTC-Zeitfilter, Favoriten und Sicherung/Wiederherstellung der Einstellungen. Alte WebSDR-Sicherungen bleiben lesbar.
- Versionsanzeige neben dem Logo; automatische Prüfung beim Start und manuelle Wiederholung. Nur veröffentlichte reguläre GitHub-Releases zählen als Updates.
- Startfertige Browserdateien, Quellcode und Lizenztexte im Release-Quellarchiv. Kein npm für die Nutzung erforderlich.

### Bekannte Grenzen

- DAB/DAB+ und RDS sind experimentell; Hardware, Signalqualität und Browser beeinflussen den Empfang. Die automatisierten Tests ersetzen keinen vollständigen Test mit realen Empfängern.
- USB-Empfang benötigt WebUSB (Chrome/Edge), einen kompatiblen RTL-SDR und eine vom Browser zugelassene lokale oder HTTPS-Adresse.
- Kein SDRplay/RSPduo, kein entfernter WebSDR-Empfänger und noch keine native Rust-Anwendung. CW ist Audioempfang, kein Morse-Textdecoder; RTTY-Textdekodierung ist nicht enthalten.
- Die Versionsprüfung benötigt Internetzugang. Ihr Ausfall unterbricht den Empfang nicht.
