# TPEG-Verkehrsmeldungen über DAB

OpenSDR dekodiert **unverschlüsseltes TPEG2-TEC (Traffic Event Compact, AID 5)** lokal im Browser. Einen DAB-Kanal einstellen und **TMC / TPEG** öffnen. Signalisierte TPEG-Paketdienste werden automatisch zusätzlich zum Audioprogramm empfangen. Auf dem eingestellten Multiplex muss ein solcher Dienst ausgestrahlt werden.

## Anzeige

- Ereignisse und Hauptursachen wie stockender/stehender Verkehr, Unfall, Baustelle, Sperrung, Hindernis und Falschfahrer werden angezeigt. Unbekannte Ereignis-/Ursachencodes bleiben als Codes erkennbar.
- Ursachencode 15 bedeutet „Rettungs- und Bergungsarbeiten“, Code 29 „Zeitverlust“ (TimeDelay). Die Kennzahl 29 bezeichnet die Art der Information und enthält selbst keine Minutenangabe.
- Straßen-/Ländersortierung, grüne Markierung der neuesten sichtbaren Meldung und Regionsfilter entsprechen TMC. Ausland und nicht sicher zugeordnete Regionen bleiben sichtbar. Bei Regionswahl steht **sichtbare Anzahl / Gesamtanzahl** im Kopf; ohne Regionswahl nur die Gesamtanzahl. Null wird ausgeblendet.
- Identität: ursprünglicher TPEG-Dienst, Content-ID und Meldungs-ID. Wiederholungen verändern weder Zeit noch Position. Eine längere MMC-Ablaufzeit wird auch bei gleicher Version übernommen, ohne neue Zeile oder Hervorhebung. Neuere Versionen ersetzen ältere; ältere Versionen beleben keine aufgehobenen Meldungen.
- Aufhebungen werden sofort entfernt. Die explizite MMC-Ablaufzeit wird zusätzlich per Timer überwacht, auch ohne weitere Pakete. Eine nach Empfangslücken erneuerte, lediglich abgelaufene Meldung darf wieder erscheinen; eine explizit aufgehobene Version bleibt gesperrt. Die lokale Uhr muss dafür korrekt sein. Die Event-Endzeit wird nicht mit einer Aufhebung verwechselt.
- Ein Audioprogrammwechsel innerhalb desselben Multiplexes erhält TPEG. Kanalwechsel, Stop/Neustart oder Wechsel zu einer analogen Betriebsart leeren den Empfangsverlauf. TPEG wird nicht dauerhaft gespeichert und gehört nicht zu Einstellungssicherungen. Meldungen und Versionssperren sind zusammen auf 8.192 Einträge begrenzt.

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
- [ISO 21219-6:2019, Abschnitt 4.1.3](https://cdn.standards.iteh.ai/samples/76729/d43c2cb44d3b494482a6f96cc19d194e/ISO-21219-6-2019.pdf): Auch bei identischer Meldungs-ID und Version muss der MMC auf Änderungen wie eine neue Ablaufzeit geprüft werden.
- Ursachencode 29: [TPEG-Beispiel des slowenischen National Traffic Management Centre](https://nap.si/en/dataset_code?data=codesample&id=4e0e4500-bd1d-4ec5-9988-19a2ccb09c9d), unter anderem Meldung 457701: `tec002_CauseCode=29` mit Unterursachentabelle `tec129:TimeDelay`.
- Ursachencode 15: [SRTI Working Group, Safety related message sets, Revision 4 (2025)](https://dataforroadsafety.com/images/Documenten/SRTITF25001_SafetyrelatedMessage-Sets-DATEXII_DENM_TPEG-TEC_TMC_Revision4%20v10.pdf), Tabelle 3-6: „rescue and recovery work in progress“.
- [HERE-Dokumentation der TPEG-TMC-Ortsreferenz](https://heremaps.github.io/here-workspace-examples-java-scala/scala/com/here/platform/location/tpeg2/tmc/index.html).
- Unabhängig dokumentiertes Binärlayout und SNI-Testvektor: [binarybase, tpeg_encode.c](https://github.com/binarybase/mhi2-here-online-traffic/blob/545037b5ee07ab567f54e9b10c097b95dcbcef48/backend/tpeg_encode.c); ergänzender Rahmenvergleich mit [nrsc5, TPEG-Entwicklungsarbeit](https://github.com/theori-io/nrsc5/pull/531).

Decoder, Paketkorrektur und Integration sind eigener GPL-3.0-or-later-Code. Es werden keine fremden Decoderbibliotheken, Navigationskarten oder kommerziellen Schlüssel eingebunden.
