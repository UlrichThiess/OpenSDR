import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseEibi, parseFm, isOnAir, stationMatches } from '../src/stations.js';
import { RdsDecoder, makeRdsBlock, syndrome } from '../src/rds.js';
import { ScopeLevels, waterfallColor } from '../src/scope.js';

test('Spektrum und Pegelskala folgen einem Pegelsprung langsam und zeitunabhängig', () => {
    const make = () => { const s = new ScopeLevels(32); s.update(new Float32Array(32).fill(-100), .07); return s; };
    const slow = make(), fast = make();
    const signal = new Float32Array(32).fill(-60);
    slow.update(signal, .1);
    assert.ok(slow.smooth[0] < -95);
    assert.ok(slow.floor < -99);
    for (let i = 1; i < 10; i++) slow.update(signal, .1);
    for (let i = 0; i < 20; i++) fast.update(signal, .05);
    assert.ok(Math.abs(slow.smooth[0] - fast.smooth[0]) < .001);
    assert.ok(Math.abs(slow.floor - fast.floor) < .001);
    slow.reset(); slow.update(signal, .1);
    assert.equal(slow.smooth[0], -60);
    assert.deepEqual(waterfallColor(0), [0, 0, 18]);
    assert.deepEqual(waterfallColor(1), [255, 20, 15]);
});

test('EiBi parst Zeiten und Wochentage einschließlich Mitternacht', () => {
    const [daily, weekday, overnight] = parseEibi('head\n6150;1000-1100;;D;Sender A;D;Eu;;1;;\n7200;0900-1000;Mo-Fr;G;Sender B;E;Eu;;1;;\n9450;2300-0100;Fr;F;Sender C;F;Eu;;1;;');
    assert.equal(isOnAir(daily, new Date('2026-12-03T10:30:00Z')), true);
    assert.equal(isOnAir(daily, new Date('2026-12-03T11:00:00Z')), false);
    assert.equal(isOnAir(weekday, new Date('2026-12-06T09:30:00Z')), false);
    assert.equal(isOnAir(overnight, new Date('2026-12-05T00:30:00Z')), true);
    assert.equal(isOnAir(overnight, new Date('2026-12-06T00:30:00Z')), false);
});

test('Öffentliche UKW-Beobachtungen werden mit Standort und Frequenz gelesen', () => {
    const rows = parseFm(readFileSync(new URL('../public/fm-de.csv', import.meta.url), 'utf8'));
    assert.ok(rows.length > 100);
    assert.ok(rows.some((row) => row.khz === 97000 && row.city === 'Wiesloch' && row.station === 'SWR4 KA'));
    assert.ok(rows.every((row) => row.fm && row.khz >= 87500 && row.khz <= 108000));
});

test('UKW-CSV erhält Kommas und Anführungszeichen in Programmnamen', () => {
    const [row] = parseFm('city,freq_mhz,bw_mhz,standard,network,services,snr_db,reports,first_seen,last_seen\r\nTrier,100.7,0.2,FM,"100,7 ""Radio""",,42,3,2026-01-01,2026-12-03\r\n');
    assert.equal(row.station, '100,7 "Radio"');
    assert.equal(row.reports, 3);
    assert.equal(row.lastSeen, '2026-12-03');
    assert.equal(stationMatches(row, '100,7 MHz'), true);
    assert.equal(stationMatches(row, '100.7'), true);
    assert.equal(stationMatches(row, '100700 kHz'), true);
    assert.equal(stationMatches(row, 'Trier'), true);
    assert.equal(stationMatches(row, '100.8'), false);
});

test('RDS-CRC erkennt die vier Blocktypen', () => {
    for (const kind of ['A', 'B', 'C', 'Cp', 'D']) {
        assert.equal(syndrome(makeRdsBlock(0x1234, kind)), { A: 0xfc, B: 0x198, C: 0x168, Cp: 0x350, D: 0x1b4 }[kind]);
    }
});

test('RDS-Gruppen setzen PS und PI erst nach vier gültigen Blöcken', () => {
    let result;
    const decoder = new RdsDecoder((data) => { result = data; });
    const track = decoder.tracks[0];
    const words = [makeRdsBlock(0xd3a5, 'A'), makeRdsBlock(0, 'B'), makeRdsBlock(0, 'C'), makeRdsBlock(0x5445, 'D')];
    for (const word of words) for (let bit = 25; bit >= 0; bit--) decoder.pushBit(track, (word >>> bit) & 1);
    assert.equal(result.pi, 'D3A5');
    assert.equal(result.ps, 'TE');
});

test('RDS dekodiert ein synthetisches 57-kHz-FM-Signal', () => {
    let result;
    const decoder = new RdsDecoder((data) => { result = data; });
    const rate = 228000;
    decoder.setSampleRate(rate);
    const letters = ['TE', 'ST', 'FM', '  '];
    const bits = [];
    for (let repeat = 0; repeat < 4; repeat++) {
        for (let segment = 0; segment < 4; segment++) {
            const pair = letters[segment];
            const words = [
                makeRdsBlock(0xd3a5, 'A'), makeRdsBlock(segment, 'B'),
                makeRdsBlock(0, 'C'), makeRdsBlock((pair.charCodeAt(0) << 8) | pair.charCodeAt(1), 'D')
            ];
            for (const word of words) for (let bit = 25; bit >= 0; bit--) bits.push((word >>> bit) & 1);
        }
    }
    const length = bits.length * 192;
    const I = new Float32Array(length);
    const Q = new Float32Array(length);
    let phase = 0;
    let encoded = 0;
    for (let b = 0; b < bits.length; b++) {
        encoded ^= bits[b];
        for (let t = 0; t < 192; t++) {
            const sign = (encoded ? -1 : 1) * (t < 96 ? 1 : -1);
            phase += .16 * sign * Math.cos(Math.PI * (b * 192 + t) / 2);
            const n = b * 192 + t;
            I[n] = Math.cos(phase);
            Q[n] = Math.sin(phase);
        }
    }
    decoder.receiveSamples({ I, Q, frequency: 99500000 });
    assert.equal(result?.pi, 'D3A5');
    assert.equal(result?.ps, 'TESTFM');
});
