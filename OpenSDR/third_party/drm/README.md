# Digital Radio Mondiale im Web Worker

OpenSDR verarbeitet DRM30 mit 48.000 komplexen Samples pro Sekunde. Der Worker lädt erst bei DRM die beiden WebAssembly-Module aus `src/drm/wasm.js`. Die kompilierten Module und ihre Anbindung werden zusammen unter GPL-3.0-or-later ausgeliefert. Die Lizenz- und Urheberhinweise der Einzelteile bleiben bestehen.

## Nachbau

Im Anwendungsverzeichnis mit Python 3, einem POSIX-System und [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) ausführen.

```sh
WASI_SDK_PATH=/absoluter/pfad/zum/wasi-sdk sh scripts/drm-wasm.sh
node --test test/drm.test.js
npm run build
```

Der normale Anwendungsbuild verwendet die mitgelieferten Module. Der separate WASM-Build entpackt die folgenden Quelltexte ausschließlich in sein temporäres Verzeichnis. Alle benötigten Dateien, die Buildanweisungen und der Adapter sind unter `third_party/drm`, `scripts` und `src/drm` enthalten.

- [SDRangel 7564b65](https://github.com/f4exb/sdrangel/tree/7564b6599c079145bd858d8ed523b009b0058fee), Jon Beniston und Mitwirkende, GPL-3.0-or-later. Das Archiv enthält die Empfangsmodule modemdrm und modemdr sowie die benötigten Header. Der Build entfernt im isolierten Ein-Thread-Worker die Mutex-Sperren, ersetzt thread_local durch static und verwendet bei Ausnahmen einen WASM-Trap. Die Originaldateien im Archiv bleiben unverändert. `bridge.cpp` übergibt I/Q, Programmwahl, Messwerte, Text, Bilder und PCM zwischen C++ und JavaScript.
- [FAAD2 AAC decoder a335040](https://github.com/knik0/faad2/tree/a335040022e14ff9b6c54bbd459590d4c7edffe8), GPL-2.0-or-later. Der Build aktiviert den DRM-Transport für AAC einschließlich SBR und parametrischem Stereo.
- [libxaac 2fbadd5](https://github.com/ittiam-systems/libxaac/tree/2fbadd57bca46693b7a077bcf1513131106d960c), Apache-2.0. Der USAC-Decoder läuft in einer zweiten WASM-Instanz. `src/drm/codec.js` setzt die DRM-Konfiguration in eine MPEG-4 AudioSpecificConfig um.
- [OFFgrid-SDR 28ef5a6](https://github.com/diddy-boy/OFFgrid-SDR/tree/28ef5a6208fab6fd618c7d52f86c54fab39e80b2/licenses/Libxaac), GPL-3.0-or-later. `xaac/xaac_glue.c`, WASI-Header und Quelldateiliste für libxaac. Aus der Liste ist ein Eintrag für eine nicht vorhandene C-Datei entfernt. Bei einem Trap im Audiodecoder bleibt der Zustand des DRM-Empfängers erhalten.

## Testsignale

Beide Signale enthalten ausschließlich künstliche Vokale. `scripts/drm-signal.cpp` bildet daraus einen DRM30-Multiplex mit einem Programm, 10 kHz, Robustheitsmodus B, 16-QAM, kurzer Verschachtelung und einer Dauer von 1,2 s. Die I/Q-Daten liegen als vorzeichenbehaftete Bytepaare mit 12 kHz vor. Es handelt sich um lokale Tests, nicht um Empfangsmitschnitte.

```sh
FAAC_PATH=/absoluter/pfad/zu/faac-1.28 sh scripts/drm-test-signals.sh
```

Für das Browser-Testsignal erzeugt `scripts/drm-audio.c` Vokale und komprimiert sie mit [FAAC 1.28](https://github.com/knik0/faac/tree/065f22740d34437fa74805a32008674d0a9b64e7). Der Encoder wird nur für die optionale Neuerzeugung benötigt. Für den zweiten Test enthält `test/fixtures/drm-b-xhe.au8` mit libxaac erzeugte Mono-Zugriffseinheiten (24 kHz, 1.024 Samples, ohne Audio-Preroll-Element). Je Multiplexrahmen steht vor den Einheiten deren Anzahl und vor jeder Einheit ihre Länge in einem Byte. Der Generator ergänzt die Verzeichnisse, Prüfsummen und Fehlerkorrektur. Die Datei `drm-b-xhe.iq8` gehört nur zu den Tests.
