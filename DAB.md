# DAB und DAB+ (experimentell)

1. `index.html` in Chrome oder Edge öffnen.
2. **DAB** unter Betriebsart wählen.
3. Im Fenster **DAB / DAB+** den gewünschten Kanal wählen, z. B. **5C**.
4. **Empfang starten**, den RTL-SDR auswählen und auf die Programmliste warten.
5. Ein Programm im DAB-Fenster oder in der **Senderliste** anklicken. DAB (MP2) und DAB+ (AAC/HE-AAC) werden automatisch erkannt.

Die Programmliste kommt aus dem tatsächlich empfangenen Ensemble, nicht aus einer
Internetdatenbank. Bei aktiver Betriebsart DAB zeigt auch die Senderliste die Programme dieses Kanals; Suche nach Name, Kanal oder Frequenz ist möglich. Senderpaket, Programme, Bitrate, Radiotext und Decoderstatus
werden angezeigt. Die letzte Betriebsart, Frequenz und Programm-ID werden lokal
und in der JSON-Sicherung gespeichert. Ein DAB-Favorit merkt sich auch das ausgewählte Programm. Alle Fenster bleiben frei andockbar. Im Standard liegt DAB direkt unter Betriebsart. Ein vorhandenes Layout bleibt erhalten; **Einstellungen → Layout zurücksetzen** stellt den neuen Standard her.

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

## Grenzen dieser ersten Version

- Mode I, Band III, Kanäle 5A–13F einschließlich 10N/11N/12N.
- Manuelle Kanalwahl; kein automatischer Bandscan, kein L-Band/Mode II–IV.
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
