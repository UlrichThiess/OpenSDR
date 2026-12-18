# RSPduo im Browser

Experimentelle Unterstützung ab Release 2.2.7. Ein erster Signalempfang mit einem echten RSPduo unter macOS/Chrome wurde bestätigt; die weiteren Funktionen werden noch erprobt. Die Schnittstelle verwendet die freie OpenRSP-Implementierung direkt über WebUSB, ohne Empfangsserver oder SDRplay-API.

## Erster Test

Die Unterstützung ist in Release 2.2.7 enthalten. Installation mit Git aktualisieren; auf dem Mac `zsh Start.command` verwenden. Auf IIS auch die aktualisierte `web.config` für WASM/Firmware übernehmen.

1. RSPduo anschließen, Antenne an Tuner 1 (SMA). Andere SDR-Programme schließen.
2. OpenSDR über HTTPS oder localhost in Chrome/Edge öffnen. Safari und Firefox bieten diese WebUSB-Schnittstelle nicht.
3. Quelle **USB** wählen. **Empfang starten** öffnet unmittelbar die gemeinsame Browserauswahl für RTL-SDR und RSPduo. RSPduo auswählen und freigeben; das Empfängerfenster zeigt automatisch dessen Einstellungen. Während des Empfangs öffnet **Gerät wechseln** denselben Dialog. Nach der Auswahl wird der alte Empfänger beendet und der neue gestartet; Abbrechen lässt den bisherigen Empfang unverändert. Vor erfolgreichem Empfangsstart sowie nach Stop oder Verbindungsabbruch bleibt das Empfängerfenster leer. Die zweite Quelle **Testsignal** benötigt kein USB-Gerät.
4. **Tuner 1**, **SMA**, **2,048 MS/s**, LNA-Stufe 3 und automatische ZF-Verstärkung wählen. Sperrfilter und Bias-Tee zunächst auslassen.
5. Einen bekannten starken UKW-Sender einstellen, WFM wählen und starten. Unter Empfänger werden fehlende USB-Pakete angezeigt.
6. Stoppen/Neustarten, Abstimmen, Tuner 2 mit passend angeschlossener Antenne und anschließend 4/6/8/10 MS/s testen. Bitte Fehlermeldung, Betriebssystem, Browser, Abtastrate und Paketlücken nennen.

Beim ersten Start wird bei Bedarf die mitgelieferte freie Firmware in den flüchtigen RAM geladen. Sie ist nach Trennen der Stromversorgung wieder weg. Nach USB-Neuanmeldung kann der Browser eine erneute Geräteauswahl verlangen. Es wird kein EEPROM beschrieben.

## Frequenzwechsel

Während der Empfangspause beim Tunerwechsel bleiben Spektrum und Wasserfall auf dem letzten Datenstand stehen. Erst neue IQ-Daten setzen Glättung, Spitzenwerte und Wasserfall fort; die Pause wird nicht als zusätzliche Empfangszeit nachgeholt. Der bisherige Wasserfallverlauf bleibt erhalten.

Beim Abstimmen bleibt die USB-Pipeline aktiv. Der OpenRSP-Kern aktualisiert die RF-Frequenz und bei Bedarf die LNA-Stufe, wartet auf die Bestätigung in den Paketköpfen und verwirft gepufferte Daten der alten Frequenz. Die Verarbeitung erfolgt nacheinander, auch bei schnellen Frequenzwechseln und mehreren wartenden Leseaufträgen.

Änderungen von Tuner, Eingang oder Abtastrate initialisieren den Empfänger neu: alten Datenstrom beenden, USB-Verbindung vollständig schließen, dasselbe freigegebene Gerät erneut öffnen und erst dann die neue Konfiguration starten. Beim Tunerwechsel erscheint kein neuer Gerätedialog. Vor den neuen Leseaufträgen wird Bulk-Endpunkt IN 1 mit `clearHalt` auf Host und Gerät synchronisiert; das ist auch ohne vorherigen STALL möglich. Der im Protokoll vorgesehene Reset-Hinweis löst wie in OpenRSPs `ProtocolGlue` keinen USB-Busreset aus.

