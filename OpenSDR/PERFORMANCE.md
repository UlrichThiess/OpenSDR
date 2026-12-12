# Leistungsmessungen zu OpenSDR 2.2.7

Die folgenden Angaben sind lokale Vergleiche einzelner Rechenwege, keine Messung der gesamten Anwendung. Hardware, Browser, Abtastrate, Filtereinstellungen und parallele Last beeinflussen die Ergebnisse. Gemessen am 12. Dezember 2026 unter macOS 26.7.3 (x64), Node.js 24.22.3.

## Audiofilter: bis zu 80 % weniger Rechenzeit

Vergleich des unveränderten Filtercodes aus Release **v2.2.6** mit **2.2.7**. 48 kHz Stereo, 512 Samples pro Block (10,667 ms Audiobudget), Tief/Hoch gleichzeitig bei 300 und 3.200 Hz, 96 dB Dämpfung und 0 dB Grundpegel. Drei Messrunden mit je einer Sekunde Audio, Aufwärmphase und wechselnder Reihenfolge. Die Änderung der Filtereinstellungen wird zusätzlich separat gemessen.

| Flanke (dB/Okt.) | Stufen alt → neu | Median alt → neu (ms) | Weniger Rechenzeit |
| --- | ---: | ---: | ---: |
| 96 | 16 → 16 | 0.122 → 0.133 | -8.9 % |
| 96,01 | 272 → 54 | 1.899 → 0.396 | 79.1 % |
| 384 | 64 → 64 | 0.433 → 0.448 | -3.5 % |
| 390 | 1040 → 500 | 7.584 → 3.963 | 47.7 % |
| 762 | 2032 → 652 | 17.647 → 5.569 | 68.4 % |
| 767,5 | 2032 → 402 | 16.690 → 3.281 | 80.3 % |
| 768 | 128 → 128 | 1.031 → 1.061 | -3.0 % |
| Senkrecht | 128 → 128 | 1.105 → 1.088 | 1.6 % |

Bei 767,5 dB/Oktave sinkt die Medianzeit um 80,3 %, bei 96,01 dB/Oktave um 79,1 %. Daher lautet die gerundete Angabe **„bis zu 80 % weniger Rechenzeit bei steilen Audiofiltern“**. Negative Werte bedeuten eine längere gemessene Laufzeit; bei unveränderter Stufenanzahl besteht keine allgemeine Beschleunigungszusage. Der Vorteil hängt stark von der Flanke ab. Prozentuale Einsparung: `100 × (1 − neu / alt)`.

## UKW-Demodulation: rund 15 % bei Mono und 13 % bei Stereo

Verglichen wird die vollständige Demodulation des bisherigen direkten Kanalfilters mit dem neuen FFT-Kanalfilter. Beide nutzen dieselben 151 Koeffizienten. 2,048 MS/s IQ, 48 kHz Audio, 50-ms-IQ-Blöcke, 50-µs-Deemphasis. Je 20 Aufwärmblöcke und 80 Messblöcke, alternierende Reihenfolge. Ohne Audioausgabe, RDS, Grafik und USB.

| Modus | Median alt → neu (ms) | P95 alt → neu (ms) | Median-Einsparung |
| --- | ---: | ---: | ---: |
| Mono | 11.744 → 9.937 | 17.051 → 18.150 | 15.4 % |
| Stereo | 17.042 → 14.846 | 25.252 → 21.574 | 12.9 % |

Die gerundeten Webseitenangaben beziehen sich auf den Median. Der Mono-P95 ist in diesem Lauf höher; nicht jede einzelne Verarbeitung wird schneller. Der FFT-Kanalfilter verursacht zusätzlich rund 1,08 ms feste Verzögerung bei 336 kHz interner Rate.

## Darstellung und Bedienung

Die konfigurierte Zeichenzielrate steigt von etwa 12 auf bis zu 30 Zeichenläufe pro Sekunde, rechnerisch **150 % mehr** (`(30 / 12 − 1) × 100`). Dies ist eine Zielrate, keine gemessene oder garantierte Bildrate. Die 3D-Historie verarbeitet bis zu 20 neue Profile/s. Tatsächlich angezeigte neue 3D-Bilder werden separat gezählt.

Analoge Demodulation, RDS und Audiofilter laufen in einem DSP-Worker, die 3D-Zeichnung mit WebGL in eigenen Grafik-Workern. Die Audioanalyse nutzt eine gemeinsame FFT für beide Stereokanäle. Nur neue 3D-Profile werden übertragen; Puffer und Raster werden wiederverwendet. Ohne WebGL erfolgt ein Canvas-Rückfall. Diese Änderungen werden nicht zu einer pauschalen CPU-Prozentzahl addiert.

## Vergleich wiederholen

Im Ordner `OpenSDR/`, mit Node.js 22 oder neuer und installierten Projektabhängigkeiten:

```sh
node scripts/benchmark-audio-filter.mjs
node scripts/benchmark-wbfm.mjs
```

Rohdaten: [Audiofilter](benchmarks/audio-filter-2.2.7.json) · [UKW](benchmarks/wbfm-2.2.7.json). Der eingefrorene Filtervergleich liegt unter `test/fixtures/audio-filter-2.2.6.js` und stammt aus dem öffentlichen Tag v2.2.6. `OpenSDRPerformance.start(10)` misst zusätzlich den tatsächlichen Betrieb im Browser; Bedienung und Grenzen stehen in der [README](README.md#performance-diagnose).
