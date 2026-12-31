import test from 'node:test';
import assert from 'node:assert/strict';
import { kiwiUrl, normalizeKiwiReceivers, kiwiStatus } from '../src/kiwi-directory.js';
import { decodeKiwiMessage, KiwiResampler, KiwiClient, kiwiTuning } from '../src/kiwi-client.js';
import { MonitoredPlayer } from '../src/audio-analysis.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { createRfZoom } from '../src/plot-zoom.js';
import { initRfControls } from '../src/rf-controls.js';

const receiver = { url: 'http://receiver.example:8073/', name: 'Test receiver', loc: 'Test site', bands: [0, 30000000] };
const msg = text => new TextEncoder().encode('MSG ' + text).buffer;
function audio(sequence = 1, little = false) {
    const bytes = new Uint8Array(18), view = new DataView(bytes.buffer);
    bytes.set(new TextEncoder().encode('SND')); bytes[3] = little ? 0x80 : 0;
    view.setUint32(4, sequence, true); view.setUint16(8, 570);
    [-32768, 0, 16384, 32767].forEach((value, i) => view.setInt16(10 + i * 2, value, little));
    return bytes.buffer;
}

test('Kiwi URLs, Deduplizierung, untrusted Namen und Frequenzgrenzen', () => {
    assert.equal(kiwiUrl('HTTP://Receiver.Example:80/?f=7000'), 'http://receiver.example/');
    for (const url of ['javascript:alert(1)', 'https://name:secret@example.com/', 'ftp://example.com/', 'http://example.com/%2fadmin']) assert.throws(() => kiwiUrl(url));
    const rows = normalizeKiwiReceivers([receiver, receiver, { url: 'https://next.example/', name: '<img>\x00', bands: '0-32000000' }, {}]);
    assert.equal(rows.length, 2); assert.equal(rows[1].name, 'img'); assert.deepEqual(rows[1].bands, [0, 32000000]);
});

test('Verfuegbarkeit setzt ausdrueckliche API-Freigabe voraus und unterscheidet Fehler', () => {
    const base = { status: 'active', users: '1', users_max: '4', ext_api: '2' };
    assert.deepEqual(kiwiStatus(base).status, 'available'); assert.equal(kiwiStatus(base).free, 3);
    for (const [extra, expected] of [[{ ext_api: 0 }, 'forbidden'], [{ ext_api: undefined }, 'unknown'], [{ ext_api: '' }, 'unknown'],
        [{ users: 4 }, 'busy'], [{ status: 'offline' }, 'offline'], [{ offline: 'yes' }, 'offline'], [{ auth: 'password' }, 'password'],
        [{ status: 'private' }, 'private'], [{ users: undefined }, 'unknown']]) assert.equal(kiwiStatus({ ...base, ...extra }).status, expected);
});

test('Gespeicherte Quellen ueberleben Normalisierung und JSON-Sicherung', () => {
    const preferences = normalizePreferences({ controls: { source: 'kiwi:' + receiver.url }, kiwiReceivers: [receiver, receiver] });
    assert.equal(preferences.controls.source, 'kiwi:' + receiver.url); assert.equal(preferences.kiwiReceivers.length, 1);
    const current = { preferences, layout: {}, favorites: [], rdsHistory: {} };
    const backup = createBackup(current);
    const restored = parseBackup(JSON.stringify(backup), current);
    assert.deepEqual(restored.preferences.kiwiReceivers, [receiver]);
    assert.equal(restored.preferences.controls.source, 'kiwi:' + receiver.url);
    assert.equal(normalizePreferences({ controls: { source: 'kiwi:missing' } }).controls.source, 'usb');
});
test('Laufzeit akzeptiert nur gueltige nichtnegative Messwerte und bleibt ohne Messung leer', () => {
    for (const value of [undefined, null, '', false, -1, Infinity, 'NaN']) assert.equal(kiwiStatus({ latencyMs: value }).latencyMs, null);
    assert.equal(kiwiStatus({ latencyMs: 125.4 }).latencyMs, 125.4);
    assert.equal(kiwiStatus({ latencyMs: 0 }).latencyMs, 0);
});

test('SND-Protokoll: Little-/Big-Endian, Sequenz und S-Meter', () => {
    for (const little of [false, true]) {
        const packet = decodeKiwiMessage(audio(0xffffffff, little));
        assert.deepEqual([...packet.samples], [-1, 0, .5, 32767 / 32768]);
        assert.equal(packet.sequence, 0xffffffff); assert.equal(packet.db, -70);
    }
    const compressed = audio(); new Uint8Array(compressed)[3] = 0x10;
    assert.equal(decodeKiwiMessage(compressed), null);
    assert.equal(decodeKiwiMessage(new Uint8Array([83, 78, 68]).buffer), null);
    assert.deepEqual(decodeKiwiMessage(msg('badp=0 sample_rate=12000')).values, { badp: '0', sample_rate: '12000' });
});

