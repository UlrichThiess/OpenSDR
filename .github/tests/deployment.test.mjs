import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import { mufBandState } from '../../OpenSDR/src/muf.js';
import { translate } from '../../OpenSDR/src/i18n.js';
import { tpegFibs, fecBlock, packets, tecTransport } from '../../OpenSDR/test/helpers/tpeg-fixtures.js';

const root = new URL('../../', import.meta.url);
const website = readFileSync(new URL('index.html', root), 'utf8');
const app = readFileSync(new URL('OpenSDR/index.html', root), 'utf8');
const scripts = [...website.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(match => match[1]);

function browserRuntime() {
    const context = vm.createContext({ atob, Event, EventTarget, CustomEvent });
    vm.runInContext(readFileSync(new URL('OpenSDR/vendor/runtime.js', root), 'utf8'), context);
    return context.OpenSDRVendor;
}

test('Ausgelieferter Analog-Worker demoduliert ohne DOM und transferiert beide Audiokanaele', () => {
    const messages = [], transfers = [];
    const self = { postMessage: (message, buffers) => { messages.push(message); transfers.push(buffers); } };
    const context = vm.createContext({ self, atob, Event, EventTarget, CustomEvent, performance, structuredClone });
    vm.runInContext(readFileSync(new URL('OpenSDR/assets/analog-worker.js', root), 'utf8'), context);
    const config = { rate: 2048000, outputRate: 48000, mode: { scheme: 'WBFM', stereo: false },
        controls: { deemphasis: '50', 'cw-tone': 600 }, rdsEnabled: true, reset: 0, audioGeneration: 0, filter: { bypass: true } };
    for (let id = 1; id <= 3; id++) {
        self.onmessage({ data: { id, config, measure: true, block: { I: new Float32Array(102400).fill(.5), Q: new Float32Array(102400), frequency: 99500000 } } });
        const data = messages.at(-1);
        assert.equal(data.error, undefined); assert.equal(data.id, id);
        assert.equal(data.result.left.length, 2400); assert.equal(data.result.right.length, 2400);
        assert.ok(data.result.left.every(Number.isFinite));
        assert.equal(transfers.at(-1).length, 2);
        assert.strictEqual(transfers.at(-1)[0], data.result.left.buffer); assert.strictEqual(transfers.at(-1)[1], data.result.right.buffer);
    }
});

test('Ausgelieferter DAB-Worker erkennt TPEG und dekodiert geschuetzte TEC-Pakete', () => {
    const context = { window: {} }, messages = [];
    vm.runInNewContext(readFileSync(new URL('OpenSDR/vendor/dab/runtime.js', root), 'utf8'), context);
    const self = { postMessage: message => messages.push(message) };
    const receiver = new Function('self', context.window.OpenSDRDab.source + '\nreturn dabRx;')(self);
    for (const data of tpegFibs) receiver.figs(data);
    receiver.subch.set(3, { start: 71, size: 12, eep: { opt: 0, lev: 2 } });
    receiver.tpegPrepare();
    const block = fecBlock(packets(tecTransport()));
    for (let i = 0; i < 36; i++) block[i] ^= 0x37;
    receiver.tpegStates.get(3).packet.receive(block);
    self.postMessage({ quality: {} });
    const result = messages.at(-1).tpeg;
    assert.equal(result.supported, true);
    assert.equal(result.messages.length, 1);
    assert.equal(result.messages[0].id, 42);
    assert.equal(result.messages[0].event.effect, 6);
    assert.equal(result.messages[0].location.code, 100);
});

test('Ausgelieferter DAB-Worker leitet DLS und DL+-Tags aus PAD an die gemeinsame Anzeige weiter', () => {
    const context = { window: {} }, messages = [];
    vm.runInNewContext(readFileSync(new URL('OpenSDR/vendor/dab/runtime.js', root), 'utf8'), context);
    const self = { postMessage: message => messages.push(message) };
    const pad = new Function('self', context.window.OpenSDRDab.source + '\nconst pad = new DabPad(); dabRx.sel = { sid: 7, pad }; return pad;')(self);
    const send = (ci, length, group) => {
        const xpad = Uint8Array.from([ci, 0, ...group, ...Array(length - group.length).fill(0)]).reverse();
        pad.process(xpad, xpad.length, true, 0x20, 2);
        self.postMessage({ sel: { sid: 7 } });
    };
    // CRC-gepruefte DL-Segment- und DL+-Kommando-Testvektoren.
    send(0xa2, 24, [109, 0, 84, 105, 116, 108, 101, 32, 47, 32, 65, 114, 116, 105, 115, 116, 161, 193]);
    assert.equal(messages.at(-1).dls.text, 'Title / Artist');
    send(0x62, 12, [114, 6, 5, 1, 0, 4, 4, 8, 5, 249, 192]);
    const data = messages.at(-1).dls;
    assert.equal(data.sid, 7); assert.equal(data.rtPlus.title, 'Title'); assert.equal(data.rtPlus.artist, 'Artist');
    assert.deepEqual(data.rtPlus.musicTexts, ['Title / Artist']);
});

test('Ausgelieferte Runtime stellt alle Bibliotheksimporte der Anwendung bereit', () => {
    const runtime = browserRuntime();
    const source = new URL('OpenSDR/src/', root);
    let imports = 0;
    for (const file of readdirSync(source).filter(name => name.endsWith('.js'))) {
        const code = readFileSync(new URL(file, source), 'utf8');
        for (const [, bindings] of code.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]@jtarrio\/[^'"]+['"]/gm)) {
            for (const binding of bindings.split(',')) {
                const name = binding.trim().split(/\s+as\s+/)[0];
                if (!name) continue;
                assert.notEqual(runtime[name], undefined, `${file}: ${name} fehlt in vendor/runtime.js`);
                imports++;
            }
        }
    }
    assert.ok(imports > 0);
});

test('Ausgelieferter Frequenzverschieber startet und verarbeitet aufeinanderfolgende IQ-Bloecke', () => {
    const { FrequencyShifter } = browserRuntime();
    const shifter = new FrequencyShifter(1024000);
    let sample = 0;
    for (const length of [13, 51, 101]) {
        const I = new Float32Array(length).fill(1), Q = new Float32Array(length);
        shifter.inPlace(I, Q, 32000);
        for (let n = 0; n < length; n++, sample++) {
            const phase = 2 * Math.PI * sample / 32;
            assert.ok(Math.abs(I[n] - Math.cos(phase)) < 1e-6);
            assert.ok(Math.abs(Q[n] - Math.sin(phase)) < 1e-6);
        }
    }
});

test('Alle Startbuttons oeffnen das Programm relativ zur Webseite', () => {
    const buttons = [...website.matchAll(/<a\b[^>]*\bdata-app-launch\b[^>]*>/g)];
    assert.equal(buttons.length, 3);
    for (const [tag] of buttons) {
        const href = tag.match(/\bhref="([^"]+)"/)[1];
        assert.equal(href, './OpenSDR/index.html');
        for (const base of ['https://opensdr.io/index.html', 'https://example.org/radio/index.html', 'file:///Users/example/OpenSDR/index.html']) {
            assert.equal(new URL(href, base).href, base.replace(/index\.html$/, 'OpenSDR/index.html'));
        }
    }
});

