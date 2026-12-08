# OpenSDR: DAB und DAB+ (experimentell)

Vollständige DLS-Meldungen erscheinen im gemeinsamen Fenster **RDS / DLS**. Wie bei RDS gelten zehn Meldungen je Bereich, Wiederholungserkennung, Zeit-/Quellenhinweise, Meldungszähler und **Werbung Stumm**. Der zusätzliche DL+-Decoder ordnet empfangene Titel-/Interpret-, Wetter- und Verkehrstags vor der Anzeige zu. Ohne DL+ werden Texte nach der gleichen kurzen Wartezeit wie RDS angezeigt; Titel werden nicht aus unstrukturiertem Text geraten. Musiktitel bleiben getrennt nach Empfangsquelle, Kanal und Service-ID gespeichert, können kopiert werden und sind in Einstellungssicherungen enthalten. Beim Programmwechsel werden die übrigen Meldungen geleert.

Das Fenster **TMC / TPEG** dekodiert neben RDS-TMC jetzt **unverschlüsselte TPEG2-TEC-Verkehrsmeldungen** aus DAB-Paketdiensten. Wiederholungen, Sortierung, Regionen, Zähler und Aufhebungen folgen den TMC-Regeln; TPEG-Ablaufzeiten werden zusätzlich überwacht. TMC-Ortsverweise verwenden die vorhandenen Tabellen; OpenLR zeigt zunächst Koordinaten. Andere TPEG-Anwendungen und verschlüsselte Inhalte sind nicht enthalten. [Unterstützter Umfang und Tests](TPEG.md). DL+-Verkehrstexte bleiben davon unabhängig im RDS-/DLS-Fenster.

