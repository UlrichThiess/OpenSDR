import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KiwiAnalysis } from '../src/kiwi-analysis.js';
import { kiwiThroughput, renderKiwiThroughput } from '../src/kiwi-throughput.js';
import { kt } from '../src/kiwi-i18n.js';

function stream(noWaterfall = false, inputHz = 12000) {
    let now = 0;
    const trace = new KiwiAnalysis(() => now);
    trace.audio = { inputHz, targetMs: 300 };
    const client = { started: true, closed: false, trace, noWaterfall };
    // Alle 50 ms ein PCM-Block, alle 100 ms eine Wasserfallzeile.
    const step = ({ audio = true, waterfall = !noWaterfall, ...fields } = {}) => {
        now += 50;
        if (audio) trace.packet('SND', { bytes: inputHz / 10 + 10, aheadMs: 280, ...fields });
        if (waterfall && now % 100 === 0) trace.packet('W/F', { bytes: 1040 });
    };
    const run = (ms, fields) => { for (let i = 0; i < ms; i += 50) step(fields); };
    return { client, run, step, measure: () => kiwiThroughput(client) };
}

test('PCM-Bedarf folgt der ausgehandelten Rate, Kiwi-Koepfe und Wasserfall werden mitgezaehlt', () => {
    const f = stream();
    assert.equal(f.measure(), null);
    f.run(500);
    assert.equal(f.measure().status, 'measuring');
    f.run(4000);
    const m = f.measure();
    assert.equal(m.status, 'stable');
    assert.equal(m.audioRate, 193.6);
    assert.equal(m.waterfallRate, 83.2);
    assert.ok(Math.abs(m.needed - 276.8) < .001);
    const g = stream(true, 24000);
    g.run(5000);
    assert.equal(g.measure().waterfallNeed, 0);
    assert.equal(g.measure().status, 'stable');
    assert.ok(Math.abs(g.measure().needed - 385.6) < .001);
});

test('Luecken und leere Puffer trotz hoher Datenrate melden, Erholung im naechsten Fenster', () => {
    const f = stream();
    f.run(4000);
    f.step({ sequenceGap: true });
    assert.equal(f.measure().status, 'uneven');
    assert.equal(f.measure().gaps, 1);
    f.step({ aheadMs: -10, reason: 'Audio-Puffer leer' });
    assert.equal(f.measure().status, 'dropouts');
    assert.equal(f.measure().minBuffer, -10);
    f.run(3200);
    assert.equal(f.measure().status, 'stable');
    f.run(600, { audio: false });
    assert.equal(f.measure().status, 'dropouts');
    f.run(3100, { audio: false, waterfall: false });
    assert.equal(f.measure().measured, 0);
    assert.ok(Math.abs(f.measure().needed - 276.8) < .001);
    f.run(4000);
    assert.equal(f.measure().status, 'stable');
});

test('Ausbleibender Wasserfall bei intaktem Ton bleibt vom reinen Audiokanal unterscheidbar', () => {
    const f = stream();
    f.run(4500);
    f.run(3100, { waterfall: false });
    assert.equal(f.measure().status, 'uneven');
    assert.equal(f.measure().waterfallNeed, 83.2);
    assert.equal(f.measure().waterfallRate, 0);
    assert.equal(f.measure().missing, true);
});

test('Empfaenger zeigt den Balken nur bei laufender Kiwi-Verbindung und aktualisiert seine Erklaerung', () => {
    const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
    assert.match(html, /id="kiwi-receiver-info"[^]*?id="kiwi-throughput" hidden tabindex="0" role="meter"/);
    const parts = { span:{}, output:{} };
    const meter = { dataset:{}, style:{ setProperty(name, value) { this[name] = value; } },
        querySelector: name => parts[name], setAttribute(name, value) { this[name] = value; } };
    const f = stream();
    renderKiwiThroughput(meter, null);
    assert.equal(meter.hidden, true);
    f.run(5000);
    renderKiwiThroughput(meter, f.client);
    assert.equal(meter.hidden, false);
    assert.equal(meter.style['--rate-fill'], '100%');
    assert.equal(meter['aria-valuenow'], '100');
    assert.equal(parts.output.textContent, '277 kbit/s');
    assert.ok(meter.dataset.help.includes('277 / 277 kbit/s'));
    assert.equal(parts.span.textContent, 'Stabil');
    assert.match(meter.dataset.help, /Audio · 194 \/ 194 kbit\/s/);
    assert.match(meter.dataset.help, /Wasserfall · 83 \/ 83 kbit\/s/);
    assert.match(meter.dataset.help, /280 \/ 300 ms/);
    f.run(3500, { audio:false, waterfall:false });
    renderKiwiThroughput(meter, f.client);
    assert.equal(meter.style['--rate-fill'], '0%');
    assert.equal(meter.dataset.status, 'dropouts');
    assert.match(meter.dataset.help, /Aussetzer/);
    f.client.closed = true;
    renderKiwiThroughput(meter, f.client);
    assert.equal(meter.hidden, true);
    const g = stream(true);
    g.step();
    renderKiwiThroughput(meter, g.client);
    assert.equal(meter.dataset.status, 'measuring');
    assert.doesNotMatch(meter.dataset.help, /NaN|undefined|Aussetzer/);
    for (const language of ['de','en','fr','it','es','nl','pl','pt']) {
        for (const key of ['rateHelp','measuring','stable','uneven','dropouts','waterfallRate','audioDelay','gapsResets','bufferLevel','dataRate','adcNormal','adcOverload','roundTrip','bufferNow'])
            assert.notEqual(kt(key, language), key);
    }
});

test('ADPCM, Laufzeit, Puffer und ADC-Warnung folgen den empfangenen Daten', () => {
    const f = stream(true);
    f.client.latencyMs = 42;
    f.client.overloadUntil = 5000;
    f.run(3200, { compressed: true, bytes: 310 });
    assert.equal(f.measure().status, 'stable');
    assert.ok(Math.abs(f.measure().audioNeed - 49.6) < .001);
    const meter = { dataset: {}, style: { setProperty() {} }, setAttribute() {}, querySelector: () => ({}) };
    renderKiwiThroughput(meter, f.client);
    assert.equal(meter.dataset.overload, 'true');
    assert.match(meter.dataset.help, /ADC-Übersteuerung/);
    assert.match(meter.dataset.help, /ADPCM 4 bit · 12.000 Hz/);
    assert.match(meter.dataset.help, /Laufzeit.*42 ms/);
    assert.match(meter.dataset.help, /Aktueller Audiopuffer · 280 ms/);
    f.run(1500);
    assert.ok(Math.abs(f.measure().audioNeed - 121.6) < .001);
    f.run(2000);
    renderKiwiThroughput(meter, f.client);
    assert.equal(meter.dataset.overload, 'false');
    assert.doesNotMatch(meter.dataset.help, /ADC-Übersteuerung/);
    assert.match(meter.dataset.help, /PCM 16 bit/);
});

test('Regelmaessige ADPCM-Pakete mit mehr als 150 ms Audio gelten als stabil', () => {
    let now = 0;
    const trace = new KiwiAnalysis(() => now);
    trace.audio = { inputHz: 12000 };
    for (let count = 0; count < 25; count++) {
        now += 2048 / 12;
        trace.packet('SND', { bytes: 1034, compressed: true, aheadMs: 298 });
    }
    const result = () => kiwiThroughput({ trace, noWaterfall: true });
    assert.equal(result().status, 'stable');
    now += 305;
    assert.equal(result().status, 'uneven');
});