Ein nicht wiederherstellbarer Fehler beim Abstimmen bleibt auch für nachfolgende Leseaufträge sichtbar. Die ursprüngliche USB-/Protokollmeldung wird nicht mehr durch „Ungültige RSPduo-Leseanforderung“ überschrieben. Nach einem Fehler Empfang neu starten; bei erneuter Störung bitte die genaue Meldung nennen.

Nach STOP wird der bisher fehlende Flush aus OpenRSPs `StreamTransport` ausgeführt: höchstens 32 Reads mit je 1024 Bytes und 100 ms Wartezeit. Die freie Firmware verarbeitet STOP am folgenden Paket; vorhandene FIFO-Daten müssen vor dem nächsten Start abgeholt werden. Da WebUSB keinen Lese-Timeout anbietet, wird ein am leeren Endpunkt wartender Read durch Alternate 0 abgebrochen. Erst nach Ende dieses Auftrags wird Bulk-Alternate 3 wiederhergestellt. Der nächste Stream synchronisiert den Endpunkt erneut. Synchronisierung und Abbruch haben jeweils ein Zeitlimit von 2,5 Sekunden; bei Fehler wird die Sitzung geschlossen. Dieser normale Flush-Leerlauf ist kein Empfangsfehler und startet die Firmware nicht neu. `babble` beim Flush wird wie im nativen OpenRSP-Transport als verworfener alter Datenblock behandelt und innerhalb derselben Grenze von 32 Leseaufträgen weiter ausgelesen. Das verhindert den bisherigen Startabbruch „USB-Auslesen nach STOP … USB-Status babble“. Ein solcher Überlauf löst weder eine zusätzliche STALL-Freigabe noch einen Firmware-Neustart aus. Andere USB-Statusfehler bleiben sichtbar; für Überläufe beim eigentlichen Empfang gilt weiterhin die separate Begrenzung auf vier Wiederholungen.

## Sicherungen laden

Nach einer Rücksicherung werden Empfang und Audio vor dem Neuladen vollständig beendet. OpenSDR wartet dabei auf laufende Leseaufträge sowie STOP, Flush und USB-Close im RSP-Worker. Erst danach wird die Seite neu geladen. Derselbe Ablauf gilt bei einer Rücksicherung in einem anderen geöffneten Tab; das anschließende pagehide-Ereignis startet keinen zweiten Stopp.

## USB-Übertragungsfehler

Nach einem Lesestillstand kann der erste Empfangsneustart bei der Freigabe des Endpunkts (`clearHalt`) oder beim Auslesen nach STOP mit einem `NetworkError` scheitern. In diesem Fall wechselt der Worker einmal von Alternate 0 zurück auf Bulk (3), synchronisiert EP1 und setzt das Leeren innerhalb der bisherigen Grenze von 32 Leseanfragen fort. Das gilt nur für den Wiederanlauf. Nach einem USB-Busreset prüft der Worker vor dem nächsten Firmware-Befehl über `GET_STATUS`, ob EP0 wieder antwortet. Die Leseprobe ist auf vier Versuche in 1,5 Sekunden begrenzt.

Wenn vier Wiederholungen eines `NetworkError` beim Lesen nicht helfen oder ein USB-Steuertransfer mit `NetworkError` scheitert, versucht der Worker einmal pro Empfangskonfiguration einen Firmware-Neustart: alte Transfers durch Schließen beenden, native Empfangsinstanz bereinigen, Geräte-CPU mit der bereits geladenen RAM-Firmware neu starten, die neue USB-Anmeldung anhand derselben Kennung ermitteln und mit den gewählten Einstellungen initialisieren. Das alte USB-Objekt wird nicht erneut verwendet. Schlägt auch das fehl, bleiben die ursprüngliche Meldung und der Fehler des Neustarts sichtbar. Berechtigungsfehler und Abziehen lösen keinen Firmware-Neustart aus. Bei einem Lese-Timeout gilt der unten beschriebene zweistufige Wiederanlauf. Ein bereits betriebsbereiter RSP wird ausschließlich im Worker geöffnet; die Vorbereitung im Hauptthread wird nur beim Laden der Firmware benötigt.