test('Webseite, Programm und Lizenzseite finden ihre lokalen Dateien', () => {
    for (const [path, html] of [['index.html', website], ['OpenSDR/index.html', app], ['OpenSDR/licenses.html', readFileSync(new URL('OpenSDR/licenses.html', root), 'utf8')]]) {
        const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, tag => tag.slice(0, tag.indexOf('>') + 1));
        for (const [, href] of markup.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
            if (/^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(href)) continue;
            if (path === 'OpenSDR/index.html' && href === '/') {
                assert.match(markup, /<a id="brand-home" href="\/"/);
                assert.equal(markup.match(/(?:src|href)="\/"/g).length, 1);
                continue;
            }
            assert.ok(!href.startsWith('/'), `${path}: ${href} muss relativ bleiben`);
            const target = new URL(href, new URL(path, root));
            assert.ok(statSync(fileURLToPath(target)).isFile(), `${path}: ${href}`);
        }
    }
    const { version } = JSON.parse(readFileSync(new URL('OpenSDR/package.json', root), 'utf8'));
    assert.ok(app.includes(`src="./assets/app.js?v=${version}"`));
    assert.ok(app.includes(`href="./assets/style.css?v=${version}"`));
    assert.ok(!website.includes('src="./assets/app.js"'));
});

test('Die eingebetteten Website-Skripte sind gueltiges JavaScript', () => {
    assert.equal(scripts.length, 4);
    scripts.forEach(script => new vm.Script(script));
});

test('Browsersprache und Texte sind in acht Sprachen vorhanden', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    const { OpenSDRCopy: copy, OpenSDRLanguage: language } = context.window;
    const keys = [...website.matchAll(/data-i18n(?:-aria|-alt)?="([^"]+)"/g)].map(match => match[1]);
    for (const code of ['de', 'en', 'fr', 'it', 'es', 'nl', 'pl', 'pt']) {
        assert.equal(language([`${code}-CH`]), code);
        for (const key of keys) assert.equal(typeof copy[code][key], 'string', `${code}: ${key}`);
    }
    assert.equal(language(['es', 'fr-CH', 'de']), 'es');
    assert.equal(language(['ja']), 'en');
});

