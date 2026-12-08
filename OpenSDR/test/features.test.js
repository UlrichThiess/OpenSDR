import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseAst } from 'rollup/parseAst';
import { WaterfallClock, waterfallShift, frequencyTicks } from '../src/scope.js';
import { normalizePreferences } from '../src/preferences.js';
import { browserLanguage, english, translate } from '../src/i18n.js';
import { countries, normalizeBandPlan, bandsForPlan } from '../src/band-plans.js';
import { bands, matchingBands, bandSettings } from '../src/bands.js';
import { ReceiverAudio } from '../src/receiver.js';
import { getMode, modeParameters } from '@jtarrio/signals/demod/modes.js';

test('Wasserfall behaelt ueberlappende Frequenzen und sammelt sehr kleine Schritte', () => {
    assert.deepEqual(waterfallShift(10000, 1000000, 1000), { clear: false, pixels: -10, remainder: 0 });
    assert.deepEqual(waterfallShift(-10000, 1000000, 1000), { clear: false, pixels: 10, remainder: 0 });
    assert.equal(waterfallShift(999999, 1000000, 1000).clear, false);
    assert.equal(waterfallShift(1000000, 1000000, 1000).clear, true);
    assert.equal(waterfallShift(-1000000, 1000000, 1000).clear, true);
    let remainder = 0, pixels = 0;
    for (let i = 0; i < 1000; i++) {
        const shift = waterfallShift(1, 1000000, 1000, remainder);
        assert.equal(shift.clear, false); remainder = shift.remainder; pixels += shift.pixels;
    }
    assert.ok(Math.abs(pixels + remainder + 1) < 1e-10);
});

test('Wasserfallgeschwindigkeiten sind zeitbasiert und unabhaengig von Bildrate und Pixeldichte', () => {
    for (const [speed, perSecond] of [['fast', 40], ['normal', 20], ['slow', 8]]) {
        for (const interval of [20, 50, 100]) for (const ratio of [1, 2]) {
            const clock = new WaterfallClock(); let rows = clock.rows(0, speed, ratio);
            for (let time = interval; time <= 1000; time += interval) rows += clock.rows(time, speed, ratio);
            assert.ok(Math.abs(rows + clock.remainder - perSecond * ratio) < 1e-9);
            assert.ok(clock.rows(60000, speed, ratio) <= perSecond * ratio / 4 + 1);
            clock.reset(); assert.equal(clock.rows(70000, speed, ratio), 0);
        }
    }
});

test('Neue Regler und Bandplan ueberstehen Speichern und validieren alte/defekte Werte', () => {
    const value = normalizePreferences({ controls: { 'bias-tee': true, squelch: 2.7, deemphasis: '75', 'cw-tone': 850, 'buffers-per-second': '40', 'waterfall-speed': 'slow', 'itu-region': '2', 'band-country': 'US' } });
    assert.deepEqual(normalizePreferences(JSON.parse(JSON.stringify(value))).controls, value.controls);
    assert.equal(value.controls.squelch, 2.7);
    const bad = normalizePreferences({ controls: { 'cw-tone': 999999, squelch: -2, deemphasis: '0', 'waterfall-speed': 'warp', 'buffers-per-second': '-20' } });
    assert.equal(bad.controls['cw-tone'], 1200); assert.equal(bad.controls.squelch, 0); assert.equal(bad.controls.deemphasis, '50');
    assert.equal(bad.controls['waterfall-speed'], 'normal'); assert.equal(bad.controls['buffers-per-second'], '20');
    assert.equal(normalizePreferences(null).controls['bias-tee'], false);
    assert.equal(normalizePreferences(null).controls['band-country'], 'DE');
});

