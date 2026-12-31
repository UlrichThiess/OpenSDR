import { build } from 'vite';
import { APP_VERSION_URL } from '../src/version.js';
import { signalZip } from '../src/signal-report.js';
import { licensePage } from './license-page.mjs';
import { composeDabSource } from './dab-source.mjs';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const at = (path) => resolve(root, path);
const read = (path) => readFile(at(path), 'utf8');
const { version } = JSON.parse(await read('package.json'));
const versionUrl = APP_VERSION_URL;
await rm(at('dist'), { recursive: true, force: true });
const common = { configFile: false, root, publicDir: false, esbuild: { legalComments: 'inline' } };
await build({ ...common, build: {
    outDir: at('dist'), emptyOutDir: false,
    lib: { entry: at('src/vendor.js'), name: 'OpenSDRVendor', formats: ['iife'], fileName: () => 'vendor/runtime.js' },
    rollupOptions: { output: { banner: '/*! Web RTL-SDR 3.0.7 and Signals 0.10.3, Jacobo Tarrio and contributors. Apache-2.0. See vendor packages and LICENSE-APACHE-2.0.txt. Bundled without source modifications. */' } }
} });
// Emscripten legt die WASM-Bytes direkt im String ab. Fuer den Inline-Worker
// Base64 verwenden, damit Zeilenenden und Steuerzeichen den Code nicht aendern.
function encodeAudioWasm() {
    return {
        name: 'opensdr-audio-wasm',
        transform(code, id) {
            if (!id.endsWith('/decode-eac3/src/eac3.wasm.js')) return;
            const factory = this.parse(code).body.find(n => n.id?.name === 'createEac3');
            const loader = factory.body.body.find(n => n.id?.name === 'findWasmBinary');
            const literal = loader.body.body[0].argument.arguments[0];
            const bytes = Buffer.from(literal.value, 'latin1');
            if (!WebAssembly.validate(bytes)) throw Error('E-AC-3 WASM');
            return code.slice(0, literal.start) + 'atob("' + bytes.toString('base64') + '")' + code.slice(literal.end);
        }
    };
}
await build({ ...common, worker: { plugins: () => [encodeAudioWasm()] }, build: {
    outDir: at('dist'), emptyOutDir: false,
    lib: { entry: at('src/main.js'), name: 'OpenSDRApp', formats: ['iife'], fileName: () => 'assets/app.js' },
    rollupOptions: { external: (id) => id.startsWith('@jtarrio/'), output: { globals: () => 'OpenSDRVendor', banner: '/*! OpenSDR - Copyright (c) 2026 Ulrich Thiess - GPL-3.0-or-later; MIT portions retained. See LICENSE and THIRD_PARTY_NOTICES.md. */' } }
} });
await build({ ...common, build: {
    outDir: at('dist'), emptyOutDir: false,
    lib: { entry: at('src/rsp-worker.js'), name: 'OpenSDRRspWorker', formats: ['iife'], fileName: () => 'assets/rsp-worker.js' }
} });
await build({ ...common, build: {
    outDir: at('dist'), emptyOutDir: false,
    lib: { entry: at('src/analog-worker.js'), name: 'OpenSDRAnalogWorker', formats: ['iife'], fileName: () => 'assets/analog-worker.js' },
    rollupOptions: { output: { banner: '/*! OpenSDR analog DSP worker. GPL-3.0-or-later; Signals 0.10.3, Apache-2.0. See THIRD_PARTY_NOTICES.md. */' } }
} });
await build({ ...common, build: {
    outDir: at('dist'), emptyOutDir: false,
    lib: { entry: at('src/drm/worker.js'), name: 'OpenSDRDrmWorker', formats: ['iife'], fileName: () => 'assets/drm-worker.js' },
    rollupOptions: { output: { banner: '/*! DRM30. SDRangel, FAAD2 AAC decoder, libxaac, OFFgrid-SDR. GPL-3.0-or-later. See THIRD_PARTY_NOTICES.md. */' } }
} });
await build({ ...common, build: {
    outDir: at('dist'), emptyOutDir: false,
    lib: { entry: at('src/spectrum-3d-worker.js'), name: 'OpenSDRSpectrumWorker', formats: ['iife'], fileName: () => 'assets/spectrum-3d-worker.js' }
} });
await mkdir(at('dist/assets'), { recursive: true });
const tmc = JSON.parse(await read('public/tmc-de.json'));
const locationFiles = (await readdir(at('public'))).filter(name => /^tmc-[a-z]{2}(?:-\d+)?\.json$/.test(name) && name !== 'tmc-de.json').sort();
if (locationFiles.length) {
    const { events, supplementary, eventVersion, ...germany } = tmc;
    const tables = [germany];
    for (const file of locationFiles) {
        const table = JSON.parse(await read(`public/${file}`));
        if (!/^[A-Z]{2}$/.test(table.country) || !Number.isInteger(table.ecc) || table.ecc < 1 || table.ecc > 255
            || !Number.isInteger(table.table) || table.table < 1 || table.table > 63
            || !Array.isArray(table.countryCodes) || !table.countryCodes.length
            || table.countryCodes.some(code => !Number.isInteger(code) || code < 1 || code > 15)
            || !table.version || !table.attribution || !table.source || !table.license || !table.locations || !Object.keys(table.locations).length) {
            throw new Error(`Unvollstaendige TMC-Ortstabelle: ${file}`);
        }
        if (tables.some(other => other.ecc === table.ecc && other.table === table.table && other.countryCodes.some(code => table.countryCodes.includes(code)))) {
            throw new Error(`Mehrdeutige TMC-Ortstabelle: ${file}`);
        }
        tables.push(table);
    }
    Object.assign(tmc, { tables });
    delete tmc.locations;
}
await writeFile(at('dist/assets/tmc.js'), `/*! TMC location tables and BASt ECL 4.01. Converted for OpenSDR; sources, versions and licenses: THIRD_PARTY_NOTICES.md. */\nwindow.OpenSDRTmcData = ${JSON.stringify(tmc).replaceAll('<', '\\u003c')};\n`);
const meta = JSON.parse(await read('public/eibi-meta.json'));
const hfcc = JSON.parse(await read('public/shortwave/hfcc.json'));
if (hfcc.season !== meta.season || hfcc.eibi !== meta.updated) throw Error('HFCC-Abgleich aktualisieren: npm run update:hfcc -- /Pfad/zum/Archiv.zip');
const data = { eibi: await read('public/eibi.csv'), fm: await read('public/fm-de.csv'), season: meta.season, hfcc,
    world: JSON.parse(await read('public/world-stations.json')),
    beacons: JSON.parse(await read('public/beacons.json')),
    repeaters: JSON.parse(await read('public/repeaters.json')) };