test('Alle Sprachen und Versionslinks verweisen auf das aktuelle dreistellige Release', () => {
    const { version } = JSON.parse(readFileSync(new URL('OpenSDR/package.json', root), 'utf8'));
    const release = version.split('.').slice(0, 3).join('.');
    if (process.env.GITHUB_REF === 'refs/heads/main' || process.env.GITHUB_BASE_REF === 'main') {
        assert.equal(version, release, 'Auf main sind nur dreistellige Releases vorgesehen');
    }
    const target = version === release ? 'releases/tag/v' + release : 'tree/develop';
    assert.ok(app.includes('href="https://github.com/UlrichThiess/OpenSDR/' + target + '"'));
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    for (const [language, copy] of Object.entries(context.window.OpenSDRCopy)) {
        for (const key of ['description', 'download', 'releaseNotes', 'releaseEyebrow']) {
            assert.ok(copy[key].includes(release), language + ' ' + key);
        }
    }
    const links = [...website.matchAll(/href="https:\/\/github\.com\/UlrichThiess\/OpenSDR\/(releases\/tag|blob)\/v([\d.]+)/g)];
    assert.ok(links.some(link => link[1] === 'releases/tag'));
    for (const link of links) assert.equal(link[2], release);
    for (const path of ['README.md','OpenSDR/README.md','OpenSDR/INSTALLATION.md','docs/kiwisdr.md']) {
        const doc = readFileSync(new URL(path, root), 'utf8');
        assert.ok(doc.includes('releases/tag/v' + release),path);
    }
});

test('KiwiSDR und SSB Weit sind auf der Projektseite in allen acht Sprachen verfuegbar', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    const card = website.split('<article ').find(part => part.split('</article>')[0].includes('data-i18n="remoteTitle"'));
    assert.match(card, /^class="source-card current"><span class="status-pill" data-i18n="available"/);
    assert.match(website, /src="\.\/screenshots\/kiwisdr\.jpg"[^>]*data-i18n-alt="kiwiAlt"/);
    for (const [language, text] of Object.entries(context.window.OpenSDRCopy)) {
        for (const key of ['heroDescription', 'kiwiAlt', 'kiwiPath', 'remoteText', 'faq5A']) {
            assert.match(text[key], /KiwiSDR/, `${language}: ${key}`);
        }
        assert.match(text.filterFavoritesText, /200–3000 Hz/);
    }
});

test('Browserpruefung erkennt WebUSB und sperrt keine Geraete auf', () => {
    const source = scripts.find(script => script.includes('function detectBrowser'));
    const detector = source.slice(source.indexOf('function detectBrowser'), source.indexOf('    function renderBrowserStatus'));
    const detect = vm.runInNewContext(`(${detector})`);
    const env = {
        AudioContext() {}, Worker() {}, WebAssembly: { compile() {} }, isSecureContext: true,
        navigator: { usb: { requestDevice() { assert.fail('Keine USB-Freigabe auf der Webseite'); } } },
    };
    assert.equal(detect(env), 'ready');
    assert.equal(detect({ ...env, navigator: {} }), 'noUsb');
    assert.equal(detect({ ...env, isSecureContext: false }), 'insecure');
    assert.equal(detect({ ...env, AudioContext: undefined }), 'unsupported');
    assert.equal(detect({ ...env, document: { permissionsPolicy: { allowsFeature: () => false } } }), 'blocked');
});

test('Gebauter Grafik-Worker startet ohne DOM und meldet fehlendes WebGL fuer den Canvas-Rueckfall', () => {
    for (const [OffscreenCanvas, status] of [[undefined, 'failed'], [class { addEventListener() {} getContext() { return null; } }, 'unavailable']]) {
        const messages = [], context = vm.createContext({ OffscreenCanvas, self: { postMessage: value => messages.push(value) } });
        vm.runInContext(readFileSync(new URL('OpenSDR/assets/spectrum-3d-worker.js', root), 'utf8'), context);
        context.self.onmessage({ data: { id: 1, options: { width: 100, height: 50, profileData: { ids: [], updates: [] }, planes: [], bounds: { min: -100, max: 0 }, palette: 'classic' } } });
        assert.equal(messages.length, 1); assert.equal(messages[0].id, 1); assert.equal(messages[0].unavailable, true);
        assert.equal(messages[0].capability.status, status);
    }
});

test('Die lokale KiwiSDR-Datei enthaelt die ausgelieferten Skripte und Worker bytegenau', async () => {
    const { portableKiwiPage } = await import('../../OpenSDR/src/kiwi-download.js');
    const read = path => readFileSync(new URL('OpenSDR/' + path, root));
    const page = await portableKiwiPage(read);
    assert.ok(page.includes('data-kiwi-local'));
    assert.ok(page.includes('id="brand-home" href="https://www.opensdr.io/"'));
    assert.ok(page.includes('href="https://www.opensdr.io/OpenSDR/licenses.html"'));
    assert.ok(!page.includes('/api/kiwi/'));
    assert.ok(!page.includes('src="./'));
    assert.ok(!page.includes('href="./'));
    const matches = [...page.matchAll(/<script defer src="data:text\/javascript;charset=utf-8;base64,([^"]+)"><\/script>/g)];
    const original = [...app.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)];
    assert.equal(matches.length, 5);
    assert.equal(matches.length, original.length);
    for (const [i, match] of matches.entries()) {
        const bytes = Buffer.from(match[1], 'base64');
        assert.ok(bytes.equals(read(original[i][1].split('?')[0])));
        new vm.Script(bytes.toString('utf8'));
    }
    const embedded = [...page.matchAll(/<script type="application\/octet-stream" id="([^"]+)">([^<]+)<\/script>/g)];
    assert.deepEqual(embedded.map(([, name]) => name), ['radio-dial-de.js', 'radio-dial-eu.js', 'analog-worker.js', 'drm-worker.js', 'spectrum-3d-worker.js']);
    for (const [, name, data] of embedded) assert.ok(Buffer.from(data, 'base64').equals(read('assets/' + name)));
    assert.ok(website.includes('href="./OpenSDR/index.html#kiwisdr"'));
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    for (const copy of Object.values(context.window.OpenSDRCopy)) {
        assert.match(copy.kiwiDirect, /OpenSDR-Kiwi\.html/);
        assert.doesNotMatch(copy.privacyText, /Vermittlungsdienst|relay|relais/i);
    }
});

test('Die DVB-Anleitung nennt Empfaenger, Suchlauf, Testkanal und Videocodec in jeder Sprache', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    assert.ok(website.includes('href="#dvb"'));
    const section = website.split('id="dvb">')[1].split('</section>')[0];
    for (const key of ['dvbEyebrow', 'dvbIntro', 'dvbSteps', 'dvbTest', 'dvbCodec']) {
        assert.ok(section.includes('data-i18n="' + key + '"'));
    }
    for (const copy of Object.values(context.window.OpenSDRCopy)) {
        assert.match(copy.dvbIntro, /RSPduo/);
        assert.match(copy.dvbIntro, /DVB-T2/);
        assert.match(copy.dvbSteps, /21.*48/);
        assert.match(copy.dvbTest, /474 MHz/);
        assert.match(copy.dvbCodec, /HEVC/);
    }
});