Steuerfehler werden beim Stoppen des bisherigen Tuners, beim Start der neuen Konfiguration und beim laufenden Abstimmen geprüft. Ein beim Stoppen entstandener Fehler wird vor dem Ersetzen des USB-Transports ausgewertet. Fehlgeschlagene Steuerbefehle werden nicht einzeln erneut gesendet; nach einem `NetworkError` sind weitere Steuerbefehle derselben fehlerhaften Sitzung gesperrt. Die ursprüngliche Meldung enthält die Richtung IN/OUT sowie Anforderung, Wert und Index. Abziehen, fehlende Berechtigung, Abbruch und unvollständige Antworten erzeugen keinen automatischen Firmware-Neustart. Ein Timeout beim ersten Start bleibt ebenfalls ein Startfehler.

Der zuvor verwendete USB-Busreset startet die Gerätefirmware nicht neu: `firmware/src/usb_isr.c` setzt beim Busreset nur USB-Interruptmasken und den Geschwindigkeitsstatus. Die neue Wiederherstellung verwendet deshalb die CPU-Sequenz aus OpenRSPs `src/service/Firmware.cpp` (`resetBridgeCpu`): Vendor-OUT `0x41`, Wert `0x8008`, danach Vendor-OUT `0x40`, Wert `1`. Die Firmware trennt dabei die USB-Verbindung und führt einen Softreset aus. Es werden weder Firmwareblöcke neu geschrieben noch EEPROM-Zugriffe ausgeführt. Eine beim Reboot verlorene USB-Antwort gilt nur dann als erfolgreich, wenn das Gerät anschließend neu angemeldet und freigegeben erscheint.

Falls nach einem Lesestillstand der Empfangsneustart scheitert und auch die Vorbereitung des Firmware-Neustarts mit einem `NetworkError` fehlschlägt, setzt der Worker einmalig die USB-Verbindung zurück. Nach dem Schließen öffnet er nur ein eindeutig zugeordnetes, freigegebenes Gerät neu und beginnt die Vorbereitung von vorn. Ein bereits gesendeter CPU-Neustartbefehl wird nicht wiederholt. Bleibt die Steuerung blockiert, ist eine manuelle USB-Trennung erforderlich.

Chrome kann nach der Neuanmeldung eine erneute Freigabe verlangen. Dann meldet OpenSDR nach höchstens acht Sekunden Wartezeit: „Empfang starten“ anklicken und RSPduo auswählen. Ein automatischer Browserdialog außerhalb eines Klicks ist nicht möglich. Die Wiederherstellung wird nicht in einer Schleife wiederholt; der normale Start ohne Fehler führt keinen Firmware-Neustart aus. Ein bewusster Tuner-, Eingangs- oder Ratenwechsel und andere Einstellungen, die den nativen Empfang vollständig neu initialisieren, erlauben einen neuen Wiederherstellungsversuch. Ein beim ersten Start bereits genutzter Firmware-Neustart blockiert dadurch nicht mehr die Wiederherstellung nach dem Tunerwechsel. Identische Einstellungen, erfolgreiche Lesevorgänge und laufende Frequenz-/LNA-Abstimmung setzen diese Begrenzung nicht zurück.