await writeFile(at('dist/assets/stations.js'), `// OurAirports / SatNOGS (CC BY-SA 4.0) / BAKOM / NDXC / DRM / NOAA / EiBi / HFCC / OnAir-channels / HearHam / afu.tools / repeatermap.de / FM-Funknetz / HamnetDB / REF / USKA (HB9HIT) / SwissDMR / IK2ANE / Funkbaken (u.a. NCDXF, RSGB, G0LGS, IARU). Bedingungen siehe THIRD_PARTY_NOTICES.md.\nwindow.OpenSDRStations = ${JSON.stringify(data).replaceAll('<', '\\u003c')};\n`);
const europe = JSON.parse(await read('public/radio-dial-eu.json'));
const dialEU = Object.fromEntries(Object.entries(europe).map(([code, rows]) => [code, JSON.stringify(rows)]));
await writeFile(at('dist/assets/radio-dial-eu.js'), '// UKW: Wikipedia contributors, CC BY-SA 4.0. Quellen: THIRD_PARTY_NOTICES.md und BANDPLAN.md\nwindow.OpenSDRDialEU = ' + JSON.stringify(dialEU).replaceAll('<', '\\u003c') + ';\n');
const dialDE = JSON.parse(await read('public/radio-dial-de.json'));
await writeFile(at('dist/assets/radio-dial-de.js'), `// UKW: Wikipedia contributors, CC BY-SA 4.0. Quellen: THIRD_PARTY_NOTICES.md und BANDPLAN.md\nwindow.OpenSDRDialDE = ${JSON.stringify(dialDE).replaceAll('<', '\\u003c')};\n`);
const cities = await read('public/cities.json');
await writeFile(at('dist/assets/cities.js'), '// GeoNames (CC BY 4.0), Natural Earth (public domain). See THIRD_PARTY_NOTICES.md.\nwindow.OpenSDRCities = '+cities.trim()+';\n');
const regions = await read('public/regions.json');
await writeFile(at('dist/assets/regions.js'), '// Natural Earth (public domain), IGN 2026 (Licence Ouverte 2.0), © BKG (2026) dl-de/by-2-0, ©swisstopo, Statistik Austria - data.statistik.gv.at (CC BY 4.0). See THIRD_PARTY_NOTICES.md.\nwindow.OpenSDRRegions = '+regions.trim()+';\n');
const waters = await read('public/waterways.json');
await writeFile(at('dist/assets/waterways.js'), '// Natural Earth, public domain. IGN BD CARTHAGE / AERM, Licence Ouverte 2.0. See THIRD_PARTY_NOTICES.md.\nwindow.OpenSDRWaterways = '+waters.trim()+';\n');
await cp(at('src/logo.png'), at('dist/assets/logo.png'));
await cp(at('src/style.css'), at('dist/assets/style.css'));
await cp(at('desktop.html'), at('dist/desktop.html'));
await cp(at('focus.html'), at('dist/focus.html'));
// Nur die verwendeten Erweiterungsdateien einpacken. Feste Zeit fuer reproduzierbare Builds.
const extension = JSON.parse(await read('../chrome-extension/manifest.json'));
const extensionFiles = new Set(['manifest.json', ...Object.values(extension.icons), extension.background.service_worker,
    ...extension.content_scripts.flatMap(entry => entry.js)]);