test('Die Radioskala ist in allen Sprachen Teil des Releases und im UKW-Beispiel bedienbar', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    assert.ok(website.includes('href="#radioskala"'));
    const dial = website.split('id="radioskala">')[1].split('</section>')[0];
    assert.ok(dial.includes('data-i18n="dialEyebrow"'));
    assert.equal((dial.match(/aria-pressed="true"/g) || []).length, 1);
    for (const copy of Object.values(context.window.OpenSDRCopy)) {
        assert.match(copy.dialRegion, /Maidenhead/);
        assert.match(copy.dialReception, /RDS.*DAB/);
        assert.match(copy.dialBands, /CW.*SSB.*FT8/);
    }
    const dialButtons = [...dial.matchAll(/data-mhz="([\d.]+)" data-site="([^"]+)"[^>]*><span>([^<]+)/g)]
        .map(([, mhz, site, textContent]) => ({
            dataset: { mhz, site }, textContent, setAttribute(key, value) { this[key] = value; },
        }));
    const outputs = { 'dial-frequency': {}, 'dial-site': {} };
    const source = scripts.find(script => script.includes('function selectStation'));
    const selectStation = vm.runInNewContext('(' + source.slice(source.indexOf('function selectStation'), source.indexOf('    for (const button of dialButtons) button.addEventListener')) + ')', {
        dialButtons, language: 'de', document: { getElementById: id => outputs[id] },
    });
    assert.equal(dialButtons.length, 3);
    selectStation(dialButtons[0]);
    selectStation(dialButtons[1]);
    assert.deepEqual(dialButtons.map(button => button['aria-pressed']), ['false', 'true', 'false']);
    assert.equal(outputs['dial-frequency'].textContent, '97,500 MHz · WFM');
    assert.equal(outputs['dial-site'].textContent, 'Radio Regenbogen · Freiburg-Littenweiler');
});