test('Wasserfall: Padding, Header und absolute Frequenzzuordnung', () => {
    const packet = new Uint8Array(1040), view = new DataView(packet.buffer);
    packet.set(new TextEncoder().encode('W/F')); view.setUint32(4, 1024 * 8192, true); view.setUint32(8, 8, true);
    packet.fill(155, 16); packet[16 + 512] = 225;
    const client = new KiwiClient({ ...receiver, player: {}, tuning: () => ({ hz: 15000000 + 30000000 / 512 }) });
    client.frame = decodeKiwiMessage(packet.buffer);
    const result = new Float32Array(1024); client.getSpectrum(result);
    assert.equal(client.frameRate, 30000000 / 256);
    assert.equal(result[0], -30); assert.equal(result[1], -100); assert.equal(result[200], -100);
    client.close();
});

test('Fortlaufende Audio-Interpolation bleibt bei Paketgrenzen unveraendert', () => {
    const signal = Float32Array.from({ length: 12001 }, (_, i) => Math.sin(2 * Math.PI * 600 * i / 12000));
    const full = new KiwiResampler(12000, 48000).process(signal), split = new KiwiResampler(12000, 48000), output = [];
    for (let i = 0; i < signal.length; i += 512) output.push(...split.process(signal.subarray(i, i + 512)));
    assert.equal(full.length, 48000); assert.deepEqual(output, [...full]);
    assert.ok(full.every(value => Number.isFinite(value) && Math.abs(value) <= 1));
});

test('Kiwi-Abstimmung unterstuetzt schmalbandige Betriebsarten und begrenzt Filter', () => {
    assert.match(kiwiTuning(7100000, 'LSB', 3000), /mod=lsb low_cut=-3000 high_cut=-100 freq=7100.000/);
    assert.match(kiwiTuning(7100000, 'AM', 25000), /low_cut=-5999 high_cut=5999/);
    assert.match(kiwiTuning(17880000, 'AM', 25000, 600, 11998.876241), /low_cut=-5998 high_cut=5998/);
    assert.match(kiwiTuning(17880000, 'AM', 16000, 600, 20250), /low_cut=-8000 high_cut=8000/);
    assert.match(kiwiTuning(7100000, 'CW', 100, 600), /low_cut=550 high_cut=650 freq=7099.400/);
    assert.equal(kiwiTuning(7048700, 'FT4/FT8', 3000), 'SET mod=usb low_cut=100 high_cut=3000 freq=7048.700');
    assert.equal(kiwiTuning(7074000, 'FT8', 3000), 'SET mod=usb low_cut=100 high_cut=3000 freq=7074.000');
    assert.equal(kiwiTuning(147300, 'CW', 250, 600), 'SET mod=cw low_cut=475 high_cut=725 freq=146.700');
    assert.throws(() => kiwiTuning(7100000, 'DAB', 1536000));
});

function row(hz = 7100000) {
    const bytes = new Uint8Array(1040), view = new DataView(bytes.buffer);
    bytes.set(new TextEncoder().encode('W/F '));
    view.setUint32(4, Math.round((hz - 30000000 / 512) * (1024 * 2 ** 14) / 30000000), true);
    view.setUint32(8, 8, true);
    bytes.fill(155, 16); bytes[16 + 512] = 220;
    return bytes.buffer;
}

function connection(t, { url = receiver.url, denied = false } = {}) {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 100000 });
    t.mock.method(console, 'warn', () => {});
    const sockets = [], played = [], errors = [], notices = [];
    const tuning = { hz: 7100000, mode: 'AM', bandwidth: 6000 };
    const client = new KiwiClient({ url, tuning: () => tuning,
        player: { sampleRate: 48000, play: l => played.push(l), reset: () => assert.fail('Ton unterbrochen') },
        onError: e => errors.push(e.message), onSpectrumStatus: value => notices.push(value),
        makeSocket: url => {
            if (denied && url.endsWith('/W/F')) throw new DOMException('Denied', 'SecurityError');
            const socket = { url, readyState: 1, sent: [], send(v) { this.sent.push(v); },
                close(code) { this.closeCode = code; this.readyState = 3; }, push(data) { this.onmessage({ data }); },
                setup(config = 'wf_chans=2 wf_share=1') {
                    this.onopen(); this.push(msg('badp=0 bandwidth=30000000')); this.push(msg('rx_chan=5'));
                    this.push(msg(config + ' wf_setup'));
                }
            };
            sockets.push(socket); return socket;
        } });
    t.after(() => client.close());
    const starting = client.start();
    async function play() {
        const snd = sockets.find(s => s.url.endsWith('/SND'));
        assert.ok(snd); snd.onopen(); snd.push(msg('badp=0 audio_rate=12000 sample_rate=12000'));
        snd.push(audio()); await starting; return snd;
    }
    return { client, sockets, notices, played, errors, starting, play, tuning, tick: ms => t.mock.timers.tick(ms) };
}