const files = {};
for (const name of extensionFiles) files['OpenSDR-Fensterfokus/'+name] = await readFile(at('../chrome-extension/'+name));
const archive = signalZip(files,new Date('2026-01-01T00:00:00Z'));
await writeFile(at('dist/assets/OpenSDR-Fensterfokus.zip'),new Uint8Array(await archive.arrayBuffer()));
await writeFile(at('dist/index.html'), (await read('src/index.html')).replaceAll('__OPENSDR_VERSION__', version).replaceAll('__OPENSDR_VERSION_URL__', versionUrl));
const licenses = licensePage(await read('THIRD_PARTY_NOTICES.md'), await Promise.all([
    ['OpenSDR: Verteilung und Quellen', 'LICENSE'], ['GNU GPL Version 3', 'LICENSE-GPL-3.0.txt'],
    ['OpenSDR: MIT-Bestandteile', 'LICENSE-MIT.txt'], ['Apache License 2.0', 'LICENSE-APACHE-2.0.txt'],
    ['DRM: SDRangel, OFFgrid-SDR (GPL-3.0-or-later)', 'third_party/drm/LICENSE-SDRangel.txt'],
    ['DRM: FAAD2 AAC decoder', 'third_party/drm/COPYING-FAAD2.txt'],
    ['DRM: libxaac (Apache-2.0)', 'third_party/drm/xaac/LICENSE'],
    ['DRM: libxaac NOTICE', 'third_party/drm/xaac/NOTICE'],
    ['DMR: mbelib (ISC)', 'third_party/mbelib/COPYRIGHT'],
    ['libacars und ASN.1', 'third_party/hfdl/LICENSE-libacars.txt'],
    ['liquid-dsp (MIT)', 'third_party/hfdl/LICENSE-liquid.txt'],
    ['libfec (LGPL 2.1)', 'third_party/hfdl/LICENSE-LGPL-2.1.txt'],
    ['FT8 LDPC (ft8_lib, MIT)', 'third_party/ft8_lib/LICENSE'],
    ['audiojs decode-eac3', 'third_party/decode-eac3/LICENSE'],
    ['FFmpeg und decode-eac3 (LGPL-2.1-or-later)', 'third_party/decode-eac3/LICENSE.ffmpeg'],
    ['libmpeg2 0.5.1 (GPL-2.0-or-later)', 'third_party/libmpeg2/COPYING'],
    ['FAAD2: Copyright und GNU GPL Version 2 oder neuer', 'third_party/offgrid-dab/faad2-COPYING.txt'],
    ['redsea: MIT und ISC', 'third_party/tmc/LICENSE-redsea.txt'],
    ['OpenRSP: GNU GPL Version 3 oder neuer', 'third_party/openrsp/COPYING']
].map(async ([name, file]) => [name, await read(file)])));
await writeFile(at('dist/licenses.html'), licenses);
await writeFile(at('licenses.html'), licenses);
for (const [source, target] of [
    ['@jtarrio/webrtlsdr', 'webrtlsdr-3.0.7'], ['@jtarrio/signals', 'signals-0.10.3'], ['@types/w3c-web-usb', 'types-w3c-web-usb-1.0.14']
]) await cp(at(`node_modules/${source}`), at(`dist/vendor/${target}`), { recursive: true });
await mkdir(at('dist/vendor/dab'), { recursive: true });
const dabModules = ['dls.js', 'tpeg.js', 'dab-packets.js', 'digital-passband.js'];
const dabSource = composeDabSource(await read('third_party/offgrid-dab/decoder.js'), await Promise.all(dabModules.map(file => read(`src/${file}`))), await read('src/dab-worker.js'));
await writeFile(at('dist/vendor/dab/runtime.js'), '/*! OFFgrid-SDR DAB, FAAD2, pl_mpeg. GPL-3.0-or-later. Full source and licenses beside this file. */\nwindow.OpenSDRDab = ' + JSON.stringify({ source: dabSource, codecs: JSON.parse(await read('third_party/offgrid-dab/codecs.json')), demo: JSON.parse(await read('third_party/offgrid-dab/demo.json')) }) + ';\n');
await cp(at('third_party/offgrid-dab'), at('dist/vendor/dab/source'), { recursive: true });
await cp(at('src/dab-worker.js'), at('dist/vendor/dab/worker-adapter.js'));
for (const file of dabModules) await cp(at(`src/${file}`), at(`dist/vendor/dab/${file}`));
for (const file of ['COPYRIGHT', 'README.md', 'OPENSDR.md']) {
    await cp(at(`third_party/mbelib/${file}`), at(`dist/third_party/mbelib/${file}`));
}
await cp(at('third_party/hfdl/README.md'), at('dist/third_party/hfdl/README.md'));
await cp(at('third_party/tmc'), at('dist/third_party/tmc'), { recursive: true });
await cp(at('third_party/openrsp'), at('dist/vendor/openrsp'), { recursive: true });
// Corresponding Source auch im weitergebbaren dist-Paket beilegen.
for (const dir of ['src', 'scripts', 'test', 'third_party', 'public', 'benchmarks']) await cp(at(dir), at(`dist/source/${dir}`), { recursive: true });
await cp(at('public/shortwave'), at('dist/public/shortwave'), { recursive: true });
await cp(at('benchmarks'), at('dist/benchmarks'), { recursive: true });
for (const file of ['package.json', 'package-lock.json', 'LICENSE-MIT.txt', 'LICENSE-GPL-3.0.txt']) await cp(at(file), at(`dist/source/${file}`));
for (const file of ['README.md', 'CHANGELOG.md', 'RELEASING.md', 'LICENSE', 'LICENSE-MIT.txt', 'LICENSE-GPL-3.0.txt', 'DAB.md', 'RSP.md', 'TMC.md', 'TPEG.md', 'LICENSE-APACHE-2.0.txt', 'THIRD_PARTY_NOTICES.md', 'INSTALLATION.md', 'BANDPLAN.md', 'PERFORMANCE.md']) { await cp(at(file), at(`dist/${file}`)); await cp(at(file), at(`dist/source/${file}`)); }
// Nur den Programmordner aktualisieren; ../index.html ist die Projektwebseite.
for (const dir of ['assets', 'vendor']) { await rm(at(dir), { recursive: true, force: true }); await cp(at(`dist/${dir}`), at(dir), { recursive: true }); }
await cp(at('dist/index.html'), at('index.html'));
console.log('Startfertig: OpenSDR/index.html + assets/ + vendor/. Die Projektwebseite im Hauptverzeichnis bleibt erhalten.');
