# OpenSDR installieren

Projektwebsite: [opensdr.io](https://opensdr.io) · [Repository und Bereitstellung](../README.md) · [Einmalige Umstellung bestehender Installationen](../MIGRATION.md)

## Aktuellen Stand mit Git installieren

Die Projektwebseite liegt im Hauptverzeichnis als `index.html`. Die vollständige Anwendung liegt im Unterverzeichnis `OpenSDR/`, ihr Startpunkt ist `OpenSDR/index.html`. `.git` bleibt im Hauptverzeichnis. Der Startbutton der Webseite verweist relativ auf `./OpenSDR/index.html`.

Auf dem Mac bei einer Neuinstallation:

```sh
git clone https://github.com/UlrichThiess/OpenSDR.git "$HOME/OpenSDR"
cd "$HOME/OpenSDR"
zsh Start.command
```

Das benötigt Python 3.9 oder neuer und öffnet die Webseite in Google Chrome unter `http://127.0.0.1:4173/`. Der Startbutton öffnet die Anwendung unter `http://127.0.0.1:4173/OpenSDR/index.html`. Das Terminal offen lassen. Alternativ direkt öffnen:

```sh
open -a "Google Chrome" "$HOME/OpenSDR/OpenSDR/index.html"
```

Chrome oder Edge verwenden. Die startfertigen Programmdateien und Bibliotheken sind enthalten; npm ist für die Benutzung nicht erforderlich. Zum Testen ohne Stick **Testsignal** und **Empfang starten** wählen. Nach wenigen Sekunden erscheint auf 99,5 MHz **TESTFM / PI 1234**. Für lokalen USB-Empfang einen kompatiblen RTL2832U-Stick anschließen, die Quelle **USB** wählen und **Empfang starten** drücken und den Stick im Browser freigeben. OpenSDR unterstützt außerdem den [**SDRplay RSPduo**](RSP.md). Für SDRplay die Anwendung unbedingt über HTTPS oder den lokalen Startserver öffnen; direktes Öffnen als `file://` genügt für Worker und Firmware nicht.

## Separate Fenster wiederherstellen

Eine Kopfzeile über den Rand des Tabs ziehen. Der Haupttab bleibt für den Empfang geöffnet. OpenSDR speichert die Position separat geöffneter Fenster. Beim nächsten Start erscheinen sie wieder an ihrem Platz. Automatisch ausgeblendete Fenster wie **Empfänger** oder **ADS-B** folgen beim passenden Empfang. Die Weltkarte speichert ihre Maximierung im Tab und ihre Größe im separaten Fenster.

Für die automatische Wiederherstellung Pop-ups für die OpenSDR-Seite erlauben. Bei einer Sperre bleibt das Fenster im Tab bedienbar und lässt sich über **↗** erneut öffnen. Die Chrome-Erweiterung ist dafür nicht erforderlich.

## Chrome-Erweiterung für den Fensterfokus

**OpenSDR Fensterfokus** ist optional. Ab Version 1.3.0 fordert die Erweiterung den Fokus an, sobald der Mauszeiger den Inhalt eines OpenSDR-Fensters erreicht. Das gilt für das Hauptfenster und regulär ausgelagerte Fenster einschließlich der Weltkarte. Beim Ziehen mit gedrückter Maustaste bleibt der Fokus unverändert.

In Chrome steht oben in den **Einstellungen** der Button **Fensterfokus für Chrome installieren …**, solange die Erweiterung auf dieser Seite nicht antwortet. Ein Klick lädt `OpenSDR-Fensterfokus.zip` herunter und öffnet die Anleitung. Das Archiv entpacken und den Ordner dauerhaft aufbewahren. Bei bereits installierter Erweiterung zuerst den Websitezugriff prüfen und OpenSDR neu laden.

1. In Chrome `chrome://extensions` in die Adresszeile eingeben.
2. Oben rechts **Entwicklermodus** einschalten und **Entpackte Erweiterung laden** wählen.
3. Den entpackten Ordner `OpenSDR-Fensterfokus` oder im Hauptverzeichnis des Projekts den Ordner [chrome-extension](../chrome-extension) auswählen. Er enthält direkt die Datei `manifest.json`. Auf dem Mac öffnet **⌘⇧G** im Auswahldialog die Pfadeingabe. Bei der oben beschriebenen Installation lautet der Pfad `~/OpenSDR/chrome-extension`.
4. Den OpenSDR-Tab mit **⌘⇧R** neu laden und die separaten Fenster erneut öffnen. Die Erweiterung bleibt an ihrem Speicherort installiert. Der Ordner muss dort erhalten bleiben.

**Funktionstest** – Die Senderliste ohne Umschalttaste aus dem Tab ziehen. Das Hauptfenster und die Liste nebeneinander anordnen. Die Maus ohne Klick abwechselnd über beide Fenster bewegen und jeweils kurz stehen lassen. Die Aktivierung gilt für den Seiteninhalt. Über der Browserleiste oder einem fremden Tab erfolgt kein Wechsel. Für das besondere Vordergrundfenster mit Umschalttaste entscheidet Chrome über den Fokus.

**Senderliste** – Ohne Umschalttaste nutzt das Fenster schon beim Auskoppeln die verfügbare Höhe des Zielbildschirms. Die Breite bleibt erhalten. Beim nächsten Start öffnet OpenSDR die separat gebliebene Liste am gespeicherten Ort. Falls Chrome Pop-ups blockiert, öffnet **↗** in der Kopfzeile der Liste das Fenster. Schließen des Listenfensters holt die Liste dauerhaft ins Hauptfenster zurück. Bei gedrückter Umschalttaste begrenzt Chrome die Größe des Bild-in-Bild-Fensters.

**macOS** – Ab Version 1.1.2 erkennt die Erweiterung auch verspätete Austrittsmeldungen, die Chrome beim Wechsel in ein inaktives Fenster liefert. Wenn dabei bereits eine andere Mac-Anwendung aktiv ist, behält sie den Fokus.

**Kontrolle** – Der Hinweis am angepinnten Erweiterungssymbol zeigt „Verbunden“ an. Nach einem automatischen Wechsel zeigt „Fenster aktiviert“ die gemessene Zeit vom Beginn der Anforderung bis zum Fokusereignis in Millisekunden. Unter **Details → Websitezugriff** genügt die verwendete OpenSDR-Adresse. „Service Worker (Inaktiv)“ in der Erweiterungsverwaltung ist im Leerlauf normal. Bei lokalem Start über HTTP und auf opensdr.io öffnet OpenSDR separate Fenster über `desktop.html`. Ab OpenSDR 2.6.0.20 und Fensterfokus 1.3.0 verbinden sich bereits angemeldete Hauptfenster und ausgelagerte Fenster nach einem Erweiterungsupdate beim Zurückwechseln über die leere Hilfsseite `focus.html` erneut. Der laufende Empfang bleibt dabei erhalten. Beide Dateien müssen neben `index.html` liegen.

Die Erweiterung prüft die Adresse und die OpenSDR-Bedienelemente. Sie unterstützt die App auf `https://opensdr.io/OpenSDR/` (auch mit www), die lokalen Startserver unter `127.0.0.1` und `localhost` auf Port 4173 oder 5173 sowie direkt geöffnete Dateien mit der Endung `/OpenSDR/index.html`. Nur für den direkten Dateistart ist unter **Details → Zugriff auf Datei-URLs zulassen** eine zusätzliche Freigabe erforderlich. Die Erweiterung braucht keinen Zugriff auf den Browserverlauf, speichert keine Daten und sendet nichts an externe Server.

Nach Änderungen an der Erweiterung unter `chrome://extensions` bei **OpenSDR Fensterfokus** das Symbol **Neu laden** anklicken. Bei älteren OpenSDR-Versionen oder wenn „Warte auf OpenSDR“ stehen bleibt, kann das erneute Auskoppeln eines Fensters das Hauptfenster verbinden. Für die Aktualisierung der Anwendung selbst nach Ende des Empfangs Schritt 4 wiederholen. Zum Abschalten die Erweiterung dort deaktivieren und OpenSDR neu laden.

## KiwiSDR ohne eigene Hardware

OpenSDR 2.9.2 benötigt für KiwiSDR nur einen Browser und eine Internetverbindung. Status, Audio und Wasserfall laufen direkt zwischen Browser und Empfänger. Für die Webseite genügt statisches Hosting. Ein Vermittlungsdienst entfällt.

1. **Einstellungen → Quelle → KiwiSDR…** öffnen und das Land wählen.
2. Bei einem verfügbaren Empfänger auf **+** klicken, den Namen prüfen und speichern. Der Empfang startet sofort.
3. Für eine erneute Verbindung den gespeicherten Namen unter **Einstellungen** wählen. Trifft innerhalb von fünf Sekunden kein Audiopaket ein, endet der Versuch.
4. Zum Anzeigen des gesamten Empfangsbereichs auf die Frequenzachse zwischen Spektrum und Wasserfall doppelklicken. Auf einem reinen Audiokanal stehen keine Spektrumsdaten zur Verfügung.

**HTTPS** mit sicheren WebSockets benötigt keine Ausnahme für unsichere Inhalte. Bei Problemen mit **HTTP** öffnet die farbige Schaltfläche in der Kopfzeile die Anleitung für Chrome auf Mac und Windows. Nach einer Änderung der Berechtigung startet **Webseite neu laden** die Prüfung der bisherigen Auswahl erneut und beendet den laufenden Empfang.

Alternativ in der Auswahl **OpenSDR-Kiwi.html** herunterladen und lokal mit Chrome öffnen. Diese Datei enthält die KiwiSDR-Oberfläche und benötigt keinen lokalen Webserver. HTTP bleibt unverschlüsselt. Für ein Update die Datei erneut herunterladen. [Verbindungsarten und Datenschutz](../docs/kiwisdr.md).

## Aktualisieren auf dem Mac

```sh
git -C "$HOME/OpenSDR" pull --ff-only
```

Zum Beenden des bisherigen Servers, Aktualisieren und erneuten Starten:

```sh
zsh "$HOME/OpenSDR/Update.command"
```

Das Skript liegt im Repository-Hauptverzeichnis. Es startet `Start.command` nur nach erfolgreichem Update und beendet keine fremden Programme auf Port 4173. Danach die Anwendung mit **⌘⇧R** neu laden.

Beide Befehle aktualisieren Webseite und Programm gemeinsam. Bei manuell verschobenen Dateien zuerst die [einmalige Umstellung](../MIGRATION.md) durchführen.

## Statisches Hosting

Für die Bereitstellung das Release-Archiv einschließlich Quellen und Lizenztexten entpacken und `index.html` als Startdokument konfigurieren. Die Anwendung benötigt HTTPS oder einen lokalen sicheren Browserkontext. Statisches Hosting genügt für USB, Testsignal und KiwiSDR. Der SDR-Stick steckt am Rechner des Browser-Benutzers. `OpenSDR/dist/` ist ein optionales eigenständiges Anwendungspaket nach einem Entwickler-Build; es enthält nicht die Projektwebseite.

### Optionaler Nutzungszähler auf IIS mit PHP

Der Zähler neben OpenSDR im Fußbereich zeigt links die offenen Hauptfenster und rechts die Gesamtzahl erfolgreicher App-Starts seit Einrichtung des Zählers. Ein Neuladen zählt als neuer Start. Die Projektseite liest die Werte nur. Empfangswechsel und separate Bedienfenster zählen nicht mit.

1. Im Stammverzeichnis der Website `usage.php`, `web.config` und den Ordner `App_Data` aus dem Release bereitstellen. Für den Zähler muss IIS PHP über FastCGI ausführen können.
2. Dem ausführenden PHP-Konto ausschließlich für `App_Data` das Recht **Ändern** erteilen. Der Ordner ist in `web.config` für Browserzugriffe gesperrt. Die Datei `App_Data/usage.json` bei Updates erhalten und in die Sicherung einbeziehen.
3. `/usage.php` im Browser aufrufen. Vor dem ersten Start lautet die Antwort `{"active":0,"total":0}`. Das Öffnen der Anwendung in einem neuen Tab erhöht beide Werte. Der Fußbereich aktualisiert sich bei Sichtbarkeit alle 20 Sekunden.

Pro Hauptfenster wird eine zufällige Kennung im Arbeitsspeicher erzeugt. Solange das Fenster geöffnet ist, meldet es sich alle 45 Sekunden beim eigenen Server. Nach einem Verbindungsabbruch fällt es nach 150 Sekunden aus der aktiven Anzahl. Die nächste Anfrage entfernt abgelaufene Einträge. Hintergrundtabs im Tiefschlaf können bis zur nächsten Meldung fehlen. Der Zähler erfasst weder Empfangsinhalte noch eindeutige Personen. Lokale Dateien und der mitgelieferte Python-Testserver melden keine Starts an die Projektseite. Ohne verfügbaren PHP-Zähler bleibt die Anzeige leer.

## NAVTEX, APRS und HFDL

Alle drei Decoder laufen direkt im Browser. Unter **Einstellungen → Quelle** stehen lokale USB-Empfänger, KiwiSDR für den Fernempfang und das Testsignal zur Verfügung.

- **NAVTEX** · In **See- und Binnenfunk → NAVTEX** einen Eintrag wählen. DDH49 Pinneberg sendet auf 490 kHz auf Deutsch, DDH51 auf 518 kHz auf Englisch. Der Zeitplan verwendet UTC. **Umschalt+N** aktiviert den Decoder auf der eingestellten Frequenz. Die Anzeige dient nur der Beobachtung.
- **APRS** · **P** wählt in Europa für den lokalen Empfang 144,800 MHz FM, bei KiwiSDR 10,1476 MHz USB, sofern kein APRS-Kanal eingestellt ist. Der Decoder erkennt AX.25 mit 1200 Baud auf FM oder 300 Baud auf SSB. LoRa-APRS und 9600 Baud werden nicht unterstützt.
- **HFDL** · In **Flugfunk → HFDL** eine Frequenz einer Bodenstation wählen. **H** stellt außerhalb eines bekannten Kanals 8,942 MHz USB ein. Der Decoder verarbeitet jeweils einen Kanal. Grün markiert die zuletzt von Bodenstationen als aktiv gemeldeten Frequenzen. Diese Markierung ist keine Empfangsgarantie.

Beim Wechsel des Empfängers bleiben Bereich, Band, Suche, Filter, Sortierung und Listenposition erhalten. Eine Meldung ohne Koordinaten kann in der Empfangsliste erscheinen, ohne einen Punkt auf der Karte zu erzeugen.

## AIS auf beiden Schifffahrtskanälen

1. Einen RTL-SDR oder RSPduo mit einer für 162 MHz geeigneten Antenne anschließen. Unter **Einstellungen → Quelle** USB wählen. Die AIS-Frequenzen liegen außerhalb des KiwiSDR-Empfangsbereichs.
2. **I** drücken oder in der Senderliste **AIS 1** oder **AIS 2** wählen. **Empfang starten** empfängt beide Kanäle gleichzeitig auf 161,975 und 162,025 MHz.
3. Einen Schiffsnamen mit Position anklicken. Die [Weltkarte](../screenshots/map-ais.jpg) zeigt die gemeldeten Positionen und die Fahrtrichtung. Sie ist keine Navigationskarte.

## WFAX auf Kurzwelle

1. Einen KiwiSDR oder einen kurzwellentauglichen USB-Empfänger wählen und den Empfang starten.
2. In der Senderliste nach **WFAX** suchen, zum Beispiel **DDH3 Pinneberg** auf 3.853,1 kHz wählen. Der Decoder verwendet das obere Seitenband und den Audiofilter **Wetterfax**.
3. Auf das Startsignal warten oder bei einer laufenden Sendung mit **▶** einsteigen. Die Zeitangaben im Sendeplan sind in UTC. Sie können von der tatsächlichen Übertragung abweichen.
4. **PNG** speichert den aktuellen Bildstand. **Automatisch speichern** sichert die Karte bei erkanntem Bildende. Für mehrere Bilder kann eine Browserfreigabe für automatische Downloads erforderlich sein.

## ADS-B mit USB-Empfänger

1. RTL-SDR oder RSPduo mit geeigneter Antenne anschließen. Unter **Einstellungen → Quelle** USB wählen. Die ADS-B-Frequenzen liegen außerhalb des KiwiSDR-Empfangsbereichs.
2. **B** drücken oder in **Flugfunk → ADS-B** den Kanal **1090 MHz** (1090ES) bzw. **978 MHz** (UAT, USA) wählen. OpenSDR verarbeitet jeweils einen Kanal mit 2,4 MS/s.
3. **Empfang starten**. Die Dekodierung läuft direkt aus dem I/Q-Signal. Das eingeklappte Audiofenster ist in dieser Betriebsart normal.
4. Eine türkisfarbene Flugkennung anklicken, um die Weltkarte auf das Flugzeug zu zentrieren. Die [Beispiele](https://opensdr.io/#adsb) zeigen synthetische Signale. Beim Überfahren realer Einträge kann OpenSDR die ICAO-Adresse für Zusatzdaten an ADSBDB senden. Der Empfang funktioniert auch ohne diese Abfrage.

## Decoder mit Testsignalen prüfen

Unter **Einstellungen → Quelle → Testsignal** eine der folgenden Frequenzen und die zugehörige Betriebsart einstellen und den Empfang starten.

| Betriebsart | Frequenz | Ergebnis des synthetischen Tests |
| --- | --- | --- |
| SSTV | 14,230 MHz | Robot-36-Farbbild nach etwa 37 Sekunden. **PNG ↓** speichert das Bild. |
| DCF77 | 77,5 kHz | Nach etwa 63 Sekunden erscheinen Datum, MEZ und UTC des Testsignals. |
| DGNSS | 293,5 oder 284 kHz | Teststation 1001 mit 100 oder 200 bit/s und RTCM-2-Nachrichten der Typen 9 und 16. |
| NAVTEX | 518 kHz | Die Testmeldung ZE01 erscheint mit dem Text OPENSDR NAVTEX TEST 12345. |
| APRS | 144,800 MHz | TEST1-9 und TEST2 senden Positionen für die Weltkarte. |
| HFDL | 8,942 MHz | Der Testflug TST001 meldet über ADS-C 35.000 ft, 480 kn und 90°. |
| AIS | 162 MHz | Die Testschiffe DEMO BASEL und DEMO RHEIN erscheinen in der Liste und auf dem Rheinseitenkanal. |
| WFAX | 7.878,1 kHz | Graustufenbild mit Start- und Stoppsignal. |
| ADS-B | 1090 oder 978 MHz | TEST1234 (ABCDEF) mit 10 000 ft, 156 kt und 50° Kurs. Ein Klick auf den Eintrag zeigt das Flugzeug bei 47,94° N und 7,68° E auf der Weltkarte. |

**CW** öffnet beim ersten dekodierten Zeichen ein Textfenster. Für Funkfeuer unter **Flugfunk → NDB** bleibt **AM** aktiv. Erst die empfangene Morsekennung zusammen mit der Frequenz erlaubt die Zuordnung zum Standort. Die [Aufnahmen auf der Webseite](https://opensdr.io/#decoder) für CW und NDB stammen aus separaten synthetischen Decodertests.

**SSTV automatisch speichern** · Unter dem Bild **Autospeichern** einschalten. Bei erkanntem Bildendesignal oder nach der letzten Zeile wartet der Decoder kurz auf eine CW- oder FSK-Kennung. Das funktioniert auch bei Teilbildern. Ist das Rufzeichen lesbar, steht es im Dateinamen. Andernfalls wird das Bild ohne Rufzeichen gespeichert. Für mehrere Bilder gegebenenfalls automatische Downloads für OpenSDR erlauben. **PNG ↓** lädt das aktuelle Bild sofort herunter.

SSTV unterstützt analoge Verfahren. Rauschen und schwankende Tastgeschwindigkeit können bei CW zu Fehlzeichen führen. Die DGNSS-Anzeige dient ausschließlich zur Beobachtung. Die Signalqualität erlaubt keine Aussage zur Positionsgenauigkeit.

## FT4 und FT8 ohne Funkempfänger testen

1. **Einstellungen → Quelle → Testsignal** wählen und auf **5,357 MHz** abstimmen.
2. **FT4 / FT8** wählen und **Empfang starten** anklicken. Auch die Tasten **4** und **8** starten die gemeinsame Betriebsart.
3. Das Fenster öffnet sich mit der ersten lesbaren Meldung. Das Testsignal enthält FT4 bei **750 Hz** und FT8 bei **1.800 Hz**. Der Balken kann schon vorher die Synchronqualität anzeigen.
4. Zum Filtern ein Rufzeichen anklicken oder `FT8 CQ` eingeben. **Esc** hebt die Filterung auf.

Bei Funkempfang die passende Frequenz in der Senderliste wählen. Beide Decoder verarbeiten das gefilterte Audio auch bei stummgeschalteter Wiedergabe. Ein zusätzlicher Decoder ist nicht erforderlich. [Empfangsfrequenzen](BANDPLAN.md#ft4-und-ft8) · [Bedienung und Grenzen](README.md#ft4-und-ft8)

## RTTY ohne Funkempfänger testen

Unter **Einstellungen → Quelle** das **Testsignal** wählen. Auf **147,3 kHz** abstimmen, mit **R** auf **RTTY** schalten und den Empfang starten. Nach den ersten decodierten Zeichen öffnet sich das RTTY-Fenster. Für den Empfang von DDH47 über Funk ist ein Empfänger mit Langwellenabdeckung und geeigneter Antenne nötig. Die Decodierung erfolgt im Browser.

## Weltkarte

**W** öffnet die Weltkarte. Bei ADS-B, HFDL, AIS und APRS zeigt die Übersicht alle empfangenen Positionen der gewählten Betriebsart. Ohne Positionsdaten bleibt die ganze Erde sichtbar. Das Globussymbol im Flugfunk- oder AIS-Fenster schaltet die MUF für diese Ansicht aus. Beim Schließen gilt wieder die bisherige Auswahl.

**Gewässer**, **Städte** und **Regionen** sind einzeln schaltbar. Je nach Zoom kommen zu den Hauptstädten weitere Städte und zu den Bundesländern feinere Verwaltungsgrenzen hinzu.

Die Karte öffnet sich unter **Einstellungen → Weltkarte…** direkt unter **Umkreis (km)** oder über den Punkt in der Bandwahl. Für aktuelle MUF(3000)- und foF2-Daten benötigt der Browser eine HTTPS-Verbindung zu [prop.kc2g.com](https://prop.kc2g.com/about/). Die Karte ist ohne Locator nutzbar. Mit Locator kommen die farbige Bandbewertung, Peilung und Entfernung hinzu. Der Locator bleibt lokal. Die mitgelieferten Senderlisten funktionieren auch ohne Kartendaten.

Bei fehlenden aktuellen MUF-Messdaten nutzt OpenSDR das aktuelle Modell von NOAA WAM-IPE. Der Browser benötigt dafür Zugriff auf `services.swpc.noaa.gov`. Der lokale Python-Server kann die Rohdaten von `nomads.ncep.noaa.gov` abrufen. Bei statischem Hosting schätzt der Browser die Werte aus der NOAA-Karte. Gespeicherte Daten bleiben bei einem Ausfall sichtbar. Eine rote UTC-Uhrzeit kennzeichnet einen Stand älter als eine Stunde.

Der Schalter **FT4 / FT8** ist anfangs ausgeschaltet. Er zeigt Stationen mit empfangenem Locator. Beim Überfahren eines Rufzeichens erscheinen die Gegenstationen als türkisfarbene Großkreislinien. Dafür sind eine direkt adressierte Meldung und die Locator beider Stationen erforderlich. Das Testsignal allein liefert dafür nicht alle Standorte. Die Kontaktlinien entstehen lokal aus der Empfangsliste. Das Weltkugel-Symbol öffnet die Karte mit dem aktuellen Filter. Bei einem vollständigen Rufzeichen erscheinen die Kontakte sofort. Standorte können aus anderen der letzten 1.000 Meldungen stammen. **Esc** löscht den Filter und schließt bei leerem Filter die Karte.

Für die optionale Anzeige **WSPR** benötigt der Browser Zugriff auf `db1.wspr.live`. Die Abfrage erfolgt bei sichtbarer Weltkarte alle fünf Minuten und übermittelt weder den eigenen Locator noch die eingestellte Frequenz.

## DX-Cluster und Amateurfunk-Baken

Für aktuelle DX-Spots ist Internetzugang erforderlich. Senderliste, Radioskala und Weltkarte teilen sich eine Abfrage, die bei Bedarf alle 30 Sekunden erfolgt. Der Anbieter erhält die IP-Adresse der Verbindung. Suchtext, Locator und eingestellte Frequenz werden dabei nicht übertragen. Bei Netzfehlern verlängert sich der Abstand zwischen den Abrufen. Das Bakenverzeichnis ist im Paket enthalten. Für die Anzeige des laufenden IBP-Sendeplatzes sollte die Rechneruhr sekundengenau gehen. [Quellen und Lizenzen](THIRD_PARTY_NOTICES.md)

## Feste Version 2.9.2 installieren

Das [Release 2.9.2](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.9.2) enthält die Projektwebseite im Hauptverzeichnis und die startfertige Anwendung unter `OpenSDR/index.html` samt `OpenSDR/assets/` und `OpenSDR/vendor/`. Ältere Releases bis einschließlich 2.1.1 behalten ihre frühere Verzeichnisstruktur.

1. Unter **Assets → Source code (zip)** herunterladen und vollständig entpacken.
2. Im entpackten Hauptverzeichnis `index.html` in Chrome/Edge öffnen und den Startbutton verwenden oder lokal mit `zsh Start.command` starten. Unter Windows: `py -3 OpenSDR/scripts/serve.py --root .`, danach `http://127.0.0.1:4173/` öffnen. Die Anwendung lässt sich auch direkt über `OpenSDR/index.html` öffnen.

**Neue Decoder ausprobieren** · Unter **Einstellungen → Quelle → Testsignal** lassen sich DRM, DMR und STANAG ohne USB-Empfänger testen. Für DMR-Funkempfang ist ein RTL-SDR oder RSPduo erforderlich. DRM30 funktioniert auch mit KiwiSDR, soweit die I/Q-Bandbreite des Empfängers ausreicht. DRM+ auf UKW ist nicht enthalten. Verschlüsselte Inhalte bleiben verschlüsselt.

Beim Aktualisieren auf dem Webserver die Projektwebseite, den Ordner `screenshots/` und die Anwendung zusammen austauschen. Für die separaten Fenster und die Chrome-Erweiterung gehören `desktop.html` und `focus.html` neben die `OpenSDR/index.html`. Auch `OpenSDR/assets/OpenSDR-Fensterfokus.zip` und die neuen Decoderdateien im Ordner `OpenSDR/assets/` mitkopieren. Die Senderliste und die Radioskala laden ihre Daten aus dem mitgelieferten Ordner `OpenSDR/assets/`. Die Sendepläne von EiBi und HFCC sind bereits enthalten. Für die Suche das Fenster **Bandwahl / Senderliste** aufklappen. Unter **Einstellungen → Radioskala** lässt sich die Anzeige ein- und ausschalten.

Alternativ einen getrennten Checkout der festen Version anlegen:

```sh
git clone --branch v2.9.2 --depth 1 https://github.com/UlrichThiess/OpenSDR.git opensdr-2.9.2
```

Die Kopfzeile zeigt die installierte Version sowie das Ergebnis der Updateprüfung. Bei einer Git-Installation bleibt `main` auf dem aktuellen Release. Für vierstellige Zwischenstände kann mit `git clone --branch develop https://github.com/UlrichThiess/OpenSDR.git OpenSDR-Entwicklung` eine separate Kopie angelegt werden. `Update.command` unter macOS und `git pull --ff-only` aktualisieren jeweils den gewählten Branch. Vor einer Umstellung unter **Einstellungen → Sichern…** sichern. Bei einem Wechsel der Browseradresse die Sicherung unter **Laden…** importieren.

## Bedienung

- **Amateurfunk-Relais** – Ein Klick in der Senderliste oder Radioskala wählt die Ausgabe. Die letzte Zeile im Erklärungsfenster zeigt für jede Eingabe den Versatz zur Ausgabe und die Eingabefrequenz, etwa **-7.6 MHz : 431.000 MHz**. Im Rechtsklickmenü des Relais ist jedes Frequenzpaar einzeln wählbar. **Plus auf dem Ziffernblock** wechselt direkt zwischen Ausgabe und gewählter Eingabe. Ohne Auswahl gilt die erste Eingabe. Zum Zurückschalten steht auch **Ausgabe … MHz** im Rechtsklickmenü. Die normale Plustaste bleibt frei.
- **Unbestätigte Frequenzen** sind im Rechtsklickmenü markiert und müssen dort einmal ausgewählt werden. Danach schaltet Plus auf dem Ziffernblock zurück und wieder zur gewählten Frequenz. Historische Angaben kennzeichnen auch frühere Standorte und Testbetrieb. Bei Simplex und ungeklärten Frequenzpaaren entfällt das Umschalten.

- **RDS-Sendername:** Der vollständig empfangene und bestätigte Sendername steht mittig in der Fensterkopfzeile, auch bei eingeklapptem Fenster. Beim Senderwechsel wird er bis zur erneuten Bestätigung geleert.

- **Werbung Stumm:** Den Schalter in der Kopfzeile aktivieren. Neue vollständige RDS-Meldungen mit dem Wort „Werbung“ schalten bis zur nächsten vollen oder halben Stunde stumm; der Empfang läuft weiter. Die Funktion wertet Radiotext aus und erkennt keine Werbung im Audiosignal.
- **RDS- und TMC-Zähler:** Rechts im Fenstertitel steht die aktuelle Meldungsanzahl. RDS zählt ohne gespeicherte Titel/Interpreten; TMC zeigt bei gewählter Region **Angezeigte Meldungen / Gesamtanzahl**, sonst nur die Gesamtanzahl. Ausländische Meldungen und Meldungen ohne Ortszuordnung zählen zur ersten Zahl mit. Ohne Meldungen bleibt die Anzeige verborgen.
- **Diagrammeinstellungen:** Rechtsklick öffnet das Menü **Spektrum** oder **Wasserfall**. Im HF-Bereich enthalten beide Menüs einen gemeinsamen Zoom: Änderungen im Spektrum, Wasserfall oder per Mausrad/Tastatur gelten automatisch für beide Ansichten. Das HF-Spektrum bietet zusätzlich Glättung und Spitzenwerte, der HF-Wasserfall seine Geschwindigkeit. Im Audiofenster gibt es keine Zoomauswahl im Menü: Das Audiospektrum bietet Glättung und Spitzenwerte, der Audiowasserfall nur Geschwindigkeit. Die gemeinsamen Audioachsen bleiben direkt verstellbar; die Pegelskala gilt zugleich für Kurvenhöhe und Wasserfallfarben. **Umschalt+F10** oder die Menütaste öffnet das Menü im fokussierten Diagramm; **X**, **Escape** oder ein Klick außerhalb schließt es. Die oberen Zoomanzeigen und die zusätzliche Live-Signal-Anzeige entfallen. Die Werte werden im Browser und in JSON-Sicherungen gespeichert.

- Das Standardlayout verwendet **fünf gleich breite Grundspalten**. Links liegen Abstimmung, Favoriten, Betriebsart, DAB, DVB-T / T2, RDS, TMC und Empfänger. Spektrum und Wasserfall belegen die Spalten 2 bis 4. Rechts folgen Audio, Bandwahl / Senderliste, FT4 / FT8, RTTY, CW, SSTV, WFAX, NAVTEX, DCF77, DGNSS, ADS-B / HFDL, AIS, APRS und DVB · Video. Bereits gespeicherte Anordnungen bleiben erhalten. **Einstellungen → Layout zurücksetzen** stellt den Standard wieder her.
- **Abstimmung**, **Betriebsart**, **Empfänger**, **Bandwahl / Senderliste** und **Favoriten** sind eigene Fenster. Jedes lässt sich unabhängig verschieben.
- **Audio:** Rechts oben zeigt ein eigenes Fenster **Pegel**, **Spektrum** und **Wasserfall** für das demodulierte Audio (standardmäßig 50 Hz–20 kHz). Standard ist die **Balkenanzeige**. Der wählbare Zeigerbogen nutzt nahezu die gesamte Fensterbreite und zeigt den Pegel in dBFS; sein Drehpunkt liegt außerhalb des Ausschnitts. Der kräftige Farbbogen wird von der Zeigerspitze direkt überstrichen. Ein Klick auf die Pegelanzeige wechselt zwischen Zeiger und Balken; die Auswahl bleibt lokal und in JSON-Sicherungen gespeichert. Das Fenster lässt sich verschieben, einklappen und in der Höhe anpassen. Der **Trenner zwischen Spektrum und Wasserfall** stellt deren Höhenverhältnis ein; die Aufteilung bleibt beim Vergrößern und nach einem Neustart erhalten. Das Audiofenster hat standardmäßig seine Mindesthöhe von 420 Pixeln. Bei Mindesthöhe ist der Trenner gesperrt; Ziehen, Tastatur und Doppelklick verändern dann auch das gespeicherte Verhältnis nicht.
- **Favoriten:** Das **+** rechts in der Kopfzeile speichert die aktuelle Frequenz samt Betriebsart unter einem Namen. Das Fenster passt seine Höhe dem Inhalt an und benötigt keinen Höhengriff. Es gibt keine vorgegebenen Favoriten; beim ersten Start ist die Liste leer. Eigene Einträge und ihre Reihenfolge bleiben lokal gespeichert. **Rechtsklick / F2** auf einen Favoriten öffnet den Bearbeitungsdialog für Name, Frequenz in MHz und Betriebsart. **Speichern** übernimmt die Korrektur an derselben Listenposition; **Abbrechen / Escape** verwirft sie. Einträge lassen sich innerhalb des Fensters durch Ziehen umsortieren; Loslassen außerhalb des Favoritenfensters entfernt den Eintrag. **Escape** bricht ab. Mit **Alt + Pfeiltasten** kann der fokussierte Favorit ebenfalls umsortiert, mit **Entf** entfernt werden.
- Den **Fenstertitel** ziehen: Ein türkisfarbener Rahmen zeigt den Zielplatz, und die anderen Fenster ordnen sich schon beim Ziehen neu an. Loslassen übernimmt sofort die sichtbare Vorschau; ein Warten vor dem Loslassen ist nicht nötig. **Escape** oder Loslassen außerhalb eines Bereichs verwirft die Verschiebung.
- Tastaturalternative am fokussierten Fenstertitel: **Alt + ← / →** wechselt die Spalte, **Alt + ↑ / ↓** ordnet innerhalb des Bereichs um, **Alt + Pos1/Ende** dockt oben/unten über die volle Breite an.
- Wird das letzte Fenster aus einer Außenspalte gezogen, klappt diese zusammen und die Mitte verbreitert sich. Zum Wiederöffnen ein Fenster an den linken oder rechten Außenrand ziehen. Die Vorschau stellt die gespeicherte Seitenbreite wieder her.
- Für die volle Breite den Griff **ganz an den oberen oder unteren Rand** des Arbeitsbereichs ziehen. Für eine Ablage nur auf Mittelbreite den Griff **innerhalb der Mitte unter das letzte Fenster**, etwas oberhalb des unteren Außenrands, ziehen. Der Rahmen zeigt vor dem Loslassen die tatsächliche Breite. Leere Andockbereiche bleiben unsichtbar.
- Die **linke und rechte Trennlinie** ziehen, um die beiden Seitenbreiten unabhängig einzustellen. Alternativ die jeweilige Trennlinie mit Tab fokussieren und **← / →** verwenden. **Pos1/Home** setzt diese Seite auf ihre Standardbreite zurück. Auf kleinen Bildschirmen wird die Breite automatisch begrenzt, damit die Mitte lesbar bleibt.
- **Abstimmung, Betriebsart, Empfänger und Favoriten** passen ihre Höhe automatisch an den Inhalt an. Der große Pfeil vor jedem Fenstertitel klappt den Inhalt aller Fenster ein/aus. Eingeklappt bleibt nur der Titel sichtbar; die zuvor eingestellte Höhe bleibt erhalten.
- **Fensterhöhe:** Spektrum, Wasserfall, RDS, DAB, Audio und Bandwahl / Senderliste haben unten einen mittigen Griff. Diesen nach oben/unten ziehen. Per Tastatur: Griff mit Tab fokussieren, **↑ / ↓** verändert die Höhe, **Pos1/Home** setzt sie zurück. Bei kleiner Fensterhöhe bleibt der Inhalt scrollbar. Ein neu angedocktes Fenster wird innerhalb seiner Spalte sichtbar gehalten.
- Schmale Fenster zeigen die Bereiche untereinander. Anordnung und Fensterhöhen bleiben gespeichert. **Einstellungen → Layout zurücksetzen** stellt die ursprüngliche Anordnung wieder her. Rechts steht FT4 / FT8 direkt über RTTY. Unter **Einstellungen → Alle Fenster** lassen sich auch die zur aktuellen Betriebsart ausgeblendeten Fenster einblenden.
- **Bandwahl / Senderliste** bietet zwei Auswahlfelder. Ein Wechsel unter **Bereich** öffnet das Bandmenü und grenzt die Auswahl ein. Empfang und Senderliste bleiben bis zur Bandwahl unverändert. Die Wahl eines Bands stimmt den Empfänger direkt auf die Bandmitte oder die hinterlegte Kanalfrequenz ab, stellt Betriebsart, Filterbreite und Zoom ein und schaltet den Listenfilter **Spektrum** aus. Breite Bänder lassen sich durch Ziehen im Spektrum erkunden. Für Kurzwelle ist ein geeigneter HF-Eingang oder Direct Sampling erforderlich. [Bandbereiche und Quellen](BANDPLAN.md).
- **Einstellungen → Radioskala** blendet unten im Signal-Wasserfall die Skala ein oder aus. Sie ist anfangs eingeschaltet. Die Rahmen kennzeichnen mögliche Sender, ihre Breite ist ein Richtwert. Ein Klick auf den Signalrahmen oder den Namen stellt Frequenz und Betriebsart ein. Ziehen verschiebt den Ausschnitt. Nur überlappende Frequenzbereiche stehen in bis zu drei Zeilen übereinander. Die untersten Zeilen bleiben für Band, Betriebsart und eine Leerzeile reserviert. Im deutschen Profil sind CB 1–80 und DVB-T/T2 21–48 enthalten. Ein Klick auf einen TV-Kanal aktiviert die automatische Erkennung von DVB-T und DVB-T2. Türkis markiert die eingestellte Frequenz. Die unterste Zeile zeigt die Bänder, darüber stehen typische Betriebsarten. Bei Platzmangel hilft ein größerer Zoom. Über einem nicht gewählten Sender färben sich Name, Verbindungslinie und Rahmen türkis. Bei dicht belegten Frequenzen ordnet die Skala die Namen so an, dass möglichst viele Linien frei bleiben.
- **Signalauflösung** folgt beim Zoomen der nächsten logarithmischen Stufe. Die Zoomfaktoren 1×, 2×, 4×, 8×, 16× und 32× verwenden 1024, 2048, 4096, 4096, 8192 und 16384 FFT-Punkte. Eine manuelle Auswahl im Spektrummenü bleibt bis zur nächsten Zoomänderung erhalten. Bei KiwiSDR bestimmt der entfernte Empfänger die Auflösung. Beim Wechsel der Abtastrate bleiben bereits empfangene Frequenzbereiche in 2D, 3D und im Wasserfall erhalten.
- **HF-Zoom** verändert den sichtbaren Ausschnitt. Das 2D-Spektrum und jede Zeile des Signal-Wasserfalls behalten die Pegel der gesamten empfangenen Bandbreite. Ein Doppelklick auf die Frequenzachse zeigt das ganze Empfangsband sofort wieder an, auch nach einem Empfangsstopp.
- **Senderliste** durchsucht auch die mitgelieferten Orts- und Kanaldaten bei ausgeschalteter Skala. Im deutschen Profil eignen sich etwa `EDDF`, `Schleuse Iffezheim` oder `CB 23` als Suchbegriffe. Weitere Treffer erscheinen beim Scrollen. Der Schalter **Zeitplan** blendet inaktive Sender anhand der UTC-Zeit aus. Bei aktiven Sendern bleiben alle Sendezeiten im Erklärungsfenster erhalten. In DAB zeigt die ungefilterte Liste zunächst die empfangenen Programme. Eine Suche berücksichtigt auch das Verzeichnis.
- Das Suchfeld in **Bandwahl / Senderliste** filtert auch die Beschriftung der Radioskala. Namen auf derselben Frequenz teilen sich einen Rahmen. Bei wenig Platz verteilen sich die Beschriftungen auf mehrere Zeilen. Das Erklärungsfenster zeigt die Namen untereinander und darunter Zielfrequenz und Betriebsart. Bei Platzmangel bleiben auch die Rahmen ohne Beschriftung anklickbar. [Datenumfang und Grenzen](BANDPLAN.md)
- **Frequenzziffern:** Der erste Klick auf eine inaktive Ziffer wählt nur die Stelle. Erst weitere Klicks stimmen ab: oben +1, unten −1, jeweils mit Übertrag. Die türkis markierte Stelle bestimmt das Raster für Klicks in Spektrum und Wasserfall. Bei gewählter 100-Hz-Stelle wird die angeklickte Frequenz auf 100 Hz gerundet. Ist der Schritt mindestens so groß wie der sichtbare Frequenzbereich, gilt die genaue Klickposition.
- **Frequenzskalen:** Beide Diagramme sind gleich breit und zeigen Haupt- sowie Zwischenstriche. Beim Zoomen wird die Unterteilung genauer. Die Farbskala steht rechts am Wasserfall (unten schwach, oben stark). Das **Farbband ziehen** verändert den Kontrast: nach oben mehr, nach unten weniger. Die weiße Markierung zeigt den Kontrastwert. **Doppelklick** setzt ihn auf 100 %, **↑ / ↓** verändert ihn in 5-Prozent-Schritten; Pos1/Ende wählt 50/200 %.
- **Spektrum/Wasserfall:** linke Maustaste ziehen verschiebt die Anzeige, ein kurzer Klick wählt die Frequenz. Handzeiger zeigt die Ziehfunktion. Das Mausrad zoomt beide Ansichten gemeinsam in kleinen Stufen (Faktor √2). Kleine Radimpulse werden gesammelt und schnelle Folgen gedämpft. Alternativ im fokussierten Diagramm **+ / −** verwenden; **Pos1/Home** setzt den Zoom auf 1×. Der aktuelle Faktor ist im Rechtsklick-Menü ausgewählt.
- **Tastatur:** an einer Ziffer ↑ / ↓ zum Abstimmen, ← / → zum Wechseln der Stelle; im fokussierten Diagramm ← / → zum Abstimmen. Für freie MHz-Eingabe die Frequenzziffern mit der **rechten Maustaste** anklicken oder **F2** drücken. **Enter** oder Verlassen des Felds übernimmt eine gültige Frequenz, **Escape** bricht ab. Komma und Punkt sind als Dezimalzeichen möglich.
- **Glättung** steuert die Spektrumkurve. Standard ist **Schnell**; die Pegelskala folgt Änderungen mit fünf Sekunden Zeitkonstante. Der Wasserfall zeigt aktuelle Werte in einer eigenen Farbskala im ICOM-Stil.
- **Spitzenwerte:** Die Auswahl im Rechtsklick-Menü des Spektrums bietet **10 Sek., 20 Sek., 30 Sek., ∞ und Aus**; Standard ist **Aus**. **∞** hält die Spitzenwerte unbegrenzt, bis die Messung zurückgesetzt wird. Die gelbe Spitzenlinie übernimmt neue Signalspitzen sofort und sinkt innerhalb der gewählten Zeit zur aktuellen Spektrumkurve zurück. Bei konstantem Pegel erfolgt das Absinken linear. Neue höhere Spitzen beginnen die Zeit je Frequenz erneut. **Aus** blendet die Spitzenlinie aus. Ein Wechsel der Zeit, Frequenz-, Zoom-/Abtastratenwechsel oder ein neuer Empfangsstart beginnt eine neue Messung. Die Auswahl bleibt lokal und in JSON-Sicherungen gespeichert. Alte Sicherungen mit eingeschalteten Spitzenwerten werden als **∞** übernommen; eine gespeicherte ausgeschaltete Anzeige bleibt **Aus**.
- **UTC im Wasserfall:** Frequenz- und Audiowasserfall zeigen alle fünf Sekunden eine dünne weiße Linie mit der Uhrzeit links darüber (weiterhin UTC, ohne ausgeschriebenen Zusatz), an den UTC-Sekunden 00, 05, 10 usw. Die Markierungen wandern mit der Historie nach unten. Beim Abstimmen bleiben die Uhrzeiten links.
- **Spektrumpegel:** Rechts steht der relative FFT-Pegel in dB. Die Y-Achse hat drei Griffbereiche: **oberes Drittel** ändert nur den oberen Grenzwert, **unteres Drittel** nur den unteren und **Mitte** verschiebt beide gemeinsam. Die Startzone bleibt während des Ziehens aktiv; die Grenzen halten mindestens 10 dB Abstand. Manuell gewählte Grenzen bleiben fest und werden lokal sowie in JSON-Sicherungen gespeichert. **Doppelklick / Pos1** stellt die automatische Pegelnachführung wieder her. Per Tab eine Zone wählen: **↑ / ↓** ändert sie um 1 dB, **Bild ↑ / ↓** um 5 dB; **Escape** bricht einen laufenden Zug ab. Die Anzeige ist keine kalibrierte dBm-Messung.

UTC und lokale Systemzeit werden gleichzeitig oben angezeigt, auch auf schmalen Bildschirmen. Die lokale Uhr folgt der Zeitzone des Browsers/Systems einschließlich Sommerzeit. Der Senderzeitplan verwendet weiterhin UTC.

## Neue Anzeige- und Bandwahloptionen

Im Rechtsklick-Menü des Wasserfalls bestimmt **Schnell / Normal / Langsam** den Vorschub (40 / 20 / 8 Bildschirm-Pixel pro Sekunde). Standard ist **Normal** mit 20 Bildschirm-Pixeln pro Sekunde. Beim Abstimmen bleiben frühere Messwerte im überlappenden Empfangsbereich ihrer Frequenz zugeordnet. Zoomen und Änderungen der Fenstergröße erhalten den Verlauf. Auch beim Wechsel der Abtastrate bleiben die empfangenen Zeilen erhalten. Ein Neustart des Empfangs oder ein Sprung in ein Empfangsband ohne Überschneidung löscht den Verlauf.

Das Empfangsland wird automatisch ermittelt. Bei KiwiSDR hat der bekannte Empfängerstandort mit passendem Bandplan Vorrang. Die Skala und die Senderliste verwenden die gleichen Ortsdaten. Details und Grenzen der Abdeckung stehen in [BANDPLAN.md](BANDPLAN.md).

**Deutsch, Englisch, Französisch, Italienisch, Spanisch, Niederländisch, Polnisch und Portugiesisch:** Die erste unterstützte Sprache in der Sprachliste des Browsers bestimmt die Oberfläche. Ohne passende Sprache wird Englisch verwendet. Nach einer Änderung im Browser neu laden. Eine manuelle Länderwahl bleibt beim Sprachwechsel erhalten.

## Pegel, Spektrum und Wasserfall im Audiofenster

Der geglättete RMS-Pegel wird nach Demodulation und Rauschsperre, vor dem Lautstärkeregler gemessen; Lautstärke null lässt die Anzeige weiterlaufen. Beide Stereokanäle werden über ihre Leistung gemittelt, damit gegenphasige Signale sich nicht auslöschen. Die Skala reicht von −60 bis 0 dBFS; der Zahlenwert kann auch kleinere Werte anzeigen. 0 dBFS entspricht digitaler Vollaussteuerung, keiner HF-Messung in dBm. Ein roter Rahmen kennzeichnet Samples ab Vollaussteuerung; im Balkenmodus zeigt ein weißer Strich zusätzlich den Spitzenpegel.

Das logarithmische Audiospektrum zeigt eine FFT mit Hann-Fenster und Amplitudenpegel in dBFS. Die **Y-Achse rechts** wird wie beim Frequenzspektrum bedient: im oberen Drittel nur den oberen Grenzwert ändern, im unteren Drittel nur den unteren, in der Mitte beide gemeinsam verschieben. Doppelklick oder Pos1 stellt −90 bis 0 dBFS wieder her. Jede Zone ist per Tab erreichbar; Pfeiltasten ändern den gewählten Bereich um 1 dB, Bildtasten um 5 dB. Escape bricht einen Zug ab. Beide Grenzwerte bleiben gespeichert. Die Glättung folgt der Auswahl im Frequenzspektrum. Bei einem Sinuston liegt dessen FFT-Spitze etwa 3 dB über seinem RMS-Pegel. Ohne Empfang bleibt die Spektrumanzeige leer. Für die Analyse wird kein Mikrofon benötigt.

**Audio-Frequenzachse:** An der X-Achse von Spektrum oder Wasserfall ziehen: links nur die untere Frequenzgrenze, rechts nur die obere, in der Mitte den gesamten logarithmischen Ausschnitt. Spektrum und Wasserfall übernehmen jede Änderung gemeinsam. Der Bereich ist zwischen 20 Hz und 20 kHz einstellbar, mit mindestens 50 Hz Abstand; Doppelklick oder Pos1 setzt ihn auf 50 Hz bis 20 kHz zurück. Per Tab eine Zone wählen und mit ←/→ fein oder Bild ↑/↓ grob ändern. Escape bricht einen Zug ab. Frequenzgrenzen werden lokal und in JSON-Sicherungen gespeichert. Vorhandene Wasserfallzeilen werden auf die neue Skala umgerechnet; neu sichtbare Bereiche füllen sich erst mit weiteren Messungen.

**Empfang stoppen:** Der Audiowasserfall bleibt mit seinen Zeitmarken sichtbar und steht still. Bereits während des asynchronen Stopps werden nachlaufende Audioblöcke nicht mehr eingezeichnet. Erst wenn ein neuer Empfang aktiv ist, beginnt eine neue Audiohistorie.

**Gemeinsamer Audio-Pegelbereich:** Die Y-Achse des Audiospektrums legt auch den dB-Bereich der Wasserfallfarben fest. Bei einer Änderung dieses Bereichs beginnt die Audio-Wasserfallhistorie neu, damit keine Farben mit veralteter Skalierung stehen bleiben. Bestehende Sicherungen mit verschiedenen Audio-Frequenzbereichen verwenden den Spektrumausschnitt für beide Anzeigen; alte Wasserfallfelder werden bei Bedarf als Ersatz übernommen.

Der Audiowasserfall liegt direkt darunter und verwendet dieselbe Frequenzskala und Breite wie das Audiospektrum. Das **Farbband rechts ziehen** verändert seinen Kontrast unabhängig vom Frequenzwasserfall. Doppelklick stellt 100 % wieder her; ↑/↓ verändert ihn fein, Pos1/Ende wählt 50/200 %. Seine Geschwindigkeit wird unabhängig im eigenen Rechtsklick-Menü eingestellt. Beide Wasserfälle zeigen alle fünf Sekunden dünne weiße Linien; die Uhrzeit steht links darüber, ohne den Zusatz UTC. Die Zeitbasis bleibt UTC. Beim Vergrößern bleiben Historie und Zeitlinien erhalten; neuer Audioempfang bzw. eine neue Abstimmung beginnt eine neue Audiohistorie. Pegelgrenzen, Kontrast und Höhenverhältnis werden lokal und in den JSON-Sicherungen gespeichert. Den mittleren Trenner nach oben/unten ziehen oder mit Tab fokussieren und ↑/↓ verwenden; Bildtasten ändern die Aufteilung in größeren Schritten. Doppelklick oder Pos1 stellt 50:50 wieder her. Kleine Fenster begrenzen beide Bereiche auf eine lesbare Mindesthöhe; beim Vergrößern gilt wieder das gespeicherte Verhältnis.

## Empfänger einstellen

Bei USB-Empfang stehen unter **Signal** die Abtastrate und die Hardwarebandbreite. **Auto** berücksichtigt den sichtbaren Frequenzausschnitt und das Filter. Beim Hineinzoomen bleibt eine bereits höhere automatische Abtastrate erhalten. Eine Änderung der Hardwareeinstellung kann den Empfang kurz unterbrechen.

Im 2D-Spektrum und im Wasserfall die Ränder der markierten Fläche ziehen oder per Rechtsklick **Filterbreite → Hz …** auswählen. Die Softwarefilterbreite ist ab 1 Hz einstellbar. Die Obergrenze hängt vom verfügbaren Signal und dem gewählten Seitenband ab. Bei fehlendem Ton oder ausbleibender Dekodierung die Filterbreite auf **Auto** zurücksetzen. Favoriten speichern beide Bandbreiten.

**AM auf den unteren KW Bändern:** Seit 2.2.5 unterdrückt eine automatische DC-Korrektur den internen Störträger. Eine kleine interne Abstimmverschiebung schützt dabei den gewünschten AM-Träger; die eingestellte und angezeigte Frequenz bleibt gleich. Dafür ist keine zusätzliche Einstellung nötig. Der Stick benötigt weiterhin einen geeigneten HF-Eingang beziehungsweise die zu seiner Hardware passende Direct-Sampling-Einstellung.

| Einstellung | Wirkung |
| --- | --- |
| Bias-Tee | Schaltet die Antennenspeisung bei unterstützten Sticks. Standard: aus. Nur einschalten, wenn die angeschlossene Antenne bzw. der Vorverstärker dafür geeignet ist. Die Schnittstelle meldet die Unterstützung nicht zuverlässig zurück. |
| Rauschsperre | NFM, AM und SSB; 0 schaltet sie aus, höhere Werte verlangen ein stärkeres Signal. Die Skala 0–6 ist ein interner Schwellwert, keine dB-Messung. |
| UKW-Deemphasis | 50 oder 75 µs, nur WFM. Wird bewusst gewählt und nicht durch die Länderauswahl geändert. |
| CW-Tonhöhe | 300–1200 Hz, nur CW; sofortige Änderung beim Empfang. |
| Puffer / Latenz | Groß / Normal / Klein verarbeitet etwa 100 / 50 / 25 ms IQ-Daten pro Block. Kleinere Blöcke können die Reaktion beschleunigen, brauchen aber mehr Rechenaufwand. Die gesamte Audioverzögerung umfasst weitere Browser-/Audiopuffer. Ein Wechsel startet die Datenübertragung kurz neu. |

Die Bibliotheken bleiben unverändert und werden lokal mitgeliefert. Nicht zur aktuellen Betriebsart passende Audioregler sind ausgegraut. Bias-Tee und übrige USB-Funktionen brauchen echte, kompatible Hardware; im Testsignal haben diese Hardware-Regler keine physische Wirkung. Die neuen Audiofunktionen sind mit künstlichen IQ-Signalen geprüft, echter USB-Empfang ist noch nicht hardwareseitig verifiziert.

## Wenn RDS fehlt

Einen UKW-Sender genau abstimmen, **WFM** wählen und **Kurzwelle / Direct Sampling** auf **Aus** stellen. Die RDS-Diagnose zählt verarbeitete IQ-Sekunden und gültige Gruppen. Steigen nur die Sekunden, empfängt der Decoder Daten, findet aber noch kein fehlerfreies RDS. Antenne, Abstimmung und HF-Verstärkung prüfen; nicht jeder Sender überträgt RDS. Bei unterbrochenem RDS wird das Alter der letzten gültigen Gruppe angezeigt. Zum Prüfen ohne Stick **Testsignal** auf 99,5 MHz verwenden: Es muss **TESTFM / 1234** erscheinen.

## Einstellungen als Datei sichern und laden

In der Kopfzeile **Einstellungen** öffnen:

- **Sichern…** lädt eine JSON-Datei mit den aktuellen Empfangsparametern, Frequenz, Band-/Senderfiltern, Fensterpositionen, Spaltenbreiten, Fensterhöhen, eingeklappten Bereichen, Favoriten und RDS-Musikverläufen herunter. Nur die letzten zehn Titel/Interpreten je Sender samt Empfangszeiten und Frequenzzuordnungen werden gespeichert; TMC, Radiotext, Wetter und RT+-Verkehr sind nicht enthalten. Alle zwölf Fenster speichern ihren offenen oder geschlossenen Zustand ausdrücklich; bei größenveränderbaren Fenstern werden manuelle und automatische Höhen unterschieden. Auch die Unterbereiche für Titel / Interpret, Wetter, Verkehr und Senderfilter werden wiederhergestellt. Der Dateiname enthält den Sicherungszeitpunkt in UTC. Je nach Browsereinstellung erscheint ein Speicherdialog oder die Datei landet im Downloadordner.
- **Laden…** öffnet die Dateiauswahl. Nur die in der JSON-Datei enthaltenen Parameter werden übernommen; fehlende oder unbekannte Parameter ändern nichts. Ältere Sicherungen ohne RDS-Verläufe lassen vorhandene Meldungen erhalten; enthaltene Musiktitel ersetzen den bisherigen Musikverlauf. Andere Meldungen in alten Sicherungen werden ignoriert. In älteren vollständigen Exporten bedeuteten fehlende Fensterzustände „offen“ und fehlende Höhen „automatisch“; diese werden beim Laden entsprechend ergänzt. Die geladenen Werte haben Vorrang vor dem bisherigen Browserspeicher. Empfangsparameter, Fensterlayout, Favoriten und RDS-Verläufe werden zusammen gespeichert. Die Seite wird auch bei erneutem Laden derselben Sicherung neu geladen. Weitere aktuelle OpenSDR-Tabs derselben Browseradresse laden diesen Stand ebenfalls neu; alte Schreibzugriffe können ihn nicht überschreiben. Den Empfang danach wieder mit **Empfang starten** aktivieren. Ungültiges JSON, falsche Datentypen und nicht unterstützte Formatversionen werden vor der Übernahme abgewiesen.

- **Layout zurücksetzen** stellt Positionen, Fensterhöhen, Spaltenbreiten und eingeklappte Bereiche wieder her. Empfangsparameter, Favoriten und RDS-Verläufe bleiben erhalten.
- **Alles zurücksetzen** stellt nach einer Bestätigung alle Standardwerte wieder her und leert die Favoriten sowie die RDS-Verläufe. Die Seite wird neu geladen; Empfang startet erst wieder per Klick. Zuvor kann mit **Sichern…** eine Sicherung erstellt werden. Andere Anwendungen im selben Browser werden nicht verändert.

Auch Teildateien sind möglich, zum Beispiel nur die Lautstärke:

```json
{
  "preferences": {
    "controls": { "volume": 35 }
  }
}
```

Fehlende Angaben zu Frequenz, Filtern, Fenstergrößen usw. bleiben erhalten. Bei Fensterpositionen werden nur aufgeführte Fenster umgesetzt. Eine vorhandene `favorites`-Liste ersetzt die Favoriten vollständig (`[]` leert sie); fehlt `favorites`, bleibt die Liste erhalten. Eine Datei mit Einstellungen wird ausdrücklich übernommen, auch wenn sie dieselben Werte enthält wie die laufende Ansicht. Dateien ohne Einstellungsbereiche werden ignoriert. Nach dem Laden vorgenommene Änderungen werden wie gewohnt gespeichert. Land und ITU-Region werden wie in der Oberfläche aufeinander abgestimmt.

Die Datei lässt sich in einem anderen Browser oder auf einem anderen Rechner laden. Sie enthält keine USB-Berechtigungen, Live-RDS-Daten oder Wasserfallhistorie. Die Sprache folgt weiterhin dem jeweiligen Browser. Sichern und Laden arbeiten lokal ohne Übertragung an einen Server. Die automatische lokale Speicherung bleibt zusätzlich aktiv.

## Lokale Einstellungen

Änderungen werden sofort im Browser gespeichert; ein Speichern-Knopf ist nicht nötig. Beim erneuten Öffnen werden wiederhergestellt:

- Fensterpositionen, beide Spaltenbreiten, manuell eingestellte Fensterhöhen, eingeklappte Fenster und aufgeklappte Filter.
- Je Sendername die letzten zehn Titel/Interpreten mit Empfangszeiten; bekannte Frequenzen stellen den Musikverlauf direkt wieder her. Sonstige RDS-Meldungen und TMC werden nicht dauerhaft gespeichert. Titel/Interpret, Wetter und Verkehr behalten ihren Auf-/Zuklappzustand.
- Frequenz, markierte Ziffer und Schrittweite, Betriebsart, Bandbreite und Favoriten.
- Quelle, Abtastrate, AGC/Verstärkung, Direktabtastung, Frequenzkorrektur, Stereo, Lautstärke, Bias-Tee, Rauschsperre, Deemphasis, CW-Tonhöhe und Puffergröße.
- Signal- und Audiospektrum speichern 2D oder 3D, Fluchtpunkt, FFT-Auflösung, Glättung, Farbpalette und Haltedauer der Spitzenwerte getrennt. Auch Geschwindigkeit und Farbpalette beider Wasserfälle bleiben erhalten.
- Audioanzeige (Zeiger/Balken), Audio-Pegelgrenzen, Audio-Frequenzbereich, -Wasserfallkontrast und Höhenverhältnis, Zoom, Wasserfallkontrast, Pegelversatz, ITU-Region, Land, Bandfilter und Senderfilter einschließlich manuell gewähltem UTC-Datum und Uhrzeit. Nach **Jetzt** läuft der Filter weiterhin mit der aktuellen UTC-Zeit.

**Empfang starten** bleibt nach dem Öffnen erforderlich. Gespeicherte RDS-Verläufe werden je Sendername wiederhergestellt; neue Empfangsdaten und Wasserfallverläufe entstehen beim Empfang neu. **Einstellungen → Layout zurücksetzen** setzt Anordnung, Größen und eingeklappte Fenster zurück.

Die Einstellungen bleiben im selben Browserprofil unter derselben Adresse erhalten. `http://127.0.0.1:4173/`, `http://localhost:4173/`, andere Ports und eine spätere Serveradresse haben jeweils eigene Speicher. Beim Löschen der Websitedaten gehen die Einstellungen verloren; im privaten Modus spätestens beim Schließen der letzten privaten Sitzung. Für `file://` ist das Speicherverhalten nicht einheitlich festgelegt: deshalb für den lokalen Dauerbetrieb `zsh Start.command` verwenden. [Browser-Hinweise zu localStorage (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).

## Für Entwickler

Im Programmordner `OpenSDR/` mit Node.js 22 oder neuer: `npm ci`, `npm test`, `npm run build`. Der Build aktualisiert dort `index.html`, `assets/` und `vendor/` und erzeugt zusätzlich das vollständige Anwendungspaket in `dist/`. Die Projektwebseite im Repository-Hauptverzeichnis bleibt unverändert. Die HTML-Vorlage der Anwendung liegt in `OpenSDR/src/index.html`. Änderungen an den generierten Dateien beim nächsten Build werden überschrieben.

## DVB-T und DVB-T2

1. **Einstellungen → Quelle → Testsignal** oder **USB** mit einem RSPduo wählen.
2. **DVB** anklicken oder **V** drücken. Im Standardlayout öffnet sich **DVB-T / T2** links unter DAB und **DVB · Video** rechts unter der Senderliste.
3. **Empfang starten** und einen Kanal auswählen. **Suchen** prüft mit dem RSPduo die UHF-Kanäle 21–48. Pro Kanal stehen einschließlich Abstimmung bis zu 1,6 Sekunden zur Verfügung. Nach dem Suchlauf zeigt die Liste den erkannten Standard. Ein Treffer bestätigt die Signalisierung, die Wiedergabe hängt von Signalqualität und Codec ab. **Abbrechen** stellt die ursprüngliche Auswahl wieder her. **Alle Kanäle** setzt die Filterung zurück.
4. Eine Programmtaste oder einen Eintrag in der Senderliste anklicken. Ein Doppelklick auf die Kopfzeile oder den Höhenregler passt das Videofenster an das Bildformat an. Die Hilfe am Bild zeigt die Auflösung und die Codecs. Ein Doppelklick auf das Bild wechselt ins Vollbild. Ein weiterer Doppelklick führt zurück.

Das Testsignal auf **Kanal 21 (474 MHz)** enthält Farbbalken mit Prüfton (MPEG-2 und MP2) und ein bewegtes Testbild (H.264). Für Signal-Spektrum und Wasserfall wird ein lokal gespeicherter DVB-T2-I/Q-Testrahmen bei 8 MS/s wiederholt. Bild und Ton stammen direkt aus dem Test-Transportstrom.

Für den Empfang mit Antenne stellt OpenSDR den RSPduo auf 8 MS/s bei 8 MHz Kanalbreite ein. RTL-SDR und KiwiSDR liefern dafür zu wenig Bandbreite. Die Betriebsart **DVB** erkennt DVB-T und DVB-T2 automatisch. Die Einträge der Radioskala allein belegen keinen Empfang.

Im Videofenster steht rechts der Sendername. Der USB-Pegel in der Mitte zeigt beim RSPduo den Anteil des gemessenen Durchsatzes am Sollwert. Bei 8 MS/s entsprechen 100 % etwa 24,38 MB/s. Über dem Bild und dem Pegel stehen die genauen Werte in der Erklärung. Kurze Paketlücken können auch bei 100 % auftreten.

Die Erklärung über dem Bild nennt außerdem die aktive Ausgabe. Bei aufwendiger Canvas-Ausgabe vergleicht OpenSDR die Zeit für die Bildübergabe im Hauptthread mit WebGL 2. Nur bei deutlichem Zeitgewinn bleibt WebGL 2 aktiv. Bei einer Störung übernimmt Canvas 2D. Unabhängig davon entscheidet der Browser, ob er H.264 oder HEVC in Hardware decodiert.

Bei mehreren unterstützten Datenströmen erscheint eine PLP-Auswahl. Die Bildausgabe richtet sich nach den Zeitstempeln von Bild und Ton und der aktuellen Position der Audioausgabe. Programme ohne Ton verwenden die Zeitstempel der Videobilder.

- [DVB-T](https://www.etsi.org/deliver/etsi_en/300700_300799/300744/01.06.02_60/en_300744v010602p.pdf) unterstützt nicht hierarchische Übertragungen mit nativer 2K- oder 8K-Verschachtelung, QPSK, 16-QAM und 64-QAM.
- [DVB-T2](https://www.etsi.org/deliver/etsi_en/302700_302799/302755/01.04.01_60/en_302755v010401p.pdf) unterstützt T2-Base SISO mit 8K, 16K und 32K, normalen und erweiterten Trägern, QPSK bis 256-QAM, Rotation und kurzen oder normalen Fehlerkorrekturblöcken. Ein einzelner RF-Kanal und eine innerhalb eines T2-Rahmens verschachtelte TS-Daten-PLP werden ausgewertet. MISO, T2-Lite, mehrere RF-Kanäle, gemeinsame PLPs und zeitliche Verschachtelung über mehrere T2-Rahmen werden nicht unterstützt.
- Die Wiedergabe ist auf unverschlüsselte Programme beschränkt. MPEG-2-Video, MP2, AC-3 und Dolby Digital Plus (E-AC-3) laufen lokal in WebAssembly. Die Ausgabe erfolgt in Stereo. Für H.264, HEVC und AAC (ADTS) sind passende WebCodecs erforderlich. Für AAC-LATM mit einem Programm und einer Schicht wird FAAD2 mit WebCodecs als Ausweichmöglichkeit verwendet. Ein erkanntes DVB-T2-HD-Programm kann bei fehlendem HEVC-Codec ohne Bild bleiben.

Ein Schloss kennzeichnet verschlüsselte Programme. Wenn alle erkannten Programme verschlüsselt sind, ist auf diesem Kanal keine Wiedergabe möglich. Für den Bild- und Tontest eignet sich ein Kanal mit frei empfangbaren Programmen.

Bei 8 MS/s sind acht USB-Leseaufträge gleichzeitig aktiv. Die Diagnose speichert unter `usbGaps` den Beginn jeder erkannten Lücke im aufgezeichneten I/Q-Strom und die Zahl der fehlenden Abtastwerte laut Paketzähler. Bei `estimated: true` ist nur der Beginn der betroffenen USB-Lieferung bekannt. Ein unbekannter Verlustumfang erscheint als `null`.

Bei kurzen Empfangslücken bleiben die DVB-Programmtasten und die Auswahl erhalten. Nach zwei Sekunden ausgewerteter Signalzeit ohne Transportpakete startet die Synchronisation erneut. Bei anhaltendem Rückstau überspringt die Fehlerkorrektur vollständige Gruppen von Basisbandrahmen. Die Diagnose zählt diese Rahmen getrennt unter `skippedBbFrames`. Die Obergrenze für den gesamten Rückstau im Livebetrieb beträgt etwa 1,5 Sekunden. Verworfene I/Q-Werte stehen unter `discardedSamples`.

Die Verarbeitung erfolgt lokal. Bei DVB-T2 übernehmen bis zu vier zusätzliche Worker die Fehlerkorrektur. Die Tests verwenden synthetische I/Q-Daten. RSPduo-Aufnahmen wurden offline bis zur Programmliste und bei unverschlüsselten Programmen mit E-AC-3 bis zur Stereoausgabe geprüft. Echtzeitbetrieb am RSPduo und HEVC-Ausgabe im Browser sind noch ungeprüft.

`node --test test/dvb.test.js test/dvbt2.test.js` prüft Signalverarbeitung und Medien. `node scripts/check-dvb-iq.mjs aufnahme.cf32 [original.ts]` erkennt den Standard aus 8 MS/s (Float32, little endian, abwechselnd I und Q, Kanalmitte). Bei einem zyklisch modulierten Teststrom prüft die optionale zweite Datei jedes Paket gegen das Original. Die eingebetteten Module lassen sich mit `sh scripts/dvb-wasm.sh` (Zig 0.13.0) und `sh scripts/t2-wasm.sh` (Zig 0.13.0) neu bauen. `sh scripts/dvb-demo.sh` erzeugt die Testprogramme mit FFmpeg und libx264.

## DAB / DAB+

Ohne zusätzliche Installation: **DAB** als Betriebsart, Kanal wählen und Empfang starten. Die Abtastrate wird automatisch auf 2,048 MS/s gestellt. Zum Test ohne Stick Quelle **Testsignal**, Kanal **5C** wählen. Details und Grenzen: [DAB.md](DAB.md). Bei Weitergabe alle Dateien aus `dist/` einschließlich `source/` und Lizenztexten mitliefern.

Die Links am unteren Seitenrand öffnen einen neuen Tab. **Lizenzen · GPLv3+** zeigt die formatierte lokale Seite `licenses.html` mit Quellen und vollständigen Lizenztexten.

**DAB-Kanalsuche:** Mit **Suchen** neben **Kanal** alle Band-III-Kanäle mit einem Zeitbudget von **500 ms pro Kanal einschließlich Abstimmen** prüfen. DAB-Synchronisation genügt; die vollständigen Programmdaten werden erst beim Empfang gesammelt. Leere und schwache Kanäle werden übersprungen, ohne verlängerte Wartezeit. **Abbrechen** behält die vorherige Liste. Ergebnisse werden getrennt nach USB/Testsignal lokal und in JSON-Sicherungen gespeichert. [Details](DAB.md#kanäle-suchen).

**Favoritenhinweis:** Beim Verweilen auf einem Favoriten erscheinen Name, genaue Frequenz, Betriebsart und gegebenenfalls die gespeicherte DAB-Programm-ID. Obere Hinweismeldungen verschwinden nach sechs Sekunden, Fehlermeldungen nach zwölf Sekunden; mit **×** lassen sie sich sofort schließen.

Neue Einstellungen verwenden die **Balkenanzeige** als Audiopegel. Ein Klick wechselt weiterhin zum Zeiger; eine bereits gespeicherte Auswahl bleibt erhalten. DAB, RDS und Senderliste sind im Standard eingeklappt. **Layout zurücksetzen** stellt diesen Zustand her, ohne Empfangsparameter zu ändern.

## RDS, TMC und Radiotext

Der Radiotext bricht am rechten Rand um. Oben stehen die letzten zehn vollständigen Radiotexte, neueste zuerst. Erkannte Titel-/Interpret-Meldungen erscheinen ausschließlich im Musikbereich, auch wenn ihre RT+-Kennung erst später eintrifft. Wiederholte Inhalte ersetzen den älteren Eintrag. Darunter erscheinen **Titel / Interpret**, **Wetter** und **Verkehrsmeldungen** erst mit passenden empfangenen RT+-Meldungen oder gespeicherten Musiktiteln und lassen sich dann aufklappen. Titel erscheinen als **Titel / Interpret** ohne zusätzliche Beschriftungen oder Trennlinien. Das gesamte RDS-Fenster scrollt gemeinsam.

Nur die letzten **zehn Titel/Interpreten je Sendername** werden dauerhaft gespeichert und nach Frequenzwechsel oder Browser-Neustart wiederhergestellt. Radiotext, Wetter und RT+-Verkehr zeigen jeweils höchstens zehn Meldungen des laufenden Empfangs; bei Senderwechsel werden diese Listen geleert. Hinweise zeigen die ursprüngliche Empfangszeit. Unvollständige Fragmente und unveränderte Wiederholungen erzeugen keine zusätzlichen Einträge.

TMC erscheint im eigenen Fenster, standardmäßig eingeklappt direkt unter RDS. Die Liste hat keine Zehnerbegrenzung, ist nach A-, B- und K-Straßen und Nummer sortiert und wird bei Senderwechsel geleert. Weitere Straßen folgen danach. Die neueste sichtbare Meldung ist grün; Aktualisierungen ersetzen den älteren Stand desselben Vorfalls. **Regionen** steht vor der Auswahl und zeigt automatisch die Regionen des empfangenen Landes; ausländische und nicht zugeordnete Meldungen bleiben immer sichtbar. Eine Landauswahl und eine Checkbox für unzugeordnete Meldungen gibt es nicht mehr. Stille Aufhebungen entfernen den zugehörigen Vorfall ohne eigenen Eintrag. Empfangsdatum und Uhrzeit stehen im Hinweis. TMC-Meldungen und Wiederholungsdaten werden nicht gespeichert; alte Sicherungen übernehmen ausschließlich die Musiktitel. [TMC-Bedienung und Grenzen](TMC.md).

**Standardwerte:** Audiopegel als Balken, Spektrumglättung **Schnell**. Bereits gespeicherte Einstellungen werden weiterhin geladen: bei Bedarf die Pegelanzeige durch Anklicken auf Balken umschalten und im Spektrum **Glättung → Schnell** auswählen.

Der Button **Stumm** neben **Einstellungen** schaltet den Ton aus und wieder ein. Die gewählte Lautstärke bleibt erhalten; Empfang und Anzeigen laufen weiter. Der Stummzustand wird lokal und in Einstellungssicherungen gespeichert.