test('HTTPS reserviert W/F vor SND mit derselben Sitzung, startet erst mit PCM und gibt beide Kanaele frei', async t => {
    const previous = globalThis.document; t.after(() => { globalThis.document = previous; });
    globalThis.document = { baseURI: 'https://www.opensdr.io/OpenSDR/index.html' };
    const f = connection(t), wf = f.sockets[0];
    const base = 'ws://receiver.example:8073/' + f.client.session;
    assert.deepEqual(f.sockets.map(s => s.url), [base + '/W/F']);
    wf.setup(); wf.push(row());
    assert.deepEqual(f.sockets.map(s => s.url), [base + '/W/F', base + '/SND']);
    assert.ok(wf.sent.includes('SET wf_comp=0'));
    assert.equal(wf.sent.filter(s => s.startsWith('SET zoom=')).length, 1);
    assert.ok(!f.client.started);
    const snd = await f.play();
    assert.equal(f.played.length, 1);
    assert.ok(snd.sent.includes('SET compression=0'));
    const output = new Float32Array(1024);
    f.client.getSpectrum(output);
    assert.ok(output.some(Number.isFinite), 'Erstes Spektrum bleibt beim Audiostart erhalten');
    snd.onclose();
    assert.deepEqual(f.errors, ['disconnected']); assert.ok(f.sockets.every(s => s.readyState === 3));
    f.tick(30000); assert.equal(f.sockets.length, 2);
});

test('Kiwi fasst Filterbewegungen zusammen und laesst Tonfolge und Wasserfall weiterlaufen', async t => {
    const f = connection(t), wf = f.sockets[0];
    wf.setup();
    const snd = await f.play();
    const commands = () => snd.sent.filter(s => s.startsWith('SET mod='));
    const count = commands().length;
    const seq = f.client.sequence, waterfall = wf.sent.length;
    for (const bandwidth of [3100,3800,6400]) {
        f.tuning.bandwidth = bandwidth;
        f.client.updateFilter();
    }
    assert.equal(commands().length,count);
    f.tick(60);
    assert.equal(commands().length,count+1);
    assert.equal(commands().at(-1),kiwiTuning(f.tuning.hz,f.tuning.mode,6400));
    assert.equal(f.client.sequence,seq);
    assert.equal(wf.sent.length,waterfall);
    f.client.updateFilter();
    f.client.configure();
    f.tick(80);
    assert.equal(commands().length,count+2);
    f.client.updateFilter();
    f.client.close();
    f.tick(80);
    assert.equal(commands().length,count+2);
});

test('Langsamer Wasserfall gibt nach 500 ms den Ton frei und kann sich spaeter noch anmelden', async t => {
    const f = connection(t), wf = f.sockets[0];
    f.tick(499); assert.equal(f.sockets.length, 1);
    f.tick(1); assert.equal(f.sockets.length, 2);
    assert.equal(f.sockets[1].url, wf.url.replace('/W/F', '/SND'));
    f.tick(4499);
    const snd = await f.play();
    f.tick(1); assert.equal(wf.readyState, 1);
    assert.deepEqual(f.notices, ['spectrumMissing']);
    wf.setup(); wf.push(row()); snd.push(audio(2));
    assert.equal(f.notices.at(-1), ''); assert.equal(f.client.sampleVersion, 1);
    assert.equal(f.sockets.length, 2); assert.equal(f.played.length, 2); assert.deepEqual(f.errors, []);
});

test('Blockierter Wasserfall wird bei laufendem Ton einmal neu verbunden', async t => {
    const f = connection(t), wf = f.sockets[0];
    wf.readyState = 0;
    f.tick(500); const snd = await f.play();
    f.tick(4500); assert.equal(wf.readyState, 3);
    assert.deepEqual(f.notices, ['spectrumRetry']);
    f.tick(5000); assert.equal(f.sockets.length, 3);
    f.tick(5000); assert.equal(f.notices.at(-1), 'spectrumMissing');
    snd.push(audio(2)); f.tick(6000); snd.push(audio(3));
    assert.equal(f.sockets.length, 3); assert.equal(f.played.length, 3); assert.deepEqual(f.errors, []);
});

test('Wasserfall und Tonanmeldung ohne Audiopaket verlaengern den Start nicht', async t => {
    const f = connection(t), wf = f.sockets[0];
    wf.setup(); wf.push(row());
    const snd = f.sockets[1], late = snd.onmessage;
    snd.onopen(); snd.push(msg('badp=0 audio_rate=12000 sample_rate=12000'));
    f.tick(4999); wf.push(row()); assert.equal(f.client.closed, false);
    f.tick(1); await assert.rejects(f.starting, /timeout/);
    late({ data: audio() }); f.tick(30000);
    assert.equal(f.sockets.length, 2);
    assert.ok(f.sockets.every(s => s.readyState === 3 && !s.onmessage));
    assert.deepEqual(f.played, []); assert.deepEqual(f.errors, []);
});