test('DX-Cluster und Baken in acht Sprachen, Anbieter in den Quellenangaben', () => {
    const context = vm.createContext({ window:{} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')),context);
    const section = website.split('id="senderliste">')[1].split('</section>')[0];
    const [reports,credits] = section.split('id="datenquellen">');
    assert.doesNotMatch(reports, /SpottedHam|NCDXF/);
    assert.doesNotMatch(app.match(/<div class="station-summary">.*?<\/div>/)[0],/SpottedHam|dx-credit/);
    const notices = readFileSync(new URL('OpenSDR/licenses.html',root),'utf8');
    for (const link of ['https://prop.kc2g.com/about/', 'https://www.spottedham.com/', 'https://www.ncdxf.org/beacon/beaconschedule.html']) {
        for (const page of [credits,notices]) assert.ok(page.includes('href="' + link + '"'),link);
    }
    assert.ok(credits.includes('href="./OpenSDR/licenses.html"'));
    for (const key of ['dxTitle','dxReports','dxTune','beaconTitle','beaconList','beaconTime']) {
        assert.ok(reports.includes('data-i18n="' + key + '"'));
    }
    for (const [language,copy] of Object.entries(context.window.OpenSDRCopy)) {
        assert.match(copy.mufSource,/MUF.*KC2G.*GIRO.*INGV/);
        assert.equal(copy.dxTitle,translate('DX-Cluster',[],language));
        assert.equal(copy.beaconTitle,translate('Amateurfunk-Baken',[],language));
        assert.match(copy.dxReports,/15.*UTC.*30/);
        assert.match(copy.beaconTime,/14[.,]100 MHz.*18.*IBP/);
    }
});

test('RTTY und WSPR mit aktuellen Bildschirmfotos und Texten in allen acht Sprachen', () => {
    const context = vm.createContext({ window:{} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')),context);
    const copy = context.window.OpenSDRCopy;
    assert.equal(Object.keys(copy).length,8);
    for (const [language,text] of Object.entries(copy)) {
        assert.match(text.rttyDwd,/DDH47.*147[.,]3 kHz.*50.*85 Hz/,language);
        assert.match(text.rttyHam,/45[.,]45.*170 Hz/,language);
        assert.match(text.rttyCaption,/OPENSDR TEST 12345.*Mark.*Space/,language);
        assert.doesNotMatch(text.decoderText,/RTTY/,language);
        assert.match(text.wsprHelp,/WSPR.*120.*15/,language);
        assert.match(text.wsprCaption,/ZL4QDY.*VK3QN.*14[.,]097126.*13 dB/,language);
        for (const key of ['rttyTitle','rttyIntro','rttyTest','rttyAlt','wsprTitle','wsprDetails','wsprAlt']) {
            assert.ok(text[key] && website.includes('="'+key+'"'),language+' '+key);
        }
    }
    for (const name of ['rtty','wspr','audio-filter-rtty']) {
        assert.ok(website.includes('src="./screenshots/'+name+'.jpg"'));
        const bytes = readFileSync(new URL('screenshots/'+name+'.jpg',root));
        assert.equal(bytes.readUInt16BE(0),0xffd8);
        assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9);
    }
    assert.ok(website.includes('href="https://wspr.live/"'));
    assert.match(website,/aria-controls="map-wspr" aria-pressed="true"/);
    assert.match(website,/id="map-dx" class="filter-shot" hidden/);
});

test('Weltkarte unter Umkreis und interaktives Bandbeispiel in allen acht Sprachen', () => {
    assert.match(app, /id="band-radius"[^>]+><\/label>\s*<button id="settings-muf"[^>]*aria-controls="muf-dialog">Weltkarte…<\/button>/);
    assert.ok(website.includes('href="#muf-weltkarte"'));
    const section = website.split('id="muf-weltkarte">')[1].split('</section>')[0];
    assert.match(section,/src="\.\/screenshots\/weltkarte\.jpg"[^>]+data-i18n-alt="worldAlt"/);
    assert.doesNotMatch(section,/KC2G|GIRO|INGV|SpottedHam/);
    const image = readFileSync(new URL('screenshots/weltkarte.jpg',root));
    assert.equal(image.readUInt16BE(0),0xffd8);
    assert.equal(image.readUInt16BE(image.length-2),0xffd9);
    for (const key of ['releaseEyebrow', 'mufTitle', 'mufIntro', 'mufModes', 'mufBearing', 'mufExample', 'mufCaption', 'mufLayers', 'worldCaption']) {
        assert.ok(section.includes('data-i18n="' + key + '"'));
    }
    const rows = [...section.matchAll(/<li data-low="([\d.]+)" data-high="([\d.]+)"/g)].map(([,low,high]) => ({
        dataset:{low,high}, small:{}, span:{}, querySelector(name) { return this[name]; }
    }));
    assert.equal(rows.length,4);
    const slider = { addEventListener(name,fn) { this[name]=fn; }, setAttribute(key,v) { this[key]=v; } };
    const output = {};
    const context = vm.createContext({ window:{}, document:{
        getElementById: () => slider, querySelectorAll: () => rows, querySelector: () => output
    } });
    vm.runInContext(scripts.find(script=>script.includes('window.OpenSDRCopy =')),context);
    const code = scripts.find(script=>script.includes('const mufExample ='));
    vm.runInContext(code.slice(code.indexOf('const mufExample ='),code.indexOf('const stationButtons =')),context);
    for (const [language,copy] of Object.entries(context.window.OpenSDRCopy)) {
        assert.ok(copy.mufIntro.includes(translate('Weltkarte…', [], language)));
        assert.match(copy.mufModes,/MUF\(3000\).*foF2/);
        assert.match(copy.worldCaption,/SP.*LP/);
        assert.match(copy.mufLayers,/DX/);
        context.language = language;
        context.tr = key => copy[key];
        for (const value of [5,7,7.2,14.2,14.35,21,28.5,29.7,32]) {
            slider.valueAsNumber = value;
            slider.input();
            assert.equal(output.textContent, new Intl.NumberFormat(language).format(value)+' MHz');
            assert.equal(slider['aria-valuetext'],output.textContent);
            for (const {dataset,span} of rows) {
                const state = mufBandState({low:dataset.low*1e6,high:dataset.high*1e6},{low:value,high:value});
                assert.equal(dataset.state,state);
                assert.ok(span.textContent);
                assert.equal(span.textContent,copy[{below:'mufBelow',partial:'mufPartial',above:'mufAbove'}[state]]);
            }
        }
    }
});

test('Die Senderliste zeigt beide Kurzwellenbeispiele und alle Sendezeiten in acht Sprachen', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    assert.ok(website.includes('href="#senderliste"'));
    const section = website.split('id="senderliste">')[1].split('</section>')[0];
    for (const key of ['stationLabel', 'stationIntro', 'stationHelp', 'stationInfo', 'stationGeo', 'stationTimes', 'stationActions']) {
        assert.ok(section.includes('data-i18n="' + key + '"'));
    }
    for (const copy of Object.values(context.window.OpenSDRCopy)) {
        assert.match(copy.stationIntro, /BBC English/);
        assert.match(copy.stationGeo, /Google Maps|Mapach Google/);
        assert.match(copy.stationTimes, /UTC/);
        assert.ok(copy.stationActions.includes('…'));
        assert.match(copy.stationExamples, /JO62QM/);
    }

    const panels = new Map([...section.matchAll(/class="station-data" id="([^"]+)"( hidden)?>/g)]
        .map(([, id, hidden]) => [id, { hidden: Boolean(hidden) }]));
    const buttons = [...section.matchAll(/aria-controls="([^"]+)" aria-pressed="(true|false)"/g)]
        .map(([, id, pressed]) => ({
            'aria-controls': id, 'aria-pressed': pressed,
            getAttribute(key) { return this[key]; },
            setAttribute(key, value) { this[key] = value; },
            addEventListener(name, fn) { this[name] = fn; },
        }));
    const source = scripts.find(script => script.includes('const stationButtons ='));
    vm.runInNewContext(source.slice(source.indexOf('const stationButtons ='), source.indexOf('const dialButtons =')), {
        document: { querySelectorAll: () => buttons, getElementById: id => panels.get(id) },
    });
    assert.equal(buttons.length, 2);
    assert.equal((section.match(/ UTC<\/span>/g) || []).length, 4);
    for (const active of [0, 1, 0]) {
        buttons[active].click();
        buttons.forEach((button, i) => {
            assert.equal(button['aria-pressed'], String(active === i));
            assert.equal(panels.get(button['aria-controls']).hidden, active !== i);
        });
    }
});

test('Die Fensteruebersicht zeigt neun vergroesserbare Aufnahmen mit lokalisierten Kurztexten', () => {
    const gallery = website.split('id="fenster">')[1].split('</section>')[0];
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    const panels = ['dab', 'dvb', 'rds', 'tmc', 'stations', 'audio', 'spectrum', 'rtty', 'ft8'];
    const figures = [...gallery.matchAll(/<figure>([\s\S]*?)<\/figure>/g)].map(entry => entry[1]);
    assert.equal(figures.length, panels.length);
    assert.ok(website.includes('href="#fenster"'));
    for (const panel of panels) {
        const path = './screenshots/panel-' + panel + '.jpg';
        const figure = figures.find(html => html.includes('src="' + path + '"'));
        assert.ok(figure?.includes('href="' + path + '"'), path);
        assert.equal(readFileSync(new URL(path, root)).readUInt16BE(0), 0xffd8);
        const key = 'panel' + panel[0].toUpperCase() + panel.slice(1);
        assert.ok(figure.includes('data-i18n="' + key + 'Text"'));
        assert.ok(figure.includes('data-i18n-alt="' + key + 'Alt"'));
        for (const [language, text] of Object.entries(context.window.OpenSDRCopy)) {
            assert.ok(text[key + 'Text'] && text[key + 'Alt'], language + ' ' + panel);
        }
    }
    for (const text of Object.values(context.window.OpenSDRCopy)) {
        assert.doesNotMatch(text.decoderText, /FT4|FT8/);
    }
});

test('FT4 und FT8 mit Testsignal, Rufzeichensuche und zwei umschaltbaren Kartenbeispielen', () => {
    const context = vm.createContext({window:{}});
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')),context);
    assert.ok(website.includes('href="#ft4-ft8"'));
    assert.ok(website.includes('href="#ft-kontakte"'));
    assert.ok(website.includes('href="#rtty"'));
    assert.ok(website.includes("bindExamples(document.querySelectorAll('#ft-kontakte .station-choices button'))"));
    assert.doesNotMatch(website,/In der Entwicklungsversion laufen beide Decoder/);
    const section = website.split('id="ft4-ft8">')[1].split('</section>')[0];
    const map = website.split('id="ft-kontakte">')[1].split('id="wspr">')[0];
    assert.match(section,/src="\.\/screenshots\/panel-ft8\.jpg"/);
    assert.match(map,/aria-controls="path-ft8" aria-pressed="true"/);
    assert.match(map,/aria-controls="path-ft4" aria-pressed="false"/);
    assert.match(map,/id="path-ft4" class="filter-shot" hidden/);
    for (const [language, text] of Object.entries(context.window.OpenSDRCopy)) {
        for (const key of ['description','heroDescription','remoteDetail','ftTitle','faq7A']) {
            assert.match(text[key], /FT4.*FT8/, language + ' ' + key);
        }
        assert.match(text.ftTest,/5[.,]357 MHz.*FT4 \/ FT8/,language);
        assert.match(text.ftIntro,/7[.,]0475 MHz.*7[.,]074 MHz/,language);
        assert.match(text.ftCaption,/750 Hz.*1[., ]?800 Hz/,language);
        assert.match(text.ftSearch,/FT8 CQ/,language);
        assert.match(text.ftMapLink,/^[^<>]{1,90}↓$/,language);
        assert.match(text.ftMapText,/FT4.*FT8.*JN38/,language);
        assert.match(text.ft8Example,/DL1ABC/,language);
        assert.match(text.ft4Example,/F1ABC/,language);
    }
    for (const mode of ['ft4','ft8']) {
        const path = './screenshots/map-' + mode + '.jpg';
        assert.ok(map.includes('src="' + path + '"'));
        const image = readFileSync(new URL(path, root));
        assert.equal(image.readUInt16BE(0),0xffd8);
        assert.equal(image.readUInt16BE(image.length-2),0xffd9);
    }
});

test('SSTV, CW, NDB, DCF77 und DGNSS haben vergroesserbare Bilder und Erklaerungen in allen Sprachen', () => {
    const section = website.split('id="decoder">')[1].split('</section>')[0];
    assert.ok(website.includes('href="#decoder"'));
    const context = vm.createContext({window:{}});
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    const figures = [...section.matchAll(/<figure>([\s\S]*?)<\/figure>/g)].map(entry => entry[1]);
    const modes = ['sstv','cw','ndb','dcf77','dgnss'];
    assert.equal(figures.length, modes.length);
    for (const mode of modes) {
        const path = './screenshots/panel-' + mode + '.jpg';
        const figure = figures.find(item => item.includes('src="' + path + '"'));
        const key = 'panel' + mode[0].toUpperCase() + mode.slice(1);
        assert.ok(figure?.includes('href="' + path + '" aria-haspopup="dialog"'), mode);
        assert.ok(figure.includes('data-i18n="' + key + 'Text"'));
        assert.ok(figure.includes('data-i18n-alt="' + key + 'Alt"'));
        const image = readFileSync(new URL(path, root));
        assert.equal(image.readUInt16BE(0), 0xffd8);
        assert.equal(image.readUInt16BE(image.length - 2), 0xffd9);
        assert.ok(image.length > 10000, mode);
    }
    for (const [language, copy] of Object.entries(context.window.OpenSDRCopy)) {
        assert.match(copy.panelSstvText, /14.*PNG/, language);
        assert.match(copy.panelNdbText, /LHR.*337 kHz.*Lahr/, language);
        assert.match(copy.panelDcf77Text, /77[.,]5 kHz.*UTC/, language);
        assert.match(copy.panelDgnssText, /100.*200 bit\/s.*RTCM/, language);
        assert.match(copy.demo260, /14[.,]230 MHz.*77[.,]5 kHz.*293[.,]5.*284 kHz/, language);
        assert.match(copy.band260, /1 kHz.*2 GHz/, language);
        assert.match(copy.filter260, /1 Hz/, language);
        assert.match(copy.map260, /1[., ]?000.*(Esc|Échap)/, language);
        assert.doesNotMatch(copy.decoderText, /CW|SSTV|DCF77|DGNSS/, language);
    }
});

test('Desktopfenster, Fokus-Download und Zoom auf der Projektseite stimmen mit der Anwendung ueberein', () => {
    const section = website.split('id="desktop">')[1].split('</section>')[0];
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')),context);
    const extension = JSON.parse(readFileSync(new URL('chrome-extension/manifest.json',root),'utf8'));
    const archive = 'OpenSDR/assets/OpenSDR-Fensterfokus.zip';
    assert.ok(website.includes('href="#desktop"'));
    assert.ok(section.includes('href="./'+archive+'"'));
    const { version } = JSON.parse(readFileSync(new URL('OpenSDR/package.json',root),'utf8'));
    if (version.split('.').length === 3) assert.ok(section.includes('OpenSDR Fensterfokus '+extension.version));
    assert.ok(app.includes('href="./assets/OpenSDR-Fensterfokus.zip?v='));
    assert.ok(statSync(new URL(archive,root)).isFile());
    for (const [language,copy] of Object.entries(context.window.OpenSDRCopy)) {
        assert.match(copy.deskStations,/SSTV.*(Esc|Échap)/,language);
        assert.match(copy.deskFocus,/Chrome/,language);
        assert.match(copy.deskCw,/1 kHz.*3[.,]6 kHz.*6 kHz/,language);
        assert.match(copy.deskSstv,/CW.*FSK.*PNG/,language);
        assert.match(copy.deskRx,/KiwiSDR.*RSPduo/,language);
        assert.match(copy.spectrum3dText,/32[., ]?768.*16[., ]?384/,language);
        assert.match(copy.mufIntro,/>W<.*\+W.*WFM/,language);
    }
});

test('ADS-B auf der Projektseite verknuepft beide Screenshots mit Testsignal und Datenschutzhinweis', () => {
    const section = website.split('id="adsb">')[1].split('</section>')[0];
    assert.ok(website.includes('href="#adsb"'));
    for (const name of ['panel-adsb', 'map-adsb']) {
        const path = 'screenshots/' + name + '.jpg';
        assert.ok(section.includes('href="./' + path + '"'));
        assert.ok(section.includes('src="./' + path + '"'));
        const image = readFileSync(new URL(path, root));
        assert.equal(image.readUInt16BE(0), 0xffd8);
        assert.equal(image.readUInt16BE(image.length - 2), 0xffd9);
    }
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    for (const [lang, text] of Object.entries(context.window.OpenSDRCopy)) {
        assert.match(text.adsbIntro, /1090 MHz.*978 MHz.*UAT/, lang);
        assert.match(text.airMapText, /30/, lang);
        assert.match(text.airTry, /TEST1234/, lang);
        assert.match(text.airDirectory, /5[., ]?420.*ICAO.*IATA/, lang);
        assert.match(text.airPath, /SP.*LP/, lang);
        assert.match(text.privacyText, /ICAO.*ADSBDB/, lang);
        for (const key of ['airListAlt', 'airMapAlt']) assert.ok(text[key].length > 20, lang + ' ' + key);
    }
});

test('AIS und WFAX zeigen drei vergroesserbare Aufnahmen mit Bildquellen in acht Sprachen', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    for (const [section, file, key] of [['ais','panel-ais','aisList'], ['ais','map-ais','aisMap'], ['wfax','panel-wfax','wfaxPanel']]) {
        const html = website.split('id="' + section + '">')[1].split('</section>')[0];
        const src = './screenshots/' + file + '.jpg';
        assert.ok(website.includes('href="#' + section + '"'));
        const figure = [...html.matchAll(/<figure>([\s\S]*?)<\/figure>/g)].find(match => match[1].includes('href="' + src + '"'));
        assert.ok(figure?.[1].includes('src="' + src + '"'), file);
        assert.ok(figure[1].includes('data-i18n-alt="' + key + 'Alt"'));
        const image = readFileSync(new URL(src, root));
        assert.equal(image.readUInt16BE(0), 0xffd8);
        assert.equal(image.readUInt16BE(image.length - 2), 0xffd9);
        for (const [lang, text] of Object.entries(context.window.OpenSDRCopy)) {
            for (const suffix of ['Alt','Text']) assert.ok(text[key + suffix].length > 20, lang + ' ' + key);
        }
    }
    for (const [lang, text] of Object.entries(context.window.OpenSDRCopy)) {
        assert.match(text.aisIntro, /161[.,]975.*162[.,]025 MHz/, lang);
        assert.match(text.aisMapAlt, /DEMO RHEIN/, lang);
        assert.match(text.wfaxPanelText, /DDH3.*Deutscher Wetterdienst/, lang);
        assert.match(text.wfaxTime, /DDH3.*UTC/, lang);
        assert.match(text.wfaxFile, /PNG/, lang);
    }
});

test('NAVTEX, APRS und HFDL haben umschaltbare Testsignale in allen acht Sprachen', () => {
    const section = website.split('id="neu">')[1].split('</section>')[0];
    const context = vm.createContext({window:{}});
    vm.runInContext(scripts.find(script=>script.includes('window.OpenSDRCopy =')),context);
    const panels = new Map([...section.matchAll(/<article id="(sample-\w+)" class="rx-example"( hidden)?>/g)]
        .map(([,id,hidden])=>[id,{hidden:Boolean(hidden)}]));
    const buttons = [...section.matchAll(/aria-controls="(sample-\w+)" aria-pressed="(true|false)"/g)]
        .map(([,id,pressed])=>({
            'aria-controls':id, 'aria-pressed':pressed,
            getAttribute(key) {return this[key];},
            setAttribute(key,value) {this[key]=value;},
            addEventListener(name,fn) {this[name]=fn;}
        }));
    const source=scripts.find(script=>script.includes('const stationButtons ='));
    vm.runInNewContext(source.slice(source.indexOf('const stationButtons ='), source.indexOf('const dialButtons =')), {
        document: {querySelectorAll: selector=>selector==='#neu .station-choices button' ? buttons : [], getElementById:id=>panels.get(id)}
    });
    assert.deepEqual([...panels.keys()],['sample-navtex','sample-aprs','sample-hfdl']);
    assert.equal(buttons.length,3);
    for (const active of [1,2,0]) {
        buttons[active].click();
        buttons.forEach((button,i)=>{
            assert.equal(button['aria-pressed'],String(i===active));
            assert.equal(panels.get(button['aria-controls']).hidden,i!==active);
        });
    }
    for (const [lang,copy] of Object.entries(context.window.OpenSDRCopy)) {
        assert.match(copy.navtexText,/490 kHz.*518 kHz/,lang);
        assert.match(copy.aprsText,/144[.,]800 MHz.*10[.,]1476 MHz/,lang);
        assert.match(copy.hfdlText,/SPDU.*ACARS/,lang);
        assert.match(copy.mapDetails,/500[., ]000.*250[., ]000/,lang);
        assert.doesNotMatch(copy.decoderText,/NAVTEX|WFAX|APRS|HFDL/,lang);
    }
});

test('Senderkarte, KiwiSDR-Gesamtspektrum und RC-28 sind in allen acht Sprachen beschrieben', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    const translations = context.window.OpenSDRCopy;
    const keys = ['stationMapTitle', 'stationMapIntro', 'stationMapFilters', 'stationMapFilterText',
        'kiwiRangeTitle', 'kiwiRangeText', 'rcGridTitle', 'rcGridText', 'mufStations', 'kiwiConnectTime'];
    for (const key of keys) {
        assert.ok(website.includes('data-i18n="' + key + '">' + translations.de[key] + '<'),key);
    }
    for (const lang of ['de','en','fr','it','es','nl','pl','pt']) {
        const copy = translations[lang];
        for (const key of keys) assert.ok(copy[key]?.trim(),lang + ' ' + key);
        assert.match(copy.kiwiRangeText, /30 MHz.*1 kHz/,lang);
        assert.match(copy.rcGridTitle, /RC-28/,lang);
        assert.match(copy.rcGridText.replace(/[^0-9]/g, ''), /52091235209120/,lang);
        assert.ok(copy.mufStations.includes('<strong>W</strong>'),lang);
    }
});

