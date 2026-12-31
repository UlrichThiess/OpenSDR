# DMR in OpenSDR

Der Sprachdecoder verwendet die für AMBE 3600 × 2450 benötigten Dateien aus [mbelib, Stand 9a04ed5](https://github.com/szechyjs/mbelib/tree/9a04ed5c78176a9965f3d43f7aa1b1f5330e771f). Leerzeichen am Zeilenende und leere Abschlusszeilen wurden entfernt. Es gelten die [ISC-Lizenz](COPYRIGHT) und der [Patenthinweis des Projekts](README.md). Die OpenSDR-Datei `bridge.c` ordnet die 72 Bits eines Sprachrahmens und hält die Zustände der beiden Zeitschlitze getrennt.

Die folgenden Befehle gelten im Anwendungsverzeichnis mit der Datei `package.json`. Der reguläre Build benötigt keine zusätzlichen Werkzeuge. Für einen Neubau von `src/dmr/wasm.js` werden Zig 0.13.0 und Node.js benötigt.

```sh
scripts/dmr-wasm.sh
```

Der optionale Neubau des DMR-Testsignals benötigt einen lokalen Quellbaum von [DroidStar, Stand 53aa878](https://github.com/nostar/DroidStar/tree/53aa878632b5e9329e43fab87ecee768312dcc0f), einen C++17-Compiler, Python 3 und Node.js auf einem Little-Endian-System. Das Skript erzeugt je Zeitschlitz fünf Vokale mit einem einfachen Formantmodell. Es speichert die 180 kodierten Rahmen in `src/dmr/vowels.js`. Der Encoder wird nur während dieses Schritts verwendet.

```sh
scripts/dmr-demo.sh /pfad/zu/DroidStar
node --test test/dmr.test.js
node scripts/build.mjs
```