test('Fehlende Daten bei offenem Kanal starten nur den Wasserfall neu; spaetes Bild beendet den Hinweis', async t => {
    const f = connection(t), wf = f.sockets[0];
    wf.setup();
    const snd = await f.play();
    f.tick(4999); assert.deepEqual(f.notices, []);
    f.tick(1); assert.deepEqual(f.notices, ['spectrumRetry']);
    assert.equal(wf.sent.filter(v => v === 'SET wf_speed=3').length, 2);
    assert.ok(wf.sent.includes('SET wf_speed=0'));
    assert.equal(wf.readyState, 1);
    f.tick(3000); wf.push(row()); snd.push(audio(2));
    assert.deepEqual(f.notices, ['spectrumRetry', '']); assert.equal(f.client.sampleVersion, 1);
    f.tick(4999); wf.push(row(14500000)); assert.equal(f.client.sampleVersion, 1);
    f.tick(1); assert.equal(f.notices.at(-1), 'spectrumRetry');
    snd.push(audio(3)); f.tick(5000);
    assert.equal(f.notices.at(-1), 'spectrumMissing');
    assert.equal(f.sockets.length, 2); assert.equal(snd.sent.filter(v => v.startsWith('SET mod=')).length, 1);
    assert.equal(f.played.length, 3); assert.deepEqual(f.errors, []);
    wf.push(row()); assert.equal(f.notices.at(-1), '');
});

test('W/F-Abbruch baut nur diesen Socket neu auf, verwirft alte Ereignisse und nutzt die aktuelle Frequenz', async t => {
    const f = connection(t), wf = f.sockets[0];
    wf.setup(); const snd = await f.play(); wf.push(row());
    const oldClose = wf.onclose, oldMessage = wf.onmessage;
    wf.onerror(); oldClose();
    f.tick(4999); assert.equal(f.sockets.length, 2);
    f.tuning.hz = 14074000; f.client.configure();
    snd.push(audio(2)); f.tick(1);
    const replacement = f.sockets[2]; assert.equal(replacement.url, wf.url);
    replacement.setup(); oldMessage({ data: row(f.tuning.hz) }); oldClose();
    assert.equal(f.client.sampleVersion, 1); assert.equal(f.notices.at(-1), 'spectrumRetry');
    assert.ok(replacement.sent.includes('SET zoom=8 cf=14074'));
    replacement.push(row(f.tuning.hz)); snd.push(audio(3));
    assert.equal(f.client.sampleVersion, 2); assert.equal(f.notices.at(-1), '');
    assert.equal(f.played.length, 3); assert.equal(snd.readyState, 1);
    assert.deepEqual(f.errors, []); assert.equal(f.sockets.length, 3);
    replacement.onclose(); f.client.close(); f.tick(30000);
    assert.equal(f.sockets.length, 3); assert.equal(f.notices.at(-1), '');
});

test('Abgelehnter Wiederaufbau laeuft nicht endlos und beeinflusst den Ton nicht', async t => {
    const f = connection(t); f.sockets[0].setup(); const snd = await f.play();
    f.sockets[0].onclose(); f.tick(5000); f.sockets[2].onclose();
    assert.equal(f.notices.at(-1), 'spectrumMissing');
    for (let i = 2; i < 10; i++) { snd.push(audio(i)); f.tick(5000); }
    assert.equal(f.played.length, 9); assert.equal(f.sockets.length, 3);
    assert.equal(f.client.sockets.length, 1); assert.deepEqual(f.errors, []);
});

for (const mode of ['busy', 'no_wf', 'audio_only', 'security']) test('Audio bleibt ohne Spektrum nutzbar: ' + mode, async t => {
    const f = connection(t, { denied: mode === 'security' });
    if (mode === 'busy') f.sockets[0].push(msg('too_busy=8'));
    if (mode === 'no_wf') f.sockets[0].setup('wf_chans=0');
    if (mode === 'audio_only') f.sockets[0].setup('wf_chans=2 wf_share=0');
    const snd = await f.play(); f.tick(11000); snd.push(audio(2));
    assert.deepEqual(f.notices, ['spectrumMissing']); assert.equal(f.played.length, 2);
    assert.equal(f.sockets.length, mode === 'security' ? 1 : 2);
    assert.deepEqual(f.errors, []); assert.equal(f.client.closed, false);
    f.client.close(); assert.equal(f.notices.at(-1), '');
});

for (const reason of ['cancelled', 'busy', 'password']) test('Abbruch oder Ablehnung laesst keine Sockets offen: ' + reason, async t => {
    const f = connection(t);
    if (reason === 'cancelled') f.client.close();
    if (reason === 'busy') { f.sockets[0].push(msg('too_busy=4')); f.sockets[1].push(msg('too_busy=4')); }
    if (reason === 'password') f.sockets[0].push(msg('badp=1'));
    await assert.rejects(f.starting, { message: reason });
    f.tick(30000);
    assert.equal(f.sockets.length, reason === 'busy' ? 2 : 1);
    assert.ok(f.sockets.every(s => s.readyState === 3));
});

test('WSS verwendet den Pfad des KiwiSDR, Audiofehler loesen keine weiteren Netzabfragen aus', async t => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async url => { requests.push(url); });
    const f = connection(t, { url: 'https://kiwi.example:444/radio/' });
    const base = 'wss://kiwi.example:444/radio/' + f.client.session;
    f.sockets[0].setup();
    assert.deepEqual(f.sockets.map(s => s.url), [base + '/W/F', base + '/SND']);
    f.sockets[1].onerror(); await assert.rejects(f.starting, /disconnected/);
    f.tick(30000); assert.equal(f.sockets.length, 2); assert.deepEqual(requests, []);
    assert.ok(f.sockets.every(s => s.readyState === 3));
});

