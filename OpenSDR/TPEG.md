# TPEG-Verkehrsmeldungen über DAB

OpenSDR dekodiert **unverschlüsseltes TPEG2-TEC (Traffic Event Compact, AID 5)** lokal im Browser. Einen DAB-Kanal einstellen und **TMC / TPEG** öffnen. Signalisierte TPEG-Paketdienste werden automatisch zusätzlich zum Audioprogramm empfangen. Auf dem eingestellten Multiplex muss ein solcher Dienst ausgestrahlt werden.

## Anzeige

- Ereignisse und Hauptursachen wie stockender/stehender Verkehr, Unfall, Baustelle, Sperrung, Hindernis und Falschfahrer werden angezeigt. Unbekannte Ereignis-/Ursachencodes bleiben als Codes erkennbar.
- Straßen-/Ländersortierung, grüne Markierung der neuesten sichtbaren Meldung und Regionsfilter entsprechen TMC. Ausland und nicht sicher zugeordnete Regionen bleiben sichtbar. Bei Regionswahl steht **sichtbare Anzahl / Gesamtanzahl** im Kopf; ohne Regionswahl nur die Gesamtanzahl. Null wird ausgeblendet.
- Identität: ursprünglicher TPEG-Dienst, Content-ID und Meldungs-ID. Wiederholungen verändern weder Zeit noch Position. Neuere Versionen ersetzen ältere; ältere Versionen beleben keine aufgehobenen Meldungen. Gleicher Inhalt mit neuer Version verlängert gegebenenfalls die Gültigkeit ohne neue Hervorhebung.
- Aufhebungen werden sofort entfernt. Die explizite MMC-Ablaufzeit wird zusätzlich per Timer überwacht, auch ohne weitere Pakete. Die lokale Uhr muss dafür korrekt sein. Die Event-Endzeit wird nicht mit einer Aufhebung verwechselt.
- Ein Audioprogrammwechsel innerhalb desselben Multiplexes erhält TPEG. Kanalwechsel, Stop/Neustart oder Wechsel zu einer analogen Betriebsart leeren den Empfangsverlauf. TPEG wird nicht dauerhaft gespeichert und gehört nicht zu Einstellungssicherungen. Meldungen und Versionssperren sind zusammen auf 8.192 Einträge begrenzt.

## Diagnose bei fehlenden Meldungen

Der Entwicklungsstand **TPEG-Diagnose 1** zeigt bei DAB im Fenster **TMC / TPEG → DAB-Diagnose** den Empfangspfad. Nach dem Aktualisieren der Anwendung muss diese Kennzeichnung sichtbar sein. Einen DAB-Kanal einstellen, etwa eine Minute empfangen und **Diagnose kopieren** anklicken. Der Bericht kann direkt in eine Fehlermeldung eingefügt werden; es gibt keinen automatischen Upload.

- Signal-Synchronisation, SNR, gültige/gesamte FIC-Blöcke und Parserfehler.
- Paketkomponenten und alle signalisierten Anwendungstypen, auch wenn sie nicht als TPEG erkannt werden. Die TPEG-Zuordnung benennt fehlende FIGs, fehlende FEC-Signalisierung, Verschlüsselung oder nicht unterstützten Fehlerschutz.
- MSC-Bytes, Pakete, RS-Korrekturen und fehlerhafte FEC-Blöcke; Paket-/Datengruppen-CRC und Sequenzlücken.
- TPEG-Frames, SNI-Zuordnungen zu AIDs, dekodierte TEC-Meldungen und genaue Fehlerstufen. Die Verkehrsliste zählt aktive und bereits aufgehobene/abgelaufene Einträge separat.

Der kopierte JSON-Bericht enthält zusätzlich bis zu 64 unterschiedliche FIG-Auszüge und die letzten drei unterschiedlichen TPEG-Nutzdatenauszüge mit jeweils höchstens 1.024 Bytes (längere Gruppen sind als gekürzt markiert). Die Anzeige und Übertragung der Diagnose werden auf einmal pro Sekunde begrenzt. Nach Empfangsstopp bleibt der letzte Stand mit Zeitstempel kopierbar; Kanal-/Quellen-/Betriebsartwechsel trennen die Berichte. Zähler beziehen sich auf die aktuelle Decoderkonfiguration und können bei einem Multiplexwechsel oder einer Neukonfiguration zurückgesetzt werden.

Die Diagnose meldet nur beobachtete Daten und Dekodierergebnisse. Eine fehlende UATy-4-Signalisierung bedeutet zunächst, dass bisher keine TPEG-Anwendung erkannt wurde; sie beweist nicht, dass der Sender dauerhaft kein TPEG ausstrahlt.

## Ortsauflösung und Grenzen

TMC-Ortsreferenzen (LRC-Methode 2) verwenden die mitgelieferten Tabellen für Deutschland, Schweiz und Finnland. Nachbarverweise und Ausdehnung bestimmen den Abschnitt und seine Regionen. Eine ausdrücklich übertragene Orts-ECC wird berücksichtigt; die ECC des DAB-Senders wird niemals einem fremden Ereignis zugeschrieben. Fehlende oder mehrdeutige Tabellen bleiben als Ortscodes sichtbar. Bei unvollständig aufgelöster Ausdehnung bleibt die Meldung in allen Regionen sichtbar.

