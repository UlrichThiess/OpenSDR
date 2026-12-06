# DAB components extracted from OFFgrid-SDR

Upstream: https://github.com/diddy-boy/OFFgrid-SDR
Pinned commit: 4df4ec704754d821454bc076d2a6a992f604c3b1 (version 3.2).
Downloaded 2026-12-05. Copyright: OFFgrid-SDR contributors (diddy-boy).
License: GPL-3.0-or-later, as explicitly granted in upstream index.html and
UPSTREAM-README.md. Full terms: LICENSE-GPL-3.0.txt in the application root.

`decoder.js` is the complete, unchanged `dablib` script from index.html, with
an attribution header added. `codecs.json` contains the exact gzip/base64
`faadwasm` and `mp2wasm` blocks. `demo.json` contains the exact `dabdemoplus`,
`dabdemomp2`, `dabdemospi` fixture blocks, including the original OFFgrid jingle.
These are local test data, not recordings of broadcast music.

OpenSDR's integration/worker adapter is in src/dab*.js (2026-12-05). It adds
worker initialization acknowledgements, generation tags, bounded queues,
resampling, program selection and an independent demo source. The upstream
DAB decoder and the embedded compiled codecs are not modified.

Upstream credits welle.io (Albrecht Lohofener and contributors, GPL-2.0-or-later)
for the ETSI EN 300 401 tables and methods. These parts are used under GPLv3.
FAAD2: M. Bakker, Nero AG, Ahead Software AG and contributors, GPL-2.0-or-later,
used under GPLv3; COPYING and the complete source archive plus applied patch
and build script are included. pl_mpeg: Dominic Szablewski (MP2 from kjmp2 by
Martin J. Fiedler), MIT notice at the top of pl_mpeg/pl_mpeg.h; source, upstream
DAB changes and GPL wrapper/build script included. The upstream folder is
misspelled pi_mpeg; only its directory name is corrected here.

## Codec rebuild

Use Ubuntu with clang-18, lld-18, wasi-libc and libclang-rt-18-dev-wasm32.
Run `sh build.sh` from FAAD2/ or pl_mpeg/. The embedded versions and their SHA-256 checksums are recorded in MANIFEST.json. The build scripts apply the FAAD2 patch;
pl_mpeg.h already contains the documented changes. Do not apply its diff twice.

The FAAD2 source archive is the upstream complete archive, not a download stub.
Source archive, raw decoder, codec and fixture checksums are in MANIFEST.json.
For modifications, edit the source, rebuild WASM, gzip/base64 it into codecs.json,
then run the OpenSDR `npm run build`. End users do not need a compiler or Node.