test('WebSocket-Sperre des Browsers wird gemeldet und der Empfang vollstaendig beendet', async t => {
    t.mock.method(console, 'warn', () => {});
    const client = new KiwiClient({ url: receiver.url, makeSocket: () => { throw new DOMException('Denied', 'SecurityError'); } });
    await assert.rejects(client.start(), /socketBlocked/);
    assert.ok(client.closed); assert.equal(client.sockets.length, 0);
});

test('Spaete Antwort beim Wiederverbinden darf die offene Verbindung nicht mit dem Ton beenden', async t => {
    const f = connection(t); f.sockets[0].setup(); const snd = await f.play();
    f.sockets[0].onclose(); f.tick(5000);
    const replacement = f.sockets[2]; replacement.onopen();
    f.tick(5000); assert.equal(replacement.readyState, 1);
    assert.equal(f.notices.at(-1), 'spectrumMissing');
    replacement.push(msg('wf_setup')); replacement.push(row()); snd.push(audio(2));
    assert.equal(f.notices.at(-1), ''); assert.equal(f.played.length, 2);
    assert.equal(f.client.sampleVersion, 1); assert.equal(f.sockets.length, 3);
});

test('Nur brauchbare Zeilen setzen die Frist zurueck, jedes neue Bild verschiebt sie um fuenf Sekunden', async t => {
    const f = connection(t), wf = f.sockets[0];
    wf.setup(); const snd = await f.play();
    for (let i = 2; i < 6; i++) { f.tick(4000); snd.push(audio(i)); wf.push(row()); }
    assert.equal(f.client.sampleVersion, 4); assert.deepEqual(f.notices, []);
    f.tick(4200);
    const flat = row(); new Uint8Array(flat).fill(150, 16); wf.push(flat);
    wf.push(row().slice(0, 100)); wf.push(msg('wf_fps=10'));
    f.tick(800);
    assert.equal(f.client.sampleVersion, 4); assert.deepEqual(f.notices, ['spectrumRetry']);
    assert.equal(f.played.length, 5);
});

test('Kein Wiederaufbau bei einem ausdruecklich deaktivierten Wasserfall', async t => {
    const f = connection(t); f.sockets[0].setup('wf_chans=0'); const snd = await f.play();
    f.sockets[0].onclose(); f.tick(10000); snd.push(audio(2));
    assert.equal(f.sockets.length, 2); assert.equal(f.played.length, 2);
    assert.deepEqual(f.notices, ['spectrumMissing']);
});

test('Kiwi liefert RTTY das eingeplante Filteraudio und der Signalanalyse die Originalsamples', async t => {
    const f = connection(t), calls = [], filtered = [];
    const player = f.client.player = new MonitoredPlayer(f.client.player,{bypass:false,gain:-20});
    player.onFiltered = (pcm,rate,gap) => filtered.push({played:f.played.length,pcm,rate,gap});
    f.sockets[0].setup();
    f.client.onSamples = (samples, gap) => {
        calls.push({ played: f.played.length, gap, samples });
    };
    const snd = await f.play();
    snd.push(audio(3));
    assert.deepEqual(calls.map(c=>[c.played,c.gap]),[[1,false],[2,true]]);
    assert.deepEqual(calls[0].samples,decodeKiwiMessage(audio()).samples);
    assert.ok(f.played[0].length > calls[0].samples.length);
    assert.deepEqual(filtered.map(c=>[c.played,c.rate,c.gap]),[[1,48000,false],[2,48000,true]]);
    assert.equal(filtered[0].pcm,f.played[0]);
    assert.ok(Math.abs(filtered[0].pcm[0]+.1)<1e-6);
    assert.equal(calls[0].samples[0],-1);
});

