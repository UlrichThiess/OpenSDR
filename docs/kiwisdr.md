# KiwiSDR in OpenSDR

Ab Zwischenstand 2.2.7.7 steht unter **Einstellungen → Quelle → KiwiSDR** eine Empfängerauswahl bereit.

- Zuerst wird ein **Kontinent** ausgewählt. Erst danach wird das Verzeichnis geladen; angezeigt und geprüft werden nur Empfänger dieser Auswahl. Die Zuordnung erfolgt lokal anhand der veröffentlichten GPS-Koordinaten und vereinfachter Natural-Earth-Kontinentregionen, unabhängig von Proxy-Adresse oder Domain. **Standort unbekannt** erhält Einträge ohne eindeutige Zuordnung. Eine eigene Adresse kann direkt geprüft werden.
- Innerhalb des Kontinents erscheinen zunächst bis zu **20 verfügbare Empfänger**. **Weitere 20 suchen** erweitert die Auswahl; jede Runde prüft höchstens 60 Adressen mit maximal drei gleichzeitigen `/status`-Anfragen. Dafür werden keine Empfangskanäle geöffnet. Die Suche nach Name, Standort, Host/IP oder Port berücksichtigt alle Empfänger des gewählten Kontinents.
- **Host/IP · Port** zeigt die Verbindungsadresse einschließlich Port (auch Standardport 80/443) und gegebenenfalls Proxy-Pfad. Bei einem Hostnamen wird dieser angezeigt; es findet keine zusätzliche DNS-Auflösung für die Anzeige statt.
- Nicht erreichbare und offline gemeldete Empfänger verschwinden nach der Prüfung aus der Auswahlliste; nachrückende Einträge werden automatisch geprüft. Seitenzahl und Empfängerzahl passen sich an. Gespeicherte Quellen bleiben erhalten. Unter **Alle anzeigen** bleiben belegte oder für externe Anwendungen gesperrte Empfänger mit ihrem Status sichtbar. **Neu laden** lädt das Verzeichnis neu, verwirft alle Prüfergebnisse und berücksichtigt zuvor ausgeblendete Empfänger erneut. Ein fehlender Vermittlungsdienst gilt nicht als Nichterreichbarkeit der einzelnen Empfänger.
- **Alle anzeigen** öffnet die vollständige Liste des ausgewählten Kontinents in Seiten zu jeweils 20 Empfängern. Ohne Kontinentauswahl erfolgen weder Verzeichnisabrufe noch Statusprüfungen. Auch beim erneuten Öffnen wird zuerst ein Kontinent gewählt.
- **+** speichert eine verfügbare Verbindung, wählt sie als Quelle und startet den Empfang. Das Quelle-Menü enthält ausschließlich **USB, KiwiSDR, Testsignal**. Gespeicherte KiwiSDRs erscheinen als eigene Zeilen direkt unter Quelle. Der Name im Einstellungsmenü ist auf acht sichtbare Zeichen begrenzt; der vollständige Name und die Adresse bleiben als Tooltip erhalten. Ein Klick auf den Namen startet den Empfang. Jeder Eintrag besitzt einen **−**-Button. Das Entfernen eines inaktiven Eintrags unterbricht den laufenden Empfang nicht.
- **Eigene KiwiSDR-Adresse** ermöglicht das Prüfen einer öffentlich erreichbaren Adresse. Private Netzadressen werden vom öffentlichen Relay nicht angesprochen.
- Die Empfangsliste bleibt nach Neustart erhalten und ist Teil der Einstellungssicherung. Ein Verbindungsfehler löscht keine gespeicherte Quelle. Keine automatische Wiederverbindung nach Abbruch oder Seitenneuladen.