DL+-Implementierung: `src/dls.js` und `src/dab-worker.js`, nach [ETSI TS 102 980 V2.1.2](https://www.etsi.org/deliver/etsi_ts/102900_102999/102980/02.01.02_60/ts_102980v020102p.pdf). Getestet mit segmentierten Labels/Tags, fehlerhaften CRCs, falschen Link-Bits sowie dem DAB/DAB+-Audiopfad. Die Zuordnung muss zusätzlich mit real ausgestrahltem DL+ geprüft werden.

1. `index.html` in Chrome oder Edge öffnen.
2. **DAB** unter Betriebsart wählen.
3. Im Fenster **DAB / DAB+** den gewünschten Kanal wählen, z. B. **5C**.
4. **Empfang starten**, den RTL-SDR auswählen und auf die Programmliste warten.
5. Ein Programm im DAB-Fenster oder in der **Senderliste** anklicken. DAB (MP2) und DAB+ (AAC/HE-AAC) werden automatisch erkannt.

Die Programmliste kommt aus dem tatsächlich empfangenen Ensemble, nicht aus einer
Internetdatenbank. Die Senderbuttons passen sich flexibel der Fensterbreite an. Lange Namen werden umgebrochen; beim Darüberfahren zeigt der Hilfstext den vollständigen Namen. Leere DAB-Informationen werden ausgeblendet, auch nach dem Stoppen des Empfangs. Bei aktiver Betriebsart DAB zeigt auch die Senderliste die Programme dieses Kanals; Suche nach Name, Kanal oder Frequenz ist möglich. Senderpaket, Programme, Bitrate, Radiotext und Decoderstatus
werden angezeigt. Die letzte Betriebsart, Frequenz und Programm-ID werden lokal
und in der JSON-Sicherung gespeichert. Ein DAB-Favorit merkt sich auch das ausgewählte Programm. Alle Fenster bleiben frei andockbar. Im Standard liegt DAB direkt unter Betriebsart und RDS direkt darunter; beide Fenster sind zunächst eingeklappt. Ein vorhandenes Layout bleibt erhalten; **Einstellungen → Layout zurücksetzen** stellt den neuen Standard her.

**Ohne Stick testen:** Quelle **Testsignal** wählen, danach Betriebsart **DAB**.
Kanal **5C / 178,352 MHz** enthält das künstliche Ensemble **OFFgrid DAB** mit
**OFFgrid Plus** (DAB+) und **OFFgrid Classic** (DAB). Beide spielen den originalen
OFFgrid-Testjingle. Das Testsignal durchläuft OFDM, Kanaldecodierung und die echten
Audio-Codecs. Es wird dabei kein Funksignal empfangen.

DAB stellt 2,048 MS/s und normales Tuner-Sampling automatisch ein. Eine andere
Abtastrate und Direct Sampling sind in dieser Betriebsart gesperrt. DAB verwendet
die vorhandene Lautstärke und das Audiofenster. Mono/Stereo und Audiobandbreite
bestimmt der Sender; analoge Deemphasis und Rauschsperre sind nicht anwendbar.

Die Audioausgabe puffert DAB zunächst für 300 ms und reiht auch unterschiedlich lange Audioblöcke lückenlos aneinander. Stoppen und Schließen der Seite geben die Audioausgabe frei; nach dem Öffnen den Empfang erneut starten. Der Puffer bleibt zeitlich begrenzt. Die automatische Spektrumskala schätzt den Rauschboden bei DAB außerhalb des breiten Nutzsignals; manuell gewählte Pegelgrenzen bleiben erhalten.

Die Verarbeitung läuft in lokalen Web Workers mit WebAssembly; es wird kein
Decoderdienst, CDN oder Server aufgerufen. `file://` benötigt keine nachgeladenen
WASM-Dateien: die Daten sind im lokalen `vendor/dab/runtime.js` eingebettet.
Falls der Browser WebUSB bei Datei-Aufrufen sperrt, `zsh Start.command` auf dem Mac oder
`python3 scripts/serve.py` (Windows: `py -3 scripts/serve.py`) verwenden (siehe INSTALLATION.md).

## Kanäle suchen

**Suchen** rechts neben der Kanalauswahl startet den Empfang bei Bedarf und prüft alle 41 Band-III-Kanäle. Während der Suche ist der Ton stumm. Pro Kanal gilt ein Zeitbudget von **500 ms einschließlich Abstimmen**, ohne Verlängerung bei schwachen oder unklaren Signalen. Sobald der Decoder DAB synchronisiert hat oder der erste gültige FIC-Block vorliegt, wird der Kanal übernommen und sofort weitergeschaltet. Ensemble-ID und vollständige Programmliste werden nicht abgewartet. Ohne Erkennung wird der Kanal spätestens am Ende seines Zeitbudgets übersprungen.

Mehrere frische Spektren können leere oder schwache Kanäle schon nach etwa 0,3–0,4 Sekunden verwerfen. Einzelne schmale Störträger und der DC-Peak zählen nicht als DAB-Band; ein Pegelausschlag allein gilt nicht als Treffer. Die Schnellsuche kann schwache Sender bewusst übergehen. Für 41 Kanäle sind höchstens rund **20,5 Sekunden Prüfzeit** vorgesehen. Geräteinitialisierung sowie ein blockierender USB-Treiber oder Browser können die tatsächliche Gesamtdauer erhöhen.

**FIC** bedeutet *Fast Information Channel*: Steuerdaten zur Kanalbelegung und zu den Programmen, beispielsweise deren Namen. Die Datenblöcke heißen FIB (*Fast Information Block*). Der Suchlauf muss diese Angaben nicht vollständig sammeln; nach Auswahl eines Kanals lädt der normale Empfang die Programmdaten weiter. [Begriffe bei WorldDAB](https://www.worlddab.org/standards/glossary).

Nach Abschluss enthält die Auswahl nur noch gefundene Kanäle. Der zuvor eingestellte Kanal wird wiedergewählt, wenn er gefunden wurde, sonst der erste Treffer. Sind keine Kanäle empfangbar, bleibt die Liste leer und die vorherige Frequenz erhalten. **Suchen** prüft bei jedem neuen Lauf wieder alle Kanäle. Die Ergebnisse bleiben lokal und in JSON-Sicherungen gespeichert, getrennt für USB und Testsignal.

**Abbrechen** stellt die vorherige Abstimmung wieder her und behält die bisherige Kanalliste. Manuelles Abstimmen, Wechsel der Betriebsart oder Stoppen beendet den Suchlauf ebenfalls und übernimmt die neue Bedienaktion. Im Testsignal wird nur Kanal 5C gefunden. Nach Standort- oder Antennenwechsel erneut suchen; ein einmaliger Suchlauf ist keine Garantie für dauerhaften Empfang.

## Grenzen dieser ersten Version

- Mode I, Band III, Kanäle 5A–13F einschließlich 10N/11N/12N.
- Band-III-Kanalsuchlauf und manuelle Kanalwahl; kein L-Band/Mode II–IV.
- Keine Anzeige von Slideshow/SPI-Bildern in dieser Version.
- Stabiles IQ-Signal und ausreichende CPU-Leistung erforderlich. Bei über einer
  Sekunde Worker-Rückstand wird der Decoder gestoppt und ein Fehler angezeigt;
  Empfang stoppen/starten setzt ihn zurück.
- Automatische Tests prüfen beide Codecs mit synthetischem IQ. Ein echter
  RTL-SDR und Empfang am Standort wurden bei der Integration nicht geprüft.

## Decoder und Lizenzen

DAB-Demodulation: [OFFgrid-SDR](https://github.com/diddy-boy/OFFgrid-SDR),
Commit `4df4ec704754d821454bc076d2a6a992f604c3b1` (GPL-3.0-or-later).
DAB+ Audio: FAAD2 (GPL-2.0-or-later, hier unter GPLv3).
DAB Audio: pl_mpeg (MIT) mit GPL-Wrapper von OFFgrid-SDR.

Die verteilte Gesamtanwendung steht jetzt unter GPL-3.0-or-later. Frühere
MIT-Bestandteile behalten ihre MIT-Lizenz. Alle Decoderquellen, Patches und
Buildskripte sind unter `third_party/offgrid-dab/` und im fertigen Paket unter
`vendor/dab/source/` vorhanden. Details: THIRD_PARTY_NOTICES.md und LICENSE.