test('Kiwi-Analyse trennt Paketabstand, Sequenzluecke, leeren Puffer und verzoegertes Zeichnen', async t => {
    const f = connection(t), trace = f.client.trace, wf = f.sockets[0];
    let time = 0;
    trace.origin = 0; trace.now = () => time;
    const player = f.client.player;
    player.player = { context: { state:'running' }, targetBuffer:.3, maxBuffer:.8 };
    player.play = () => ({ aheadMs:time > 400 ? -17 : 250, reason:time > 400 ? 'Audio-Puffer leer' : null });
    wf.setup(); const snd = await f.play();
    trace.frame(); wf.push(row());
    time = 42; snd.push(audio(2)); trace.frame();
    time = 510; snd.push(audio(4)); trace.frame();
    time = 560; wf.push(row());
    const report = trace.snapshot('test');
    assert.equal(report.events.find(e => e.type === 'SND').bytes, audio().byteLength);
    assert.equal(report.events.find(e => e.type === 'W/F').bytes, row().byteLength);
    assert.equal(report.summary.SND.packets,3);
    assert.equal(report.summary.SND.maxIntervalMs,468);
    assert.equal(report.summary['W/F'].maxIntervalMs,560);
    assert.equal(report.summary.sequenceGaps,1);
    assert.equal(report.summary.minBufferMs,-17);
    assert.equal(report.summary.maxFrameDelayMs,468);
    assert.equal(report.summary.bufferEvents['Audio-Puffer leer'],1);
    assert.equal(report.audio.targetMs,300);
    assert.doesNotMatch(JSON.stringify(report), /receiver\.example|7100000|samples|auth|password|http:/);
    // Ein Zeit- oder Sequenzsprung darf bereits gepufferte Samples nicht loeschen.
    f.client.configure(); snd.push(audio(0xffffffff)); snd.push(audio(0));
    assert.equal(trace.snapshot().summary.sequenceGaps,1);
    time = 60561; snd.push(audio(1)); wf.push(row());
    const recent = trace.snapshot();
    assert.equal(recent.summary.sequenceGaps,0);
    assert.equal(recent.summary.SND.packets,1);
    assert.equal(recent.summary['W/F'].packets,1);
    f.client.close();
    time += 121000;
    const frozen = trace.snapshot();
    assert.equal(frozen.stopped,true);
    assert.equal(frozen.toMs,60561);
    assert.equal(frozen.summary.SND.packets,1);
});

test('Kiwi-Uebersicht zeigt alle 1024 Werte von 0 bis 30 MHz bei beliebiger Abstimmung', async t => {
    const f = connection(t), wf = f.sockets[0];
    const state = { zoom: 1, hz: 7100000 };
    const $ = id => ({ value: id === 'source' ? 'kiwi:' + receiver.url : '96000', addEventListener() {} });
    const rf = initRfControls({ $, state, kiwiClient: () => f.client });
    const plot = createRfZoom(state, () => f.client.updateWaterfall(), rf.maxFactor, rf.lowerEdge).spectrum;
    f.client.view = () => plot.bounds(state.hz, rf.reference());
    wf.setup();
    const snd = await f.play(), commands = snd.sent.slice();
    assert.ok(wf.sent.includes('SET zoom=0 cf=15000'));
    for (const hz of [1000, 7100000, 29999000]) {
        state.hz = f.tuning.hz = hz;
        assert.deepEqual(f.client.view(), { min: 0, max: 30000000 });
    }
    const packet = new Uint8Array(row());
    packet.fill(0, 4, 12);
    for (let i = 0; i < 1024; i++) packet[16 + i] = 100 + i % 127;
    wf.push(packet.buffer);
    const values = f.client.getSpectrum();
    assert.equal(f.client.frequency(), 15000000);
    assert.equal(f.client.frameRate, 30000000);
    assert.equal(values.length, 1024);
    for (let i = 0; i < 1024; i++) assert.equal(values[(i + 512) % 1024], packet[i + 16] - 255);
    plot.setZoom(1);
    assert.deepEqual(f.client.view(), { min: 15000000, max: 30000000 });
    assert.equal(wf.sent.at(-1), 'SET zoom=1 cf=22500');
    plot.setBounds({ min: 0, max: 1500000 }, state.hz, rf.reference());
    assert.deepEqual(f.client.view(), { min: 0, max: 1500000 });
    assert.equal(wf.sent.at(-1), 'SET zoom=4 cf=937.5');
    wf.push(packet.buffer);
    assert.equal(f.client.sampleVersion, 1, 'Alte Uebersicht nach Zoom verworfen');
    state.hz = f.tuning.hz = 1000;
    plot.setZoom(0); plot.setZoom(1);
    assert.deepEqual(f.client.view(), { min: 0, max: 15000000 });
    assert.equal(wf.sent.at(-1), 'SET zoom=1 cf=7500');
    plot.setZoom(20);
    assert.deepEqual(f.client.view(), { min: 500, max: 1500 });
    assert.equal(wf.sent.at(-1), 'SET zoom=14 cf=1');
    assert.deepEqual(snd.sent, commands);
});

test('Kiwi meldet eine andere Wasserfallbreite und einen Konverterversatz', async t => {
    const f = connection(t), wf = f.sockets[0];
    const state = { zoom:1, hz: 144500000 };
    f.tuning.hz = state.hz;
    const $ = () => ({ value: 'kiwi:' + receiver.url, addEventListener() {} });
    const rf = initRfControls({ $, state, kiwiClient: () => f.client });
    const plot = createRfZoom(state, () => {}, rf.maxFactor, rf.lowerEdge).spectrum;
    f.client.view = () => plot.bounds(state.hz, rf.reference());
    wf.setup('bandwidth=32000000 freq_offset=120000');
    assert.deepEqual(f.client.view(), { min: 120000000, max: 152000000 });
    assert.ok(wf.sent.includes('SET zoom=0 cf=16000'));
    const packet = new Uint8Array(row()); packet.fill(0, 4, 12);
    wf.push(packet.buffer); f.client.getSpectrum();
    assert.equal(f.client.frequency(), 136000000);
    assert.equal(f.client.frameRate, 32000000);
    await f.play();
});