Bei einer linearen **OpenLR-1.0-Referenz** wird die erste Koordinate angezeigt. Die Zuordnung zu Straßennamen oder Bundesländern benötigt zusätzliche Kartendaten und ist nicht enthalten. Andere Referenzmethoden, insbesondere ETL/GLR/DLR, werden nicht in erfundene Orte übersetzt.

Dies ist eine erste, begrenzte TPEG-Implementierung, kein Decoder sämtlicher TPEG-Anwendungen. **TPEG1-RTM, TFP-Verkehrsfluss, Wetter/Parken, Entschlüsselung, detaillierte Unterursachen/Fahrstreifen/Umleitungen sowie vollständige OpenLR-Kartenauflösung sind nicht enthalten.** Bei einem ausschließlich unbekannten Dienst erscheint ein Hinweis. Empfangene verschlüsselte Inhalte werden als solche gemeldet. DL+-Verkehrstexte bleiben unabhängig davon im Fenster RDS / DLS.

## Empfangskette und Prüfung

FIC-Zuordnung: FIG 0/2, 0/3, 0/8, 0/13 (UATy 4) und 0/14; TDC/DSCTy 5 in Paketmodus mit Datengruppen. Eigenständige MSC-Interleaver laufen neben Audio und SPI. Paketschutz: RS(204,188) über 12 Zeilen, bis zu acht Bytefehler je Zeile, anschließend erneute Syndromprüfung. Paket-CRC, Kontinuitätsindex und Datengruppen-CRC verhindern beschädigte Gruppen. Legacy-Paketdienste ohne FEC/Datengruppen-CRC werden anhand ihrer Signalisierung unterstützt.

TPEG: Transportframe-Typ 1, Header-CRC, Component-Header-CRC, Daten-CRC, SNI Fast-Tuning-Table einschließlich Content-ID/Originator, begrenzte Komponenten-/Attributlängen, MMC und TEC-Ereignisse. Die AID wird aus SNI übernommen, nicht aus der SCID geraten. Unbekannte längencodierte Komponenten werden übersprungen; fehlerhafte Meldungen beenden den Radioempfang nicht.

Die upstream-Datei bleibt unverändert gespeichert. `scripts/dab-source.mjs` ergänzt beim Build geprüfte Integrationspunkte für zusätzliche MSC-Kanäle. Der Worker enthält `src/tpeg.js`, `src/dab-packets.js` und den Adapter; Kopien und vollständige Quellen liegen dem Offline-Paket bei.

Tests prüfen CRC-Testvektoren, SNI aus einem unabhängig dokumentierten Datenstrom, TEC/Ortsdaten, Versionswechsel, Neusynchronisierung, beschädigte Bytes, RS-Korrektur, Regionszähler und Ablaufzeiten. Ein synthetischer OFDM-Sender transportiert TPEG samt absichtlich beschädigten Paketbytes durch FIC, MSC, Interleaver, Viterbi, RS und die Worker-Nachrichten bis zum TEC-Decoder; parallel bleibt die echte WASM-Audiodekodierung aktiv. **Ein Live-Test mit einem ausgestrahlten TPEG-Dienst und RTL-SDR steht noch aus.** Das normale Testsignal behält den bisherigen Audio-/DLS-/SPI-Inhalt.

## Technische Quellen

- [ETSI TS 103 551: Transport von TPEG in DAB](https://www.etsi.org/deliver/etsi_ts/103500_103599/103551/01.01.01_60/ts_103551v010101p.pdf).
- [ETSI EN 300 401: Paketmodus, FEC und FIG-Signalisierung](https://www.etsi.org/deliver/etsi_en/300400_300499/300401/02.01.01_60/en_300401v020101p.pdf), Abschnitte 5.3 und 6.
- [ETSI TS 101 756: registrierte Dienst-/Anwendungstypen](https://www.etsi.org/deliver/etsi_ts/101700_101799/101756/02.04.01_60/ts_101756v020401p.pdf).
- ISO 21219: SFW (Teil 5), MMC (6), LRC (7), SNI (9), TEC (15); [TISA-Übersicht](https://tisa.org/tpeg-primer/).
- [HERE-Dokumentation der TPEG-TMC-Ortsreferenz](https://heremaps.github.io/here-workspace-examples-java-scala/scala/com/here/platform/location/tpeg2/tmc/index.html).
- Unabhängig dokumentiertes Binärlayout und SNI-Testvektor: [binarybase, tpeg_encode.c](https://github.com/binarybase/mhi2-here-online-traffic/blob/545037b5ee07ab567f54e9b10c097b95dcbcef48/backend/tpeg_encode.c); ergänzender Rahmenvergleich mit [nrsc5, TPEG-Entwicklungsarbeit](https://github.com/theori-io/nrsc5/pull/531).

Decoder, Paketkorrektur und Integration sind eigener GPL-3.0-or-later-Code. Es werden keine fremden Decoderbibliotheken, Navigationskarten oder kommerziellen Schlüssel eingebunden.