test('DRM30, DMR, STANAG 4285 und der Kontrastvergleich sind in allen Sprachen verfuegbar', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    const copy = context.window.OpenSDRCopy;
    for (const [lang, text] of Object.entries(copy)) {
        for (const key of ['modes292', 'trial292', 'drm292', 'dmr292', 'stanag292', 'contrast292',
            'contrastText292', 'contrastDemo292', 'contrastAlt292', 'analysis292', 'stationMode292']) {
            assert.ok(text[key]?.trim(), lang + ' ' + key);
        }
        assert.match(text.drm292, /USB.*KiwiSDR/, lang);
        assert.match(text.dmr292, /RTL-SDR.*RSPduo/, lang);
        assert.match(text.stanag292, /ITA2.*4[.,]295 MHz.*OPENSDR 4285/, lang);
        assert.match(text.contrastText292, /2D.*3D/, lang);
        assert.doesNotMatch(text.decoderText, /DMR|DRM|STANAG/, lang);
    }
    const section = website.split('id="kontrast">')[1].split('</section>')[0];
    const panels = new Map(), buttons = [];
    for (const percent of [100, 200]) {
        const id = 'contrast-' + percent, path = 'screenshots/spectrum-' + percent + '.jpg';
        const tag = section.match(new RegExp('<img id="' + id + '"[^>]*>'))?.[0];
        assert.ok(tag?.includes('src="./' + path + '"'));
        const bytes = readFileSync(new URL(path, root));
        assert.equal(bytes.readUInt16BE(0), 0xffd8);
        const hidden = tag.includes(' hidden');
        assert.equal(hidden, percent === 200);
        assert.ok(section.includes('aria-controls="' + id + '" aria-pressed="' + !hidden + '"'));
        panels.set(id, { hidden });
        buttons.push({ id, getAttribute() { return id; }, setAttribute(key, value) { this[key] = value; },
            addEventListener(name, callback) { this[name] = callback; } });
    }
    const source = scripts.find(script => script.includes('const stationButtons ='));
    vm.runInNewContext(source.slice(source.indexOf('const stationButtons ='), source.indexOf('const dialButtons =')), {
        document: { querySelectorAll: selector => selector === '#kontrast button' ? buttons : [], getElementById: id => panels.get(id) }
    });
    for (const selected of [buttons[1], buttons[0]]) {
        selected.click();
        for (const button of buttons) {
            assert.equal(button['aria-pressed'], String(button === selected));
            assert.equal(panels.get(button.id).hidden, button !== selected);
        }
    }
});

test('Die Projektseite liest den Zaehler nur und setzt aktuell vor gesamt direkt hinter OpenSDR', async () => {
    assert.match(website, /<footer [^>]+>.*Open<span class="accent">SDR<\/span><\/span><small id="usage-count" hidden><\/small>/);
    const counter = {hidden:true,closest:()=>({})};
    let observe, calls = 0;
    const context = {
        location:{protocol:'https:'}, document:{getElementById:()=>counter,addEventListener(){}},
        IntersectionObserver:class {constructor(fn){observe=fn;} observe(){}}, AbortSignal,
        clearTimeout(){},setTimeout(){},
        async fetch(path,options){
            calls++;
            assert.equal(path,'./usage.php');
            assert.equal(options.method ?? 'GET','GET');
            assert.equal(options.body,undefined);
            return Response.json({active:3,total:124});
        }
    };
    vm.runInNewContext(scripts.find(s=>s.includes("getElementById('usage-count')")),context);
    assert.equal(calls,0);
    observe([{isIntersecting:true}]);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(calls,1);
    assert.equal(counter.textContent,'3 / 124');
    assert.equal(counter.hidden,false);
});