Die Browseranzeige **Gekoppelt** bedeutet, dass die USB-Freigabe gespeichert ist; sie bestätigt keinen laufenden Empfang. Ein `NetworkError` beim Lesen von IN 1 ist ein USB-Übertragungsfehler. Solche Bulk-Transfers werden wie in OpenRSP erneut eingereicht und die Folgedaten neu auf Paketgrenzen ausgerichtet. Alte Paketreste werden verworfen. Maximal vier Wiederholungen pro Lesevorgang und das gemeinsame Zeitlimit pro Datenblock begrenzen die Wiederherstellung. Bei wiederholtem Fehler bleibt die ursprüngliche Browsermeldung sichtbar. Abziehen, Abbruch, fehlende Berechtigung und bereits geschlossene Verbindungen werden nicht auf diese Weise wiederholt.

Vorübergehende Bulk-Überläufe (`babble`), beispielsweise beim Wechsel zwischen Tuner 1 und 2, werden wie im OpenRSP-Transport behandelt: Der betroffene Transfer und ein unvollständiger alter Paketrest werden verworfen. Die folgenden Daten werden erneut auf Paketgrenzen ausgerichtet. Maximal vier Überläufe pro Lesevorgang werden überbrückt; ein anhaltender Fehler bleibt sichtbar. Ein Überlauf löst keine STALL-Freigabe aus.

Einzelne erfolgreiche USB-Transfers ohne Nutzdaten werden übersprungen. Kurze Transfers werden vor der Paketausrichtung und DSP-Verarbeitung gesammelt. Ein blockierter Bulk-Endpunkt (`stall`) wird einmal pro Datenstrom freigegeben; nachfolgende Daten werden neu ausgerichtet. Maximal vier Sekunden pro Datenblock und höchstens 32 leere Transfers verhindern endloses Warten.

Der USB-Worker liest laufend weiter, auch wenn die Oberfläche beim Verändern steiler Audiofilter vorübergehend keine IQ-Blöcke anfordert. Ein begrenzter Puffer hält höchstens acht vollständige Rohblöcke (3 MiB Nutzdaten). Bei Überlast werden die ältesten ganzen Blöcke verworfen, damit weder der Speicher noch die Verzögerung unbegrenzt wachsen. Der native Samplezähler erkennt diese Lücken. Auch RF-/Gain-Bestätigungen laufen über denselben geordneten Puffer; beim Frequenzwechsel werden alte gepufferte und bereits wartende Blöcke verworfen. Ein kurzes Audio-Aussetzen unter hoher Rechenlast bleibt möglich, die USB-Leseaufträge hängen jedoch nicht mehr von der Bedienoberfläche ab.

Bleiben während des laufenden Empfangs bei 8 MS/s nach erfolgreicher Paketausrichtung vollständige USB-Datenblöcke aus, versucht OpenSDR nach einer Sekunde einen Empfangsneustart. Beim Start und bei allen anderen Abtastraten beträgt das Leselimit vier Sekunden. Das gilt auch während einer Frequenzabstimmung. Zuerst wird die alte USB-Sitzung genau einmal geschlossen und deren vollständige Freigabe abgewartet. Die native Bereinigung arbeitet dabei ausschließlich gegen den gesperrten alten Transport. Danach wird dasselbe freigegebene Gerät erneut geöffnet und mit STOP, Flush und START vollständig eingerichtet. Frequenz (beim Abstimmen die Zielfrequenz), Tuner, Rate, AGC, Verstärkung, PPM und Filter bleiben erhalten. Alte gepufferte Samples werden verworfen. Spektrum und Wasserfall bleiben während der Unterbrechung stehen und laufen mit neuen Samples weiter. Scheitert diese neue USB-Sitzung mit einem bestätigten `NetworkError`, bleibt sie erneut ohne Daten oder steht der zunächst wieder angelaufene Datenstrom vor zehn Sekunden ausgelieferten Samples erneut still, folgt als zweite Stufe der bereits begrenzte Firmware-Neustart. Auch vor dieser Stufe wird die fehlgeschlagene Sitzung vollständig freigegeben. Ein erfolgreicher, stabiler Empfangsneustart startet die Firmware nicht neu. Bei erneutem Fehler bleiben ursprünglicher Timeout, Fehler des Empfangsneustarts und gegebenenfalls Firmwarefehler gemeinsam sichtbar.