Nach der Kontinentauswahl und bei **Neu laden** wird die Empfängerliste geladen. Die Hauptquelle ist [AetherSDRs öffentliches KiwiSDR-Verzeichnis](https://cdn.aethersdr.com/kiwi.json), ein stündlich aktualisierter Spiegel der offiziellen KiwiSDR-Liste. HTTPS und CORS ermöglichen den direkten Abruf auch auf einer statischen Website ohne Relay. Der Browser respektiert den vom Anbieter vorgegebenen HTTP-Cache (30 Minuten). Die Quellen sind im Dialog verlinkt.

Parallel wird das lokale Relay-Verzeichnis abgefragt. Es nutzt denselben HTTPS-Mirror und bei Ausfall [Linkfanels Verzeichnis](http://rx.linkfanel.net/kiwisdr_com.js). Die geschützte offizielle Webseite wird nicht abgefragt. Empfänger werden nach URL zusammengeführt; ungültige oder vom Mirror markierte Einträge werden verworfen. Die schnellste erfolgreiche Antwort erscheint sofort. Der Relay-Cache wird höchstens stündlich erneuert. Bei Ausfall bleibt die letzte erfolgreich geladene Liste mit einem Cache-Hinweis sichtbar. Bereits beim ersten Öffnen steht außerdem eine mitgelieferte Startliste aus diesem Verzeichnis bereit (Stand 12. Dezember 2026). Sie ist ausdrücklich datiert und enthält nur Namen, Standorte einschließlich GPS-Koordinaten, URLs und Frequenzbereiche, keine Verfügbarkeitsangaben. Empfangsstatus wird nicht aus Verzeichnisdaten oder dem Cache übernommen, sondern separat geprüft.

Ohne Relay bleibt die Liste sichtbar. Die Statusspalte zeigt dann **Prüfung nicht möglich**, und Plus bleibt deaktiviert. Für die Verbindungsprüfung und den Empfang öffentlicher HTTP-KiwiSDRs ist weiterhin der unten beschriebene Vermittlungsdienst erforderlich.

Die Statusprüfung berücksichtigt `status`, `offline`, `auth`, `users`, `users_max` und `ext_api`. Nur ein aktiver Empfänger mit freiem Platz und ausdrücklich erlaubter externer API erhält ein Plus. Unbekannte API-Freigaben werden nicht als Freigabe behandelt. Ein freier Platz ist keine Reservierung: API-Plätze, Zeitlimits und andere Benutzer können den anschließenden Verbindungsaufbau verhindern. Die endgültige Entscheidung liegt beim KiwiSDR.

## Empfang

Unterstützt: AM, USB, LSB, CW und NFM, bis 10 kHz Filterbreite. Audiofilter, Lautstärke und Stummschaltung von OpenSDR bleiben nutzbar. DAB und UKW-Stereo sowie lokale USB-Geräteeinstellungen werden für KiwiSDR nicht angeboten.

KiwiSDR demoduliert das Audio und liefert unkomprimiertes PCM. OpenSDR passt die Abtastrate fortlaufend an und übernimmt Filterung und Wiedergabe. Ein zweiter WebSocket mit derselben Sitzungskennung liefert den Wasserfall für die 2D-/3D-Darstellung. Die dargestellte RF-Spanne beträgt 96 kHz; die tatsächliche Frequenzauflösung hängt vom entfernten Wasserfall ab. Eine höhere lokale FFT-Einstellung kann diese Auflösung nicht verbessern und ist deshalb deaktiviert. Ohne verfügbaren Wasserfall läuft der Audioempfang mit einem Hinweis weiter. Der Signalpegel wird in dBm nach Angaben des KiwiSDR angezeigt, lokale USB-Quellen weiterhin in dBFS.

Nicht erreichbare bzw. offline gemeldete Empfänger erscheinen in der Browserkonsole mit URL, explizitem Port und Fehlergrund. Bei fehlgeschlagenen WebSocket-Upgrades wird zusätzlich der Fehlercode des Relays abgefragt (z. B. `upstream_websocket_http_404`). Diagnosecodes werden im Relay maximal 30 Sekunden und für höchstens 128 fehlgeschlagene Streams vorgehalten; sie enthalten keine Audio- oder Anmeldedaten.

## Lokal starten

`Start.command` im Projektordner startet den Python-Server einschließlich Relay. Nach einem Update muss ein bereits laufender Server neu gestartet werden. Es sind keine zusätzlichen Python-Pakete erforderlich. Alternativ:

```sh
python3 OpenSDR/scripts/serve.py 4173 --root .
```

Danach `http://127.0.0.1:4173/OpenSDR/` öffnen. Das Relay und die Oberfläche müssen über denselben Ursprung erreichbar sein. Vite allein und reines statisches Hosting stellen den Vermittlungsdienst nicht bereit.

## Bereitstellung auf opensdr.io / IIS

Die bisherige statische Website reicht für öffentliche HTTP-KiwiSDRs nicht aus: Browser blockieren unverschlüsselte WebSockets einer HTTPS-Seite; Statusabfragen sind außerdem meist nicht für fremde Browser-Ursprünge freigegeben. Der neue HTTPS-Verzeichnisspiegel ist hiervon unabhängig.

1. Python 3.9 oder neuer installieren und das vollständige Projekt bereitstellen.
2. `python OpenSDR/scripts/serve.py 4173 --root .` aus dem Projektordner als dauerhaft beaufsichtigten Prozess/Dienst starten. Der Dienst bindet ausschließlich `127.0.0.1`.
3. IIS-WebSocket-Unterstützung, URL Rewrite und Application Request Routing (ARR) installieren; in ARR die Proxyfunktion aktivieren.
4. Nur `/api/kiwi/` einschließlich WebSocket-Upgrades an `http://127.0.0.1:4173/api/kiwi/` weiterleiten. Querystrings erhalten. Ein entsprechender Rewrite-Ausschnitt steht in `docs/kiwi-iis.config`. Das Fragment in die vorhandene `web.config` integrieren, nicht deren MIME- und Zugriffsschutzregeln ersetzen.
5. Für den Python-Dienst `OPENSDR_KIWI_ORIGINS=https://opensdr.io,https://www.opensdr.io` setzen. Diese explizite Origin-Freigabe ist erforderlich, wenn IIS den Host-Header beim Proxyaufruf auf localhost ändert. Keine Wildcard verwenden.
6. Den Vermittlungsdienst nur über die HTTPS-Website veröffentlichen; Port 4173 bleibt von außen geschlossen. Proxy-Timeout mindestens 120 Sekunden. Verbindungslimits und Bandbreite am Reverseproxy passend zur Serverkapazität begrenzen.

Die normale statische Bereitstellung und lokale USB-Empfänger bleiben auch ohne Relay nutzbar. Bei fehlendem Relay zeigt der KiwiSDR-Dialog einen Hinweis zur fehlenden Verbindungsprüfung.

## Transport und Grenzen

Der Relay verbindet ausschließlich zu geprüften öffentlichen IP-Adressen. DNS-Antworten werden vollständig auf private, lokale und Multicast-Adressen geprüft; die ausgehende Verbindung wird an eine geprüfte IP gebunden. HTTP-Redirects werden erneut geprüft. Auch WebSocket-Upgrades folgen höchstens drei Weiterleitungen, einschließlich Port- und Hostwechseln; jede Zieladresse wird erneut auf öffentliche IPs geprüft. Schleifen, unzulässige Ziele und ungültige Handshakes werden abgewiesen. Verzeichnis und Status haben Größenlimits und Zeitüberschreitungen. Die WebSocket-Route akzeptiert nur SND oder W/F, prüft die Origin sowie den Status des Empfängers und reicht keine Cookies oder Browser-Anmeldedaten weiter. Gleichzeitige Statusanfragen und Streams sind begrenzt. Es ist kein allgemeiner HTTP-Proxy.

OpenSDR identifiziert den Vermittlungsdienst als `OpenSDR/<Version> KiwiSDR relay` und verwendet den externen Kiwi-Protokollpfad. Betreiberbeschränkungen werden nicht durch Vortäuschen der Kiwi-Weboberfläche umgangen.

Der KiwiSDR-Betreiber erhält Frequenz, Betriebsart, die Kennung OpenSDR und die öffentliche IP-Adresse des Relays. Beim lokalen Start ist das die öffentliche IP des lokalen Anschlusses. Bei zentralem Hosting kann der Relay-Betreiber die Verbindung ebenfalls technisch zuordnen. Audio wird nicht gespeichert. Bei HTTP-Empfängern ist der Abschnitt vom Relay zum KiwiSDR unverschlüsselt; Browser zum öffentlichen Relay muss HTTPS/WSS verwenden.

Protokollreferenzen: [KiwiSDR](https://github.com/jks-prv/KiwiSDR), [kiwiclient](https://github.com/jks-prv/kiwiclient). Die OpenSDR-Implementierung verwendet eigene Parser und keinen übernommenen Kiwi-Quellcode.