test('Land und ITU-Region passen zusammen; nationale Sonderbereiche bleiben lokal', () => {
    assert.deepEqual(normalizeBandPlan('1', 'US'), { region: '2', country: 'US' });
    assert.deepEqual(normalizeBandPlan('3', 'invalid'), { region: '3', country: 'region' });
    const de = matchingBands('all', '', '1', 'DE'), us = matchingBands('all', '', '2', 'US'), ch = matchingBands('ham', '', '1', 'CH');
    assert.equal(de.find(b => b.id === 'ham-40').high, 7200000);
    assert.equal(us.find(b => b.id === 'ham-40').high, 7300000);
    assert.equal(us.find(b => b.id === 'ham-2').high, 148000000);
    assert.ok(de.some(b => b.group === 'bos')); assert.ok(!us.some(b => b.group === 'bos'));
    assert.ok(de.some(b => b.id === 'freenet')); assert.ok(!us.some(b => b.id === 'freenet' || b.id === 'pmr'));
    assert.ok(us.some(b => b.id === 'ham-33cm'));
    assert.equal(ch.find(b => b.id === 'ham-4-1').high, 70037500);
    assert.equal(ch.find(b => b.id === 'ham-4-2').low, 70112500);
    const au = matchingBands('ham', '', '3', 'AU');
    assert.equal(au.find(b => b.id === 'ham-80-1').high, 3700000);
    assert.equal(au.find(b => b.id === 'ham-80-2').low, 3776000);
    assert.ok(!au.some(b => b.id === 'ham-60'));
    const channel = us.find(b => b.id === 'ham-60-us-5330500');
    assert.equal(bandSettings(channel, 1024000).hz, 5330500);
    for (const [country, region] of [...Object.entries(countries), ['region', '3']]) {
        const plan = bandsForPlan(bands, region, country);
        assert.equal(new Set(plan.map(b => b.id)).size, plan.length);
        assert.ok(plan.every(b => b.low < b.high));
    }
});

test('Browser waehlt eine unterstuetzte Sprache in seiner bevorzugten Reihenfolge', () => {
    assert.equal(browserLanguage(['de-CH','en-US']), 'de');
    assert.equal(browserLanguage(['en-GB','de-DE']), 'en');
    assert.equal(browserLanguage(['fr-FR','de-DE']), 'fr');
    assert.equal(browserLanguage(['ja-JP']), 'en'); assert.equal(browserLanguage([]), 'en');
    assert.equal(translate('Empfänger', [], 'en'), 'Receiver');
    assert.equal(translate('{0} verschieben', ['Receiver'], 'en'), 'Move Receiver');
    assert.equal(translate('Abstimmung', [], 'de'), 'Abstimmung');
    assert.ok(frequencyTicks(99500000, 2000000, 640, 'en-GB').some(t => t.label === '99.500 MHz'));
    for (const locale of ['de-DE', 'fr-FR', 'it-IT']) assert.ok(frequencyTicks(99500000, 2000000, 640, locale).some(t => t.label === '99,500 MHz'));
});

test('Alle aufgerufenen UI-Uebersetzungen haben englische Texte und passende Platzhalter', () => {
    const check = (key) => {
        assert.ok(Object.hasOwn(english, key), `Missing translation: ${key}`);
        assert.deepEqual([...key.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(), [...english[key].matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(), key);
    };
    const walk = (node) => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'CallExpression' && node.callee.name === 't' && node.arguments[0]?.type === 'Literal') check(node.arguments[0].value);
        if (node.type === 'TaggedTemplateExpression' && node.tag.name === 'tr') check(node.quasi.quasis.map((q,i)=> (i ? `{${i-1}}` : '') + q.value.cooked).join(''));
        for (const child of Object.values(node)) if (Array.isArray(child)) child.forEach(walk); else if (child && typeof child === 'object') walk(child);
    };
    for (const file of ['plot-menu', 'rds-view', 'version-view', 'dab-view', 'tpeg-traffic', 'tpeg-diagnostics', 'main','layout','frequency','favorites','bands','demo','settings-backup','audio-view','audio-layout','level-scale','audio-frequency']) walk(parseAst(readFileSync(new URL(`../src/${file}.js`, import.meta.url), 'utf8')));
});

test('CW-Tonhoehe laesst sich live aendern, ohne Audioausgang und Lautstaerke zu verlieren', () => {
    let audio;
    const player = { sampleRate: 48000, volume: .4, play: (left) => { audio = left.slice(); }, setVolume(v) { this.volume = v; }, getVolume() { return this.volume; } };
    const receiver = new ReceiverAudio({ 'cw-tone': 600, deemphasis: '50' }, player);
    receiver.setSampleRate(1024000); receiver.setMode(getMode('CW'));
    const block = { I: new Float32Array(262144).fill(.5), Q: new Float32Array(262144), frequency: 7100000 };
    const pitch = () => { receiver.receiveSamples(block); const samples = audio.slice(3000); let cycles = 0; for (let i=1;i<samples.length;i++) if (samples[i-1] <= 0 && samples[i] > 0) cycles++; return cycles / samples.length * player.sampleRate; };
    assert.ok(Math.abs(pitch() - 600) < 10);
    receiver.configureAudio({ 'cw-tone': 900, deemphasis: '75' });
    assert.ok(Math.abs(pitch() - 900) < 10);
    assert.equal(receiver.getVolume(), .4); assert.equal(receiver.getMode().scheme, 'CW');
});