Beim Lese-Timeout erfasst der Worker alle noch ausstehenden Bulk-Aufträge einschließlich des gerade erwarteten Auftrags. Nach dem Schließen wartet er bis zu 500 ms auf deren Abschluss. Die DVB-Diagnose protokolliert USB-An- und Abmeldungen sowie bei einem Timeout den Zeitpunkt des letzten Dateneingangs und den letzten bereits vor dem Schließen beobachteten Transferfehler. Die Browserkonsole meldet die Anzahl, den Status und die insgesamt noch eingetroffenen Bytes oder eine ausstehende Bestätigung.

Beim automatischen Wiederanlauf kann die Schnittstelle nach dem Schließen noch kurz belegt sein. Beim Empfangsneustart und vor dem ersten Firmware-Befehl versucht OpenSDR bei vorübergehenden Verbindungsfehlern jeweils bis zu sechsmal innerhalb von drei Sekunden, die Schnittstelle des gleichen Empfängers zu übernehmen. Erst nach erfolgreichem Schließen folgt ein weiterer Versuch. Ein Berechtigungsfehler beendet den Vorgang. In der DVB-Diagnose nennt `usbRecovery` bei `claimFailed` die Phase und die Nummer des Versuchs.

Scheitert nach dem Lese-Timeout und dem Empfangsneustart auch die Vorbereitung des Firmware-Neustarts mit einem USB-Übertragungsfehler, ist einmalig ein USB-Reset möglich. Nach dem USB-Reset prüft OpenSDR bis zu drei Sekunden lang, ob das Gerät wieder verfügbar ist. Meldet sich das Gerät bei der Statusabfrage ab, wird die alte Verbindung verworfen. Innerhalb der verbleibenden Zeit kommt nur ein eindeutig zugeordnetes, neu angemeldetes Gerät mit derselben Seriennummer infrage. Nach dem Firmware-Neustart bleibt das Zeitfenster von acht Sekunden für die Neuanmeldung bestehen. In beiden Fällen sind bei vorübergehenden Verbindungsfehlern bis zu sechs Öffnungsversuche mit zunehmenden Pausen möglich. Jeder Versuch schließt die vorherige Sitzung vollständig ab. Die Prüfung betrifft nur das ausgewählte Gerät. Bei verweigerten Berechtigungen, mehreren passenden Geräten oder fehlgeschlagener Freigabe endet die Wiederherstellung. Ein bereits gesendeter CPU-Neustart wird dabei nicht wiederholt.

Erst nach zehn Sekunden tatsächlich ausgelieferter Samples ist ein weiterer automatischer Empfangsneustart möglich. Bloßes Warten, einzelne erfolgreiche Antworten oder Frequenzwechsel geben keinen neuen Versuch frei; ein bewusster vollständiger Konfigurationswechsel schon. Auch die Firmware-Stufe erfolgt höchstens einmal pro Empfangskonfiguration. Scheitert sie oder steht der Empfang danach gleich wieder still, endet der Empfang mit der ursprünglichen Zeitüberschreitung und gegebenenfalls den zusätzlichen Neustartfehlern. Ein Timeout schon beim allerersten Start, Abziehen, Abbruch, fehlende Berechtigung und fremde USB-Timeoutfehler starten keinen solchen Wiederanlauf. Die Ursache des beobachteten Hardwarestillstands ist damit nicht nachgewiesen; diese Wiederherstellung wird mit simulierten USB-Transfers und dem echten WASM-Kern geprüft.

Bleibt der Fehler bestehen, enthält die Meldung jetzt den USB-Status, Endpunkt und gegebenenfalls die Datenlänge oder den ursprünglichen Browserfehler. Bei einem dauerhaft blockierten oder leeren Datenstrom RSPduo kurz vom USB trennen, wieder anschließen und erneut auswählen. Ein Neustart des lokalen Webservers setzt den USB-Empfänger nicht zurück.

