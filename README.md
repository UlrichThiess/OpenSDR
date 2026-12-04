# WebSDR

Eigenständige deutschsprachige Weboberfläche für einen RTL2832U-Stick. Empfang und Demodulation laufen mit [Web RTL-SDR](https://github.com/jtarrio/webrtlsdr) und [Signals](https://github.com/jtarrio/signals) im Browser. Spektrum und Wasserfall zeigen echte IQ-Daten. Die Oberfläche ist eine eigene Implementierung und enthält keine Dateien von Richy Schley.

## Fertige Version verwenden

Den Ordner [`ready/`](ready/) vollständig kopieren und darin **`index.html` in Chrome oder Edge öffnen**. Ohne Stick oben **Testsignal (ohne Stick)** wählen; bei einem echten RTL2832U-Stick **USB-Stick**. Die HTML-Datei enthält Anwendung, Bibliotheken und Senderlisten; es ist keine Installation und keine Internetverbindung erforderlich. Die kurze Anleitung steht in [`INSTALLATION.md`](INSTALLATION.md). Lizenztexte und Quellen sind im selben Ordner enthalten.

## Alternative: Entwicklung auf dem Mac

1. RTL-SDR-Stick anschließen. Andere SDRs, insbesondere SDRplay RSPduo, werden nicht unterstützt.
2. `Start.command` doppelklicken (oder im Terminal `zsh Start.command`). Es öffnet Chrome unter `http://127.0.0.1:4173/`. Das Terminalfenster offen lassen.
3. Auf **Empfang starten** klicken und den USB-Stick im Browser auswählen.

Für den einfachen Test sind keine npm-Pakete nötig. Die Bibliotheken werden über jsDelivr geladen; beim ersten Aufruf ist daher Internet erforderlich. Die EiBi-Senderliste liegt dagegen lokal im Projekt. `localhost` gilt für WebUSB als sicherer Kontext. Safari und Firefox unterstützen die benötigte WebUSB-Schnittstelle nicht.

Der Starter benötigt Python 3.9 oder neuer. Alternativ funktionieren `npm ci` und `npm run dev` mit Node.js (die angezeigte lokale URL in Chrome öffnen).

## Ohne USB-Stick testen

Oben bei **Signalquelle** den Eintrag **Testsignal (ohne Stick)** wählen und **Empfang starten** anklicken. Ein künstlicher UKW-Sender auf **99,5 MHz** erzeugt einen 440-Hz-Ton und RDS-Daten. Innerhalb weniger Sekunden sollte **TESTFM / PI 1234** erscheinen. Spektrum, Demodulator und RDS-Decoder verarbeiten dabei dieselben erzeugten IQ-Daten. Die Testquelle ist ausdrücklich als simuliert gekennzeichnet. Die Lautstärke lässt sich auf 0 setzen.

## Fertige Version neu bauen und selbst hosten

```sh
npm ci
npm test
npm run build
```

Das komplette Verzeichnis `ready/` als statische Website bereitstellen, beispielsweise hinter Nginx und HAProxy. `ready/index.html` kann ebenfalls direkt als Datei geöffnet werden. Für WebUSB über eine öffentliche Adresse ist **HTTPS** erforderlich. Der SDR-Stick steckt **am Rechner des Besuchers**, nicht am Server. Das Empfangssignal wird nicht an den Webserver übertragen.

## Funktionen

- WFM, NFM, AM, USB, LSB und CW; Frequenz, Schrittweite, AGC, Verstärkung, Abtastrate, PPM, Direct Sampling und Lautstärke.
- Kompakte Bedienkonsole: Empfänger links, Spektrum und Wasserfall rechts, RDS unmittelbar darunter.
- Im Diagramm klicken zum Abstimmen, mit dem Mausrad zoomen (1× bis 32×). Wasserfallkontrast einstellbar. Frequenzfeld mit Pfeiltasten oder Mausrad abstimmen; Schrittweite automatisch nach Betriebsart oder manuell.
- Suche in der EiBi-Senderliste mit UTC-Datum, Uhrzeit und Wochentagen; Eintrag anklicken zum Abstimmen. Die aktuelle lokale Kopie ist **B26 (Winter 2026/27)**.
- Deutsche UKW-Beobachtungen aus [OnAir-channels](https://github.com/adswill/OnAir-channels) als zweite lokale Datenquelle (CC0). Sie zeigen Programm und Beobachtungsort, soweit vorhanden. Die Liste hat keine Sendezeiten, ist regional lückenhaft und identifiziert den eigenen Empfang nicht sicher. Für UKW ist die tatsächliche RDS-Anzeige maßgeblich.
- Experimenteller RDS-Decoder für WFM: 57-kHz-Unterträger, CRC-geprüfte Gruppen, PI, PS und Radiotext. Er ist mit einem synthetischen FM/RDS-Signal getestet, noch nicht mit einem echten Sender.
- Eigene Frequenzen werden nur im `localStorage` des Browsers gespeichert.

## Geprüfter Stand

Der lokale Browserstart, Moduswechsel, Filterbreiten, Frequenzwahl einschließlich 100-Hz-Schritten, Sendersuche, UTC-Zeitfilter und Zoom wurden im Browser geprüft. Das simulierte FM-Signal wurde durch die echte Verarbeitungskette bis zum RDS-Sendernamen dekodiert. Automatische Tests prüfen zusätzlich CSV-Felder mit Kommas, Frequenzsuche, Wochentage, Mitternachtswechsel und RDS-CRC. Ein Empfangstest mit einem angeschlossenen RTL-SDR-Stick steht noch aus.

Zum Aktualisieren der EiBi-Saison (Internet erforderlich): `node scripts/update-eibi.mjs`. Die Datei `public/eibi.csv` und die Saison-Metadaten anschließend committen.

Für neue UKW-Beobachtungen: `npm run update:fm`; danach `public/fm-de.csv` committen.

## Quellen und Grenzen

EiBi-Daten: [Eike Bierwirth, eibispace.de](https://www.eibispace.de/), Saison B26. Die lokale CSV wurde aus einem [öffentlichen Spiegel](https://github.com/cdburgess75/SkyWave/tree/data) bezogen und kann mit dem Skript von der Originalquelle aktualisiert werden. UKW-Daten: [OnAir-channels](https://github.com/adswill/OnAir-channels), `fm/DE.csv`, CC0 1.0. Web RTL-SDR und Signals stehen unter Apache 2.0. WebSDR selbst steht unter MIT. Die jeweiligen Lizenztexte, Urheber und Datenbedingungen stehen in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). Der RDS-Decoder ist eine eigene experimentelle Implementierung; die reale Empfangsqualität hängt von Stick, Sender und USB-/Browserumgebung ab.