test('Gespeicherte Kiwi-Ausschnitte behalten Breite und Versatz auch nach der Umstellung von 96 kHz', () => {
    const controls = { source: 'kiwi:' + receiver.url, zoom: 2 };
    const before = { kiwiReceivers: [receiver], controls, scope: { frequencyOffset: .25 } };
    const saved = normalizePreferences(before);
    const restored = normalizePreferences(saved);
    assert.equal(restored.controls.zoom, saved.controls.zoom);
    assert.ok(Math.abs(30000000 / 2 ** restored.controls.zoom - 24000) < 1e-6);
    assert.equal(restored.scope.frequencyOffset * 30000000, 24000);
    const overview = normalizePreferences({ ...saved, controls: { ...controls, zoom: 0 } });
    assert.equal(overview.controls.zoom, 0);
    assert.equal(overview.scope.frequencyOffset, 0);
    const imported = parseBackup(JSON.stringify({ preferences: before }), { preferences: overview });
    assert.equal(imported.preferences.controls.zoom, saved.controls.zoom);
    assert.equal(imported.preferences.scope.frequencyOffset, saved.scope.frequencyOffset);
});

test('Erster Kiwi startet mit der Gesamtbreite, USB und Kiwi behalten ihren eigenen Zoom', () => {
    const fields = {};
    const $ = id => fields[id] ??= { value: '0', dataset: {}, ownerDocument: { createElement: () => ({}) },
        addEventListener() {}, replaceChildren() {} };
    const state = { hz: 7100000, mode: 'AM', zoom: 8, frequencyOffset: .125 };
    $('usb-receiver').value = 'rtl'; $('bandwidth').value = '6000';
    const rf = initRfControls({ $, state, bounds: () => ({min: 7052000, max: 7148000}) });
    const select = source => {
        $('source').value = source;
        $('sample-rate').value = source === 'usb' ? '2048000' : '96000';
        rf.refresh();
        return [state.zoom, state.frequencyOffset, rf.reference()];
    };
    assert.deepEqual(select('usb'), [8, .125, 2048000]);
    assert.deepEqual(select('kiwi:' + receiver.url), [1, 0, 30000000]);
    state.zoom = 4096; state.frequencyOffset = -.001;
    assert.deepEqual(select('usb'), [8, .125, 2048000]);
    assert.deepEqual(select('kiwi:' + receiver.url), [4096, -.001, 30000000]);
});

test('Aufloesung folgt dem verschobenen Kiwi-Ausschnitt, ohne das Audio neu abzustimmen', async t => {
    const f = connection(t), wf = f.sockets[0];
    const view = { min: 7124000, max: 7148000, resolution: 4096 };
    f.client.view = () => view;
    wf.setup();
    const sound = await f.play();
    const commands = sound.sent.slice();
    assert.ok(wf.sent.includes('SET zoom=10 cf=7136'));
    const bytes = new Uint8Array(row(7136000)), packet = new DataView(bytes.buffer);
    packet.setUint32(4, Math.round((7136000 - 30000000 / 2048) * (1024 * 2 ** 14) / 30000000), true);
    packet.setUint32(8, 10, true);
    wf.push(bytes.buffer);
    assert.equal(f.client.sampleVersion, 1);
    const data = new Float32Array(4096);
    f.client.getSpectrum(data);
    assert.equal(f.client.frameRate, 30000000 / 1024);
    assert.ok(Math.abs(f.client.frequency() - 7136000) < 1);
    assert.equal(data[0], -35);
    view.resolution = 1024;
    f.client.updateWaterfall();
    assert.equal(wf.sent.filter(command => command.startsWith('SET zoom=')).length, 1);
    view.min = 7052000; view.resolution = 16384;
    f.client.updateWaterfall();
    assert.equal(wf.sent.filter(command => command.startsWith('SET zoom=')).length, 2);
    assert.equal(wf.sent.at(-1), 'SET zoom=8 cf=7100');
    assert.deepEqual(sound.sent, commands);
});

test('Empfang stoppen beendet beide Kiwi-Streams regulaer ohne weitere Keepalives oder Wiederanmeldung', async t => {
    const f = connection(t);
    f.sockets[0].setup();
    await f.play();
    const counts = f.sockets.map(s => s.sent.length);
    f.client.close();
    f.client.close();
    f.tick(60000);
    assert.equal(f.sockets.length, 2);
    assert.equal(f.client.sockets.length, 0);
    assert.deepEqual(f.sockets.map(s => s.sent.length), counts);
    for (const socket of f.sockets) {
        assert.equal(socket.closeCode, 1000);
        assert.equal(socket.onclose, null);
        assert.equal(socket.onmessage, null);
    }
    assert.deepEqual(f.errors, []);
});

function adpcm(sequence, payload, flags = 0) {
    const bytes = new Uint8Array(10 + payload.length);
    bytes.set(new Uint8Array(audio(sequence), 0, 10));
    bytes[3] = 0x10 | flags; bytes.set(payload, 10);
    return bytes.buffer;
}