## Empfängereinstellungen

Alle Regler im Empfängerfenster werden pro USB-Gerät gespeichert und beim Auswählen wieder angewendet: Gain/AGC, Tuner, Eingang, LNA/ZF, Sperrfilter, Bias-Tee, Abtastrate, Direct Sampling, PPM, Filterbreite je Betriebsart, Stereo, Rauschsperre, Deemphasis, CW-Tonhöhe und Puffergröße. Die Kennung besteht aus Empfängertyp, USB-Hersteller-/Produkt-ID und Seriennummer. Geräte ohne Seriennummer teilen sich ein Profil je USB-Modell. Die bisherigen Werte werden als Ausgangswerte übernommen.

Die Profile gehören zur Einstellungssicherung. Auch ältere Sicherungen lassen sich weiter laden; deren Werte haben Vorrang vor früher gespeicherten Profilen. Temporäre DAB-Vorgaben und das Testsignal überschreiben die gespeicherten Hardwarewerte nicht. Im RDS-/DLS-Fenster erscheinen nur Senderdaten und empfangene Texte; die Statuszeile und ECC-Anzeige entfallen. Die interne ECC-Verarbeitung für Verkehrsmeldungen bleibt aktiv.

| Einstellung | Verhalten |
| --- | --- |
| Tuner | Tuner 1 oder 2, jeweils einer aktiv; kein gleichzeitiger Dual-Tuner-Empfang |
| Eingang | Tuner 1: SMA oder Hi-Z bis 30 MHz; Tuner 2: SMA |
| LNA-Stufe | Frequenzabhängige Auswahl; höhere Stufe reduziert die Verstärkung |
| ZF | Automatische Regelung oder manuell 20–59 dB Verstärkungsreduktion |
| Sperrfilter | UKW und DAB; MW für Tuner 1 |
| Bias-Tee | Nur Tuner 2; wird mit dem Geräteprofil gespeichert |
| Abtastrate | 1,024 / 2,048 / 2,4 / 4 / 6 / 8 / 10 MS/s |

10 MS/s beschreibt den digitalen Frequenzbereich, nicht 10 MHz nutzbare analoge Bandbreite: Das Hardwarefilter reicht bis 8 MHz. Das automatisch gewählte Hardwarefilter beträgt bei 1,024–4 MS/s 1,536 MHz, bei 6 MS/s 6 MHz und bei 8/10 MS/s 8 MHz. Bei 1,024 MS/s erfolgt eine Dezimation aus 2,048 MS/s. DAB bleibt auf 2,048 MS/s mit 1,536-MHz-Hardwarefilter. Hohe Raten hängen von USB-Verbindung und Rechenleistung ab. Filtervorgaben sind weiterhin keine zusätzlichen Decoder.

Geräteauswahl, Tuner, Eingang, Gain und Filter werden gespeichert; RTL-SDR und SDRplay behalten getrennte Abtastraten. USB-Berechtigungen erteilt weiterhin der Browser. Bias-Tee nur für dafür geeignete angeschlossene Geräte bewusst einschalten.

## USB-Zugriff

- **macOS:** Chrome/Edge, einschließlich Intel-Macs. Falls die Schnittstelle belegt ist, SDRconnect/SDRuno und einen laufenden SDRplay-Dienst beenden.
- **Windows:** Für direkten WebUSB-Zugriff muss die RSPduo-Schnittstelle an WinUSB gebunden sein. Ein Treiberwechsel kann die Verwendung mit Herstellerprogrammen beeinflussen; die Anwendung ändert keine Treiber selbst.
- **Linux:** USB-Zugriffsrechte für VID `1df7`, PID `3020`, beispielsweise über eine passende udev-Regel. Andere Programme dürfen die Schnittstelle nicht belegen.

## Bauen und prüfen

