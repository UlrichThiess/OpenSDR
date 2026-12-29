# HFDL für OpenSDR

Die drei Quellarchive sind mit `git archive --prefix=<name>/ --format=tar.gz HEAD` aus den folgenden Ständen erstellt. Originalquellen, Lizenztexte und Autorenhinweise sind in den Archiven enthalten.

| Archiv | Quelle | Lizenz |
| --- | --- | --- |
| dumphfdl.tar.gz | [dumphfdl bb7234bd](https://github.com/szpajder/dumphfdl/tree/bb7234bdf12ff1ca5f1dc99a5710555f968c4e6e) | GPL-3.0-or-later, libfec von Phil Karn unter LGPL |
| liquid.tar.gz | [liquid-dsp 1.6.0](https://github.com/jgaeddert/liquid-dsp/tree/8bf87b6fe325d98c250d6911fa50518d14175d86) | MIT |
| libacars.tar.gz | [libacars 88402846](https://github.com/szpajder/libacars/tree/88402846bd0521627503e13c7c69e513f37979a0) | MIT, ASN.1 von Lev Walkin unter BSD |

## Nachbau

Im Programmverzeichnis mit Zig 0.13.0 im Suchpfad, Python 3, Node.js und tar ausführen. Für den regulären OpenSDR-Build reicht das mitgelieferte Modul.

```sh
sh scripts/hfdl-wasm.sh
node scripts/build.mjs
node --test test/hfdl.test.js test/adsb.test.js
```

Das Skript entpackt die Archive in ein temporäres Verzeichnis. Dort erzeugt `port.py` aus `dumphfdl/src/hfdl.c` die einkanalige Empfangsstufe. `bridge.c` ersetzt Hardwarezugriff, FFT-Kanalaufteilung, Threads und Nachrichtenwarteschlangen durch einen Eingang für USB-Audio und einen synchronen Rückruf für Rahmen. Das Audiosignal wird bei 1440 Hz ins komplexe Basisband verschoben, gefiltert und auf 5400 Samples/s umgesetzt. Der Empfänger verwendet die Synchronisation, Entzerrung, PSK-Demodulation, Entschachtelung und Viterbi-Decodierung der Originalprojekte.

`compile.py` übersetzt die Quellen einschließlich libacars und libfec für wasm32-wasi. Das resultierende Modul wird als `src/hfdl/wasm.js` in den Web Worker eingebunden. Für einen Austausch von libfec können die beiden Dateien im Unterverzeichnis `dumphfdl/src/libfec` des Quellarchivs vor dem Übersetzen ersetzt werden. Die Lizenztexte sind auch in der Lizenzseite der Anwendung enthalten.

Die JavaScript-Portierung der HFDL-Protokollschichten in `src/hfdl/packet.js` prüft die Prüfsummen von SPDU, MPDU und LPDU. ACARS-Nachrichten werden mit libacars zusammengesetzt und ausgewertet. Für die Karte werden nur gemeldete Positionen aus Performance- und Frequenzberichten bzw. ADS-C-Basisberichten berücksichtigt. Die Kanäle in `src/hfdl/stations.js` stammen aus der mitgelieferten Systemtabelle 52.

## Prüfung

Die automatisierten Tests verwenden synthetische Daten, darunter ein vollständiges BPSK-Testsignal mit 600 bit/s und ein separater ACARS-Rahmen mit ADS-C-Bericht. Für den Empfangsvergleich wurden zusätzlich fünf Audiobeispiele und die 21931-kHz-Aufnahme vom 5. November 2024 aus dem [Signal Identification Wiki](https://www.sigidwiki.com/wiki/High_Frequency_Data_Link_(HFDL)) mit 12 kHz Abtastrate ausgewertet. Die Aufnahmen werden nicht verteilt.