test('UKW-Deemphasis 75 us daempft hohe Audiofrequenzen staerker als 50 us', () => {
    let audio;
    const player = { sampleRate: 48000, play: (left) => { audio = left.slice(); }, setVolume() {}, getVolume() { return 1; } };
    const receiver = new ReceiverAudio({ deemphasis: '50', 'cw-tone': 600 }, player);
    receiver.setSampleRate(1024000);
    const I = new Float32Array(262144), Q = new Float32Array(I.length); let phase = 0;
    for (let i=0;i<I.length;i++) { phase += 2*Math.PI*18000/1024000*Math.sin(2*Math.PI*5000*i/1024000); I[i]=.6*Math.cos(phase); Q[i]=.6*Math.sin(phase); }
    const rms = () => { receiver.receiveSamples({I,Q,frequency:99500000}); return Math.sqrt(audio.slice(3000).reduce((sum,v)=>sum+v*v,0)/(audio.length-3000)); };
    const first = rms(); receiver.configureAudio({ deemphasis: '75', 'cw-tone': 600 }); const second = rms();
    assert.ok(first > 0); assert.ok(second < first * .8 && second > first * .5, `${first} -> ${second}`);
    for (const mode of ['NBFM','AM','USB','LSB']) { const params = modeParameters(getMode(mode)); assert.equal(params.hasSquelch(), true); params.setSquelch(2.5); assert.equal(params.getSquelch(), 2.5); }
});

test('Neue Laenderprofile behalten nationale Bandgrenzen und Zusatzkanaele', () => {
    const plan = country => matchingBands('ham', '', countries[country], country);
    const at = plan('AT'), fr = plan('FR'), nl = plan('NL'), ca = plan('CA'), nz = plan('NZ');
    const limits = (rows, id) => { const band = rows.find(row => row.id === id); return [band.low, band.high]; };
    assert.deepEqual(limits(at, 'ham-160'), [1810000, 2000000]); assert.deepEqual(limits(at, 'ham-6'), [50000000, 52000000]);
    assert.ok(!at.some(row => row.id === 'ham-4'));
    assert.deepEqual(limits(fr, 'ham-160'), [1810000, 1850000]); assert.ok(!fr.some(row => row.id === 'ham-4'));
    assert.deepEqual(limits(nl, 'ham-160'), [1810000, 1880000]); assert.deepEqual(limits(nl, 'ham-4'), [70000000, 70500000]);
    assert.deepEqual(limits(ca, 'ham-70cm'), [430000000, 450000000]); assert.deepEqual(limits(ca, 'ham-33cm'), [902000000, 928000000]);
    assert.ok(ca.find(row => row.id === 'ham-125cm-special').note);
    const channels = ca.filter(row => row.id.startsWith('ham-60-ca-'));
    assert.deepEqual(channels.map(row => bandSettings(row, 1024000).hz), [5330500, 5346500, 5371500, 5403500]);
    assert.deepEqual(limits(ca, 'ham-60'), [5351500, 5366500]);
    assert.deepEqual(limits(nz, 'ham-2200'), [130000, 190000]); assert.deepEqual(limits(nz, 'ham-160'), [1800000, 1950000]);
    assert.deepEqual(limits(nz, 'ham-80'), [3500000, 3900000]); assert.deepEqual(limits(nz, 'ham-40'), [7000000, 7300000]);
    assert.deepEqual(limits(nz, 'ham-33cm'), [915000000, 928000000]); assert.ok(nz.find(row => row.id === 'ham-11-nz').note);
});

test('Alle Laenderprofile behalten Region und Land beim Speichern und Wiederherstellen', () => {
    for (const [country, region] of Object.entries(countries)) {
        const saved = normalizePreferences({ controls: { 'itu-region': 'invalid', 'band-country': country } });
        const restored = normalizePreferences(JSON.parse(JSON.stringify(saved)));
        assert.equal(restored.controls['band-country'], country); assert.equal(restored.controls['itu-region'], region);
        for (const band of matchingBands('all', '', region, country)) if (country !== 'DE') {
            assert.notEqual(band.group, 'bos'); assert.notEqual(band.id, 'freenet');
        }
    }
});