test('Kiwi-Liveprofil wechselt ohne Neuverbindung oder Aenderung der Abstimmung beim Regeln', async t => {
    const f = connection(t), wf = f.sockets[0];
    const profiles = { AM: { gain: 77, agc: false, blanker: true, waterfall: 2, squelch: 5, reduction: true, notch: true } };
    f.client.profile = () => profiles[f.tuning.mode];
    wf.setup();
    const snd = await f.play();
    assert.ok(wf.sent.includes('SET wf_speed=3'));
    assert.ok(snd.sent.includes('SET agc=0 hang=0 thresh=-100 slope=6 decay=1000 manGain=77'));
    assert.ok(snd.sent.includes('SET nb type=0 en=1'));
    assert.ok(snd.sent.includes('SET nr type=0 en=1'));
    assert.ok(snd.sent.includes('SET nr type=1 en=1'));
    assert.ok(snd.sent.includes('SET squelch=5 param=0'));
    const before = snd.sent.length;
    profiles.AM.gain = 78;
    f.client.applyProfile();
    assert.deepEqual(snd.sent.slice(before), ['SET agc=0 hang=0 thresh=-100 slope=6 decay=1000 manGain=78']);
    f.tuning.mode = 'RTTY';
    f.client.configure();
    assert.ok(snd.sent.includes('SET nb algo=0'));
    assert.ok(snd.sent.includes('SET nr algo=0'));
    assert.equal(snd.sent.at(-1), 'SET squelch=0 param=0');
    assert.ok(wf.sent.includes('SET wf_speed=3'));
    f.tuning.mode = 'AM';
    f.client.configure();
    assert.deepEqual(wf.sent.filter(s => s.startsWith('SET wf_speed=')), ['SET wf_speed=3']);
    assert.equal(snd.sent.at(-1), 'SET squelch=5 param=0');
    assert.equal(f.sockets.length, 2);
});

test('IMA-ADPCM behaelt den Zustand auch bei geschlossener Rauschsperre und synchronisiert nach einer Luecke', async t => {
    const f = connection(t);
    const blocks = [];
    f.client.onSamples = data => blocks.push(Array.from(data, x => x * 32768));
    f.client.profile = () => ({ compression: true });
    f.sockets[0].setup();
    const snd = f.sockets[1];
    snd.onopen(); snd.push(msg('audio_rate=12000 sample_rate=12000'));
    assert.ok(snd.sent.includes('SET compression=1'));
    snd.push(adpcm(1, [0x71], 2));
    await f.starting;
    assert.deepEqual(blocks[0], [1, 12]);
    assert.ok(f.client.overloadUntil >= 3000);
    assert.equal(f.client.meter().clipped, true);
    snd.push(adpcm(2, [0xf0]));
    assert.deepEqual(blocks[1], [14, -11]);
    snd.push(adpcm(3, [0x71], 0x60));
    assert.deepEqual(blocks[2], [0, 0]);
    snd.push(adpcm(4, [0xf0]));
    assert.deepEqual(blocks[3], [14, -11]);
    snd.push(adpcm(6, [0x71])); snd.push(adpcm(7, [0x71]));
    assert.equal(snd.sent.filter(s => s === 'SET reinit').length, 1);
    assert.equal(blocks.length, 4);
    snd.push(adpcm(8, [0x71], 0x20));
    assert.deepEqual(blocks.at(-1), [1, 12]);
    f.client.profile = () => ({ compression: false });
    f.client.applyProfile();
    snd.push(audio(9));
    assert.deepEqual(blocks.at(-1), [-32768, 0, 16384, 32767]);
    assert.equal(f.errors.length, 0);
});

test('Laufzeit auf dem Audiokanal und adaptive Wasserfallrate trotz alter manueller Auswahl', async t => {
    const f = connection(t), wf = f.sockets[0];
    let now = 0;
    f.client.trace.time = () => now;
    wf.setup();
    const snd = await f.play();
    assert.ok(snd.sent.includes('SET STATS_UPD ch=5'));
    now = 37;
    snd.push(msg('stats_cb=ok'));
    assert.equal(f.client.latencyMs, 37);
    const sample = (ms, status) => { now = ms; f.client.adaptWaterfall({ status }); return f.client.waterfallSpeed; };
    assert.equal(sample(4000, 'dropouts'), 3);
    assert.equal(sample(5000, 'dropouts'), 2);
    assert.equal(sample(7000, 'dropouts'), 2);
    assert.equal(sample(10000, 'stable'), 2);
    assert.equal(sample(25000, 'stable'), 3);
    f.client.profile = () => ({ waterfall: 1 });
    f.client.applyProfile();
    assert.equal(sample(31000, 'stable'), 3);
    assert.equal(sample(55000, 'stable'), 4);
    f.client.setupWaterfall();
    assert.equal(wf.sent.filter(s => s === 'SET wf_speed=3').length, 3);
    assert.ok(!wf.sent.includes('SET wf_speed=1'));
});
