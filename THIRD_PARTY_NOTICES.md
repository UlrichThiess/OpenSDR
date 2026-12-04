# Lizenzhinweise und Datenquellen

WebSDR: Copyright (c) 2026 Ulrich Thiess, MIT-Lizenz in `LICENSE`. Die MIT-Lizenz gilt für den eigenen Quellcode, nicht für die nachfolgend genannten fremden Bestandteile.

| Bestandteil | Herkunft und Version | Bedingungen |
| --- | --- | --- |
| Web RTL-SDR | Jacobo Tarrío, [`@jtarrio/webrtlsdr` 3.0.7](https://github.com/jtarrio/webrtlsdr) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. Im gebauten JavaScript-Bundle enthalten. |
| Signals | Jacobo Tarrío, [`@jtarrio/signals` 0.10.3](https://github.com/jtarrio/signals) | Apache License 2.0; vollständiger Text in `LICENSE-APACHE-2.0.txt`. Im gebauten JavaScript-Bundle enthalten. |
| UKW-Beobachtungen | [`adswill/OnAir-channels`, `fm/DE.csv`](https://github.com/adswill/OnAir-channels), im Projekt `public/fm-de.csv` | Channel-Daten unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). Keine Dateien aus `cities/` oder `countries.csv` übernommen. Nicht mit dem GPL-lizenzierten OnAir-Programm verwechseln. |
| Kurzwellen-Sendeplan | [EiBi, Eike Bierwirth](https://www.eibispace.de/), B26 (Winter 2026/27), im Projekt `public/eibi.csv` | Eigenständige Datenquelle; ihre [Nutzungsbedingungen und Kürzel](https://www.eibispace.de/dx/README.TXT) gelten zusätzlich. Übernommen aus dem [öffentlichen Spiegel von SkyWave](https://github.com/cdburgess75/SkyWave/tree/data). Nicht unter MIT oder CC0 gestellt. |

Die gebaute `ready/index.html` enthält die beiden JavaScript-Bibliotheken und beide Datenlisten. Diese Datei nur zusammen mit `LICENSE`, `LICENSE-APACHE-2.0.txt` und diesem Hinweis weitergeben. Wir haben die fremden Bibliotheken nicht verändert; die Zusammenstellung und Einbettung in eine einzelne HTML-Datei sind eigene Build-Schritte.
