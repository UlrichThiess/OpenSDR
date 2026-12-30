# KiwiSDR in OpenSDR

[OpenSDR 2.9.1](https://github.com/UlrichThiess/OpenSDR/releases/tag/v2.9.1) verbindet den Browser direkt mit öffentlichen KiwiSDR-Empfängern. Für den Empfang über eine entfernte Antenne genügen Browser und Internetzugang. Die Website liefert statische Dateien aus. Sie leitet weder Statusabfragen noch Audio oder Spektrum weiter.

Für [NAVTEX](../OpenSDR/README.md#navtex) die Senderliste nach **NAVTEX Pinneberg** durchsuchen. 490 kHz ist der deutschsprachige Kanal, 518 kHz der englischsprachige. Für [HFDL](../OpenSDR/README.md#hfdl) nach **HFDL** suchen und einen Kanal auswählen. [APRS](../OpenSDR/README.md#aprs) ist über KiwiSDR auf Kurzwelle möglich, etwa auf 10,1476 MHz USB. Für 144,800 MHz in Europa ist ein lokaler UKW-Empfänger erforderlich.

Für [Wetterfax](../OpenSDR/README.md#wfax) in der Senderliste nach **WFAX** suchen und beispielsweise **DDH3 Pinneberg** wählen. Die Betriebsart WFAX nutzt das obere Seitenband. Die AIS-Kanäle bei 162 MHz liegen außerhalb des KiwiSDR-Empfangsbereichs.

## Empfang starten

1. [KiwiSDR-Auswahl öffnen](https://opensdr.io/OpenSDR/index.html#kiwisdr) oder **Einstellungen → Quelle → KiwiSDR…** wählen.
2. Kontinent, Land und bei Bedarf Ort auswählen. **Verfügbar** zeigt Empfänger mit freiem Platz und Freigabe für externe Programme. Ein Klick auf **Laufzeit** sortiert nach der Antwortzeit der Statusabfrage.
3. Mit **+** einen Empfänger auswählen, den vorgeschlagenen Namen prüfen und speichern. Der Empfang startet. Für eine spätere Verbindung unter **Einstellungen** auf den gespeicherten Namen klicken.

## HTTPS und HTTP

**HTTPS** mit sicheren WebSockets (WSS) funktioniert ohne Ausnahme für unsichere Inhalte. Der Empfänger muss die Statusabfrage durch die Webseite erlauben (CORS) und eine Verbindung zum Audiokanal zulassen.

**HTTP** und unverschlüsselte WebSockets (WS) können auf einer HTTPS-Seite als gemischte Inhalte blockiert sein. In der Kopfzeile der Auswahl öffnet die farbige Schaltfläche die passende Erklärung.

- **Gelb · HTTP-Zugriff prüfen** bedeutet, dass der Browser keinen lesbaren HTTP-Status geliefert hat. Auch ein Netzfehler oder eine fehlende CORS-Freigabe kann die Ursache sein.
- **Rot · Zugriff blockiert** kennzeichnet eine gemeldete Sicherheitssperre. Eine Sperre durch die Sicherheitsrichtlinie der Website (CSP) kann nur der Betreiber aufheben.

### Lokale Alternative für KiwiSDR

In der Auswahl **OpenSDR-Kiwi.html herunterladen** anklicken und die gespeicherte Datei in Chrome öffnen. Die Datei enthält die Bedienoberfläche und den KiwiSDR-Client. Sie startet mit der Empfängerauswahl und benötigt weder Python noch eine Browsererweiterung. HTTP bleibt unverschlüsselt.

Die Datei enthält keine persönlichen Einstellungen. Der Browser speichert lokale Einstellungen getrennt von der Website. Ein Export und Import ist möglich. Bei einem Update die Datei erneut herunterladen. Für USB-Geräte einschließlich RSPduo steht die vollständige Anwendung zur Verfügung.

### Optionale Website-Ausnahme in Chrome

Die Ausnahme gilt für die gesamte geöffnete OpenSDR-Website einschließlich eines abweichenden Ports. Sie erlaubt dort auch andere unsichere Inhalte. Die Verbindung zum HTTP-Empfänger bleibt unverschlüsselt.

1. In der Erklärung **Adresse der Website-Einstellungen kopieren** anklicken.
2. In Chrome einen neuen Tab öffnen, die Adresse in die Adresszeile einfügen und bestätigen.

   | System | Neuer Tab | Einfügen | Bestätigen |
   | --- | --- | --- | --- |
   | Mac | ⌘ + T | ⌘ + V | Return |
   | Windows | Strg + T | Strg + V | Enter |

   Falls das Kopieren fehlschlägt, im OpenSDR-Tab über das Reglersymbol links neben der Adresse die **Website-Einstellungen** öffnen.

3. Unter **Unsichere Inhalte** die Option **Zulassen** wählen und zu OpenSDR zurückkehren. Die Ausnahme lässt sich an derselben Stelle zurücknehmen.
4. **Webseite neu laden** anklicken. Der laufende Empfang endet. Die KiwiSDR-Auswahl öffnet sich automatisch und prüft die gewählte Region oder die zuletzt geprüfte eigene Adresse erneut.

## Empfänger auswählen und speichern

![KiwiSDR-Auswahl mit freien Plätzen und farbigen Laufzeiten](../screenshots/kiwisdr.jpg)

- **Kontinent** und optional **Land** begrenzen die Auswahl. Beide Einstellungen werden gespeichert; ohne gespeicherte Auswahl wird die Browserregion verwendet. Die Zuordnung erfolgt lokal anhand veröffentlichter GPS-Koordinaten und vereinfachter Natural-Earth-Regionen, unabhängig von Proxy-Adresse oder Domain. **Standort unbekannt** enthält Einträge ohne eindeutige Zuordnung.
- **Ort** wird aus den Standorttexten der Verbindungen des gewählten Kontinents und Landes gebildet. Gleiche Angaben werden ohne Beachtung von Groß-/Kleinschreibung und mehrfachen Leerzeichen zusammengefasst und alphabetisch sortiert. Es erfolgt keine zusätzliche Geocodierung. Bei ausgewähltem Land entfallen in der Ortsauswahl passende Länderzusätze auch nach einem einfachen Leerzeichen (z. B. „Berlin Germany“ → „Berlin“). Ländernamen in den Oberflächensprachen und Landessprachen einschließlich zusätzlicher Sprachvarianten sowie gängige Kurzformen werden erkannt. Reine Ländernamen wie „Germany“ oder „Deutschland“ entfallen aus der Ortsauswahl; die zugehörigen Empfänger bleiben unter **Alle** sichtbar. Bei **Land: Alle** bleiben die Länderzusätze sichtbar. Originalangaben bleiben für die Speicherung erhalten; Orte mit gleicher gekürzter Anzeige werden zusammengefasst. **Alle** umfasst auch Verbindungen ohne Ortsangabe. Die Auswahl wird gespeichert und in Einstellungssicherungen übernommen. Beim Länder- oder Kontinentwechsel wird sie auf **Alle** zurückgesetzt.
- Solange das Fenster geöffnet ist, werden alle Empfänger der geografischen Auswahl mit maximal zwölf gleichzeitigen `/status`-Anfragen geprüft. Für die Listenprüfung gilt eine Frist von drei Sekunden pro Anfrage. Bei **Eigene Adresse** sind es zehn Sekunden. Dafür werden keine Empfangskanäle geöffnet. Schließen oder Regionswechsel bricht die Prüfung ab. Das Fenster öffnet sofort in seiner kompakten Maximalhöhe und behält diese beim Laden, Filtern und Prüfen der Verbindungen. Die Höhe orientiert sich am bisherigen Listenbereich von 48 % der Browserhöhe (auf schmalen Bildschirmen 42 %) zuzüglich Platz für die Bedienelemente und bleibt innerhalb des Browserfensters. Die Liste füllt den verfügbaren Innenraum und scrollt durchgehend ohne Seiten; jede Datenspalte ist auf- und absteigend sortierbar. Die Textsuche filtert Name, Standort, Host/IP oder Port.
- **Laufzeit** zeigt die Dauer der Statusabfrage vom Browser zum KiwiSDR einschließlich Verbindungsaufbau in Millisekunden. Es handelt sich nicht um einen ICMP-Ping oder die Audioverzögerung. Es werden keine zusätzlichen Verbindungen geöffnet. Ein fehlender Messwert wird als „—“ angezeigt. Die Spalte sortiert numerisch auf- und absteigend, fehlende Werte stehen immer am Ende. Bis 100 ms ist die Laufzeit grün, ab 1.000 ms rot; dazwischen verläuft die Farbe fließend über Gelb. Fehlende Messwerte bleiben neutral.
- **Host/IP · Port** zeigt die Verbindungsadresse einschließlich Port (auch Standardport 80/443) und gegebenenfalls Proxy-Pfad. Bei einem Hostnamen wird dieser angezeigt; es findet keine zusätzliche DNS-Auflösung für die Anzeige statt.
- Nicht erreichbare und offline gemeldete Empfänger verschwinden nach der Prüfung aus der Auswahlliste; nachrückende Einträge werden automatisch geprüft. Gespeicherte Quellen bleiben erhalten. Bei ausgeschaltetem **Verfügbar** bleiben belegte oder für externe Anwendungen gesperrte Empfänger mit ihrem Status sichtbar. **Neu laden** lädt das Verzeichnis neu, verwirft alle Prüfergebnisse und berücksichtigt zuvor ausgeblendete Empfänger erneut. Bei blockiertem Browserzugriff ist keine Statusprüfung möglich. Bleibt die HTTP-Antwort auf einer HTTPS-Seite aus, bleibt der Eintrag mit dem Hinweis **HTTP-Status nicht abrufbar** sichtbar, wenn **Verfügbar** ausgeschaltet ist. Browserregeln, fehlende CORS-Freigaben und Netzfehler lassen sich dabei nicht immer unterscheiden. **Neu laden** prüft erneut.
- **Verfügbar** ist standardmäßig eingeschaltet und zeigt nur bestätigte, verfügbare Empfänger sowie deren Orte. Ausgeschaltet erscheinen zusätzlich erreichbare Empfänger ohne freien oder freigegebenen API-Platz und deren Orte. Ist der ausgewählte Ort nach einer Prüfung oder beim Einschalten nicht mehr enthalten, wird **Alle** gewählt. Während einer noch laufenden Prüfung bleibt ein gespeicherter Ort vorübergehend als deaktivierter Eintrag erhalten. Ohne geografische Auswahl erfolgen keine Verzeichnisabrufe oder Statusprüfungen. **Eigene Adresse** ermöglicht die manuelle Prüfung.
- **+** öffnet einen Namensdialog mit dem Vorschlag aus zweistelligem ISO-Ländercode und bereinigtem Ort, beispielsweise **DE Berlin**. Bereits vorhandene Namen erhalten eine Nummer ab 2 (**DE Berlin 2**); die gesamte Länge bleibt bei höchstens 20 sichtbaren Zeichen. Bei unbekanntem Land wird **??**, bei fehlendem Ort der Hostname verwendet. Der Vorschlag bleibt änderbar. Speichern sichert die verfügbare Verbindung, wählt sie als Quelle und startet den Empfang. Das Quelle-Menü enthält ausschließlich **USB, KiwiSDR..., Testsignal**. Gespeicherte KiwiSDR stehen direkt unter **Quelle**, alphabetisch nach Anzeigename und mit aufsteigenden Nummern (etwa **DE Berlin 2** vor **DE Berlin 10**). Der Name im Einstellungsmenü ist auf 20 sichtbare Zeichen begrenzt; der vollständige Name und die Adresse bleiben im abschaltbaren Erklärungsfenster erhalten. Ein Klick auf den Namen startet den Empfang. Jeder Eintrag besitzt einen **−**-Button. Das Entfernen eines inaktiven Eintrags unterbricht den laufenden Empfang nicht. Das Einstellungsmenü bleibt beim Entfernen offen, auch bei einer aktiven Quelle. Rechtsklick auf einen gespeicherten KiwiSDR öffnet den Dialog zum Umbenennen.
- **Eigene KiwiSDR-Adresse** ermöglicht das Prüfen einer öffentlich erreichbaren Adresse. Lokale Hostnamen und private IP-Literale sind ausgeschlossen.
- Die Empfangsliste bleibt nach Neustart erhalten und ist Teil der Einstellungssicherung. Ein Verbindungsfehler löscht keine gespeicherte Quelle. Nach einem Seitenneuladen startet der Audioempfang erst nach erneuter Auswahl des Empfängers.

Nach der Kontinentauswahl und bei **Neu laden** wird die Empfängerliste geladen. Die Hauptquelle ist [AetherSDRs öffentliches KiwiSDR-Verzeichnis](https://cdn.aethersdr.com/kiwi.json), ein stündlich aktualisierter Spiegel der offiziellen KiwiSDR-Liste. HTTPS und CORS ermöglichen den direkten Abruf auch auf einer statischen Website ohne Relay. Der Browser respektiert den vom Anbieter vorgegebenen HTTP-Cache (30 Minuten). Die Quellen sind im Dialog verlinkt.

Bei einem Ausfall bleiben die zuletzt gespeicherte Liste oder die mitgelieferte Startliste verfügbar. Die darin gespeicherten Standorte und Namen sind keine Live-Statusdaten. Die Verfügbarkeit wird jeweils neu geprüft.

Die Statusprüfung berücksichtigt `status`, `offline`, `auth`, `users`, `users_max` und `ext_api`. Nur ein aktiver Empfänger mit freiem Platz und ausdrücklich erlaubter externer API erhält ein Plus. Unbekannte API-Freigaben werden nicht als Freigabe behandelt. Ein freier Platz ist keine Reservierung: API-Plätze, Zeitlimits und andere Benutzer können den anschließenden Verbindungsaufbau verhindern. Die endgültige Entscheidung liegt beim KiwiSDR.

## Empfang

Ein Doppelklick auf die Frequenzachse zwischen Spektrum und Wasserfall zeigt bei **1×** den gesamten Bereich des KiwiSDR, häufig 0 bis 30 MHz. Die Radioskala folgt dem Ausschnitt. Das Mausrad zoomt bis auf 1 kHz Anzeigebreite. Beim Zoomen bleiben Empfangsfrequenz und Audiofilter unverändert.

Beim Verbindungsaufbau zu einem gespeicherten Empfänger gilt eine Frist von fünf Sekunden bis zum ersten Audiopaket. Darin enthalten sind bis zu zwei Sekunden für die Statusabfrage.

OpenSDR unterstützt AM, USB, LSB, CW, RTTY, SSTV, WFAX, NAVTEX, APRS, HFDL, DCF77, DGNSS, FT4, FT8 und NFM. Die verfügbare Filterbreite richtet sich nach der Audio-Abtastrate des KiwiSDR und dem Tonversatz. Bei schmalen Filtern können Teile des Signals fehlen. **Auto** stellt die passende Breite wieder her. Bei RTTY decodiert der Browser das gefilterte Audio. Zum Empfang von DDH47 einen KiwiSDR mit Langwellenempfang wählen und in der Senderliste nach **DDH47** suchen. Audiofilter, Lautstärke und Stummschaltung von OpenSDR bleiben nutzbar. DAB und UKW-Stereo sowie lokale USB-Geräteeinstellungen werden für KiwiSDR nicht angeboten.

Für **FT4 / FT8** in der Senderliste zum Beispiel **7,0475 MHz** oder **7,074 MHz** wählen. Über KiwiSDR empfängt OpenSDR das obere Seitenband und dekodiert beide Betriebsarten lokal im Browser. Die Stummschaltung unterbricht die Dekodierung nicht. [Meldungen, Filter und Weltkarte](../OpenSDR/README.md#ft4-und-ft8)

Im Fenster **Empfänger** werden die KiwiSDR-Einstellungen pro Adresse und Betriebsart im Browser gespeichert. Beim Umbenennen bleiben sie erhalten. Das Löschen der gespeicherten Quelle entfernt auch ihre Einstellungen.

- **Verstärkung** startet mit eingeschalteter AGC, einem Schwellwert von −100 dBm, 6 dB Steigung und 1.000 ms Abklingzeit. Die Haltefunktion ist aus. Bei ausgeschalteter AGC lässt sich die Verstärkung manuell regeln. Der Startwert beträgt 50 dB.
- **Störunterdrückung** umfasst Impulsfilter, Rauschminderung, automatischen Notchfilter und Rauschsperre. Alle vier sind standardmäßig aus. Für CW, RTTY und andere Decoder empfiehlt sich zunächst diese Einstellung.
- **Verbindung** steuert die Audiokompression. Die Bildrate des Wasserfalls regelt OpenSDR automatisch. Sie startet auf der mittleren Stufe, sinkt bei Tonaussetzern und steigt bei stabiler Verbindung schrittweise.

Das Erklärungsfenster der Datenrate zeigt die Audio-Abtastrate, den Audiopuffer und die Laufzeit einer Anfrage über den Audiokanal. Die erste Messung erfolgt beim Verbindungsaufbau. Sobald die Kanalnummer bekannt ist, fordert OpenSDR etwa alle 15 Sekunden eine Statusantwort an. Ein rotes **ADC!** warnt vor Übersteuerung am entfernten Empfänger.

OpenSDR fordert zuerst den Wasserfall über `W/F` an. So kann der KiwiSDR einen Empfangskanal mit Spektrum zuweisen. Nach der Bestätigung startet der Audiokanal `SND` mit derselben Sitzungskennung. Ist kein Wasserfall frei oder fehlt die Bestätigung nach einer halben Sekunde, fordert OpenSDR den Ton bereits parallel an. Ein freier Audioplatz garantiert kein Spektrum.

Fehlen fünf Sekunden lang verwertbare Spektrumsdaten, erscheint ein Hinweis im Frequenzspektrum. Bei einer offenen Verbindung fordert OpenSDR den Datenstrom erneut an. Ein Schließen dieser Verbindung könnte auch den Ton beenden. Ist die Verbindung abgebrochen, versucht OpenSDR bei laufendem Ton einmal, den Wasserfall in derselben Sitzung neu zu verbinden. Meldet der Empfänger ausdrücklich einen reinen Audiokanal, entfällt der Versuch. Sobald wieder passende Daten eintreffen, verschwindet der Hinweis. Empfangsstopp und Quellenwechsel beenden alle ausstehenden Versuche.

KiwiSDR demoduliert das Audio und liefert standardmäßig unkomprimiertes PCM mit 16 Bit je Abtastwert. Bei aktivierter Audiokompression überträgt der KiwiSDR 4-Bit-ADPCM. OpenSDR dekomprimiert die Daten vor der Signalanalyse und der lokalen Audioverarbeitung. OpenSDR passt die Abtastrate fortlaufend an und übernimmt Filterung und Wiedergabe. Die dargestellte HF-Spanne beträgt 96 kHz. Die Frequenzauflösung hängt vom entfernten Wasserfall ab. Die lokale FFT-Einstellung ist deshalb deaktiviert. Der Signalpegel wird in dBm nach Angaben des KiwiSDR angezeigt, lokale USB-Quellen weiterhin in dBFS.

## Verbindung und Datenschutz

Beim Öffnen der Auswahl lädt der Browser die Empfängerliste von AetherSDR. Die Statusabfragen gehen direkt an die angezeigte Region. Der Verzeichnisanbieter und die abgefragten Empfänger können die öffentliche IP-Adresse des Anschlusses sehen. Die Statusabfrage überträgt keine abgestimmte Frequenz. Nur der für den Empfang gewählte KiwiSDR erhält Frequenz, Betriebsart und die Kennung OpenSDR. Audio und Wasserfall gelangen direkt in den Browser. Der opensdr.io-Webserver erhält keine Empfangsdaten.

Die Anwendung nutzt den externen Kiwi-Protokollpfad. Die Statusantwort muss ausdrücklich externe Zugriffe erlauben. Die Adresse der abschließenden Statusantwort dient nach zulässigen Weiterleitungen als Ziel der WebSockets. Browser können Weiterleitungen ohne CORS-Freigabe oder beim WebSocket-Aufbau ablehnen. Bei Verbindungsfehlern zeigt die Browserkonsole die Adresse und den verfügbaren Fehlergrund. DNS-Antworten stellt der Browser der Anwendung nicht zur Verfügung.

Protokollreferenzen: [KiwiSDR](https://github.com/jks-prv/KiwiSDR), [kiwiclient](https://github.com/jks-prv/kiwiclient). Die OpenSDR-Implementierung verwendet eigene Parser und keinen übernommenen Kiwi-Quellcode.

## Bandwahl und Senderliste

Sender und Favoriten außerhalb des Empfangsbereichs bleiben sichtbar und sind ausgegraut. Beim Empfängerwechsel prüft OpenSDR die Frequenzen erneut. Das Globussymbol neben der Trefferzahl öffnet die Weltkarte mit den Filtern der Senderliste.

Für jede KiwiSDR-Adresse speichert OpenSDR Bereich, Band, Suchfelder, Filter, UTC-Zeitplan, Sortierung und Listenposition. Eine neue Adresse startet mit einer Kopie der zuletzt verwendeten KiwiSDR-Listenansicht. Ein zwischenzeitlicher Wechsel auf USB oder Testsignal ändert diese Vorlage nicht. Die Empfangseinstellungen je Betriebsart bleiben davon unabhängig.