Für die Anwendung: Node.js 22 oder neuer, `npm ci`, `npm test`, `npm run build` im Ordner OpenSDR. Vorgebaute OpenRSP-Dateien liegen bei.

Für einen neuen nativen Kern: Emscripten 3.1.74 aktivieren, Python 3 mit `tarfile`-Datenfilter und SDCC/binutils installieren, dann `python3 scripts/build-openrsp.py`. Das Skript prüft zuerst den Hash des Originalarchivs. Der Workflow `.github/workflows/openrsp.yml` beschreibt die Buildumgebung. Protokoll, DSP und freie Firmware stammen aus OpenRSP 3.15.2-49; siehe THIRD_PARTY_NOTICES.md.

Die automatischen Tests verwenden simulierte USB-Geräte und synthetische IQ-Pakete. Der Tunerwechseltest durchläuft 1 → 2 → 1 → 2 → 1 mit dem echten WASM-Kern, verzögertem USB-Schließen, wartenden Leseaufträgen, einem erneut zu synchronisierenden Endpunkt und Überlaufserien. Sie ersetzen keinen Empfangstest am Gerät.

## DVB-T2-Diagnose bei Blockfehlern

Im JSON-Verlauf und in der Datei `history.json` der Diagnose-ZIP steht `fecGroup.utc` für das Ende der Decodierung. Die Liste `failures` enthält für jeden fehlerhaften Block seine Nummer seit der Synchronisation, die Anzahl der LDPC-Runden `steps` und gegebenenfalls die Runden des zweiten Versuchs `retrySteps`. Bei `budget: true` fehlten Zusatzrunden oder ein weiterer Versuch. Das ist keine Aussage darüber, ob der Versuch erfolgreich gewesen wäre.

Die Zellen der Blöcke einer zeitverschachtelten Gruppe liegen in denselben OFDM-Symbolen. Deshalb teilen sich die Blöcke die Messungen unter `signal`. `before` ist das letzte ausgewertete Symbol vor Beginn der Gruppe. Es fehlt direkt nach der ersten Synchronisation. `first` und `last` markieren den Empfangsbereich, `worstPilot` die höchste Pilotabweichung darin. `estimatedUtc` ist aus dem Ausgabezeitpunkt des I/Q-Blocks und der Sampleposition geschätzt. USB- und Treiberlatenz bleiben darin enthalten.

| Messwert | Bedeutung |
| --- | --- |
| `powerDbfs` | Mittlere digitale I/Q-Leistung in dBFS aus jedem 16. Wert des FFT-Fensters |
| `prefixCorrelation` | Normierte Übereinstimmung von Schutzintervall und Symbolende, nahe 1 bei guter Übereinstimmung |
| `pilotErrorPct` | Relative RMS-Abweichung jedes vierten inneren Pilotträgers von der Interpolation seiner Nachbarn in Prozent. Auch Mehrwegeempfang beeinflusst diesen Wert. |
| `frequencyOffsetHz` | Geschätzter Frequenzversatz aus ganzzahliger Trägerverschiebung und nachgeführter Phase |
| `gain` | AGC-Modus, LNA-Stufe, konfigurierte ZF-Absenkung und letzter vor Verarbeitung angeforderter Registerwert in dB. `toggle` stammt aus dem USB-Paketkopf und wechselt bei der Gain-Rückmeldung. |

`statistics.json` enthält zusätzlich die Wechsel von `rspGain` mit Sampleposition `at` innerhalb des jeweiligen I/Q-Blocks. `command.grDb` ist der zuletzt erfolgreich gesendete Stellwert. Das Gerät liefert im Paketkopf ein Umschaltbit, keinen gemessenen Verstärkungswert.

Bei aktiver P2-Referenz enthält `signal.p2` die normierten Restenergien für den doppelten Pilotabstand (`residual`) und bei 16K auch den einfachen Abstand (`nearby`). `width` bezeichnet die Bandbreite der Interpolation, `local` das Gewicht der lokalen Abweichung der Datenpiloten.
