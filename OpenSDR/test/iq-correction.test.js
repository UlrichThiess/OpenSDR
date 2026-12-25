import test from 'node:test';
import assert from 'node:assert/strict';
import { DcCorrectedSource, IqCorrection, CorrectedSpectrum } from '../src/iq-correction.js';

function signal(rate, length, offset, modulation = 0) {
    const I = new Float32Array(length), Q = new Float32Array(length);
    for (let n = 0; n < length; n++) {
        const phase = -2 * Math.PI * offset * n / rate;
        const amplitude = .4 * (1 + modulation * Math.cos(2 * Math.PI * 1000 * n / rate));
        I[n] = .17 + amplitude * Math.cos(phase);
        Q[n] = -.12 + amplitude * Math.sin(phase);
    }
    return { I, Q };
}

test('IQ-Korrektur unterdrueckt DC und erhaelt AM-Huellkurve sowie CW-Traeger', () => {
    for (const rate of [1024000, 2048000, 2400000]) for (const direction of [-1, 1]) {
        const offset = direction * rate / 32, length = rate / 5;
        const dcI = new Float32Array(length).fill(.17), dcQ = new Float32Array(length).fill(-.12);
        new IqCorrection(rate, offset).process(dcI, dcQ);
        assert.ok(Math.hypot(dcI.at(-1), dcQ.at(-1)) < 1e-8);
        for (const modulation of [0, .6]) {
            const { I, Q } = signal(rate, length, offset, modulation);
            new IqCorrection(rate, offset).process(I, Q);
            let error = 0, mean = 0;
            for (let n = rate / 10; n < length; n++) {
                const expected = .4 * (1 + modulation * Math.cos(2 * Math.PI * 1000 * n / rate));
                error += (Math.hypot(I[n], Q[n]) - expected) ** 2;
                mean += I[n];
            }
            assert.ok(Math.sqrt(error / (length - rate / 10)) < .0002);
            assert.ok(mean / (length - rate / 10) > .399);
        }
    }
});

test('Filter und Rueckmischung bleiben ueber beliebige USB-Blockgrenzen kontinuierlich', () => {
    const rate = 1024000, offset = rate / 32;
    const whole = signal(rate, 180123, offset, .6), chunks = { I: whole.I.slice(), Q: whole.Q.slice() };
    new IqCorrection(rate, offset).process(whole.I, whole.Q);
    const correction = new IqCorrection(rate, offset);
    correction.process(new Float32Array(), new Float32Array());
    for (let start = 0; start < chunks.I.length; start += 1379) correction.process(chunks.I.subarray(start, start + 1379), chunks.Q.subarray(start, start + 1379));
    for (let n = 0; n < whole.I.length; n++) {
        assert.ok(Math.abs(whole.I[n] - chunks.I[n]) < 1e-6);
        assert.ok(Math.abs(whole.Q[n] - chunks.Q[n]) < 1e-6);
    }
});

test('USB-Adapter erhaelt logische Frequenz und Metadaten bei Abstimmung, Rate und Neustart', async () => {
    let frequency, reads = [], started = 0, closed = 0;
    const raw = {
        async setSampleRate(rate) { return rate; },
        async setCenterFrequency(hz) { frequency = hz; return hz; },
        async setParameter(name, value) { return value; },
        async startReceiving() { started++; },
        async close() { closed++; },
        async readSamples(length) {
            return { I: new Float32Array(length).fill(.17), Q: new Float32Array(length).fill(-.12), frequency: reads.shift() ?? frequency, data: { directSampling: true } };
        }
    };
    const source = new DcCorrectedSource(raw);
    await source.setSampleRate(1024000);
    assert.equal(await source.setCenterFrequency(7100000), 7100000);
    const firstHardware = frequency;
    assert.equal(firstHardware, 7132000);
    await source.startReceiving();
    let block = await source.readSamples(102400);
    assert.equal(block.frequency, 7100000); assert.equal(block.data.directSampling, true);
    assert.equal(block.data.iqOffset, 1 / 32);
    assert.ok(Math.hypot(block.I.at(-1), block.Q.at(-1)) < 1e-8);
    await source.setCenterFrequency(7200000);
    reads = [firstHardware];
    assert.equal((await source.readSamples(32)).frequency, 7100000);
    assert.equal((await source.readSamples(32)).frequency, 7200000);
    await source.setSampleRate(2048000);
    assert.equal(frequency, 7264000);
    assert.equal((await source.readSamples(32)).frequency, 7200000);
    assert.equal(await source.setParameter('direct_sampling_method', 2), 2);
    await source.startReceiving();
    block = await source.readSamples(1);
    assert.ok(block.I[0] > .16); // Kein Filterzustand aus dem vorherigen Empfang.
    await source.setCenterFrequency(1000);
    assert.equal(frequency, 1000 + 2048000 / 32);
    assert.equal((await source.readSamples(1)).frequency, 1000);
    for (const hz of [100000, 28799000, 28800000, 1766000000]) {
        await source.setCenterFrequency(hz);
        assert.ok(frequency >= 100000 && frequency <= 1766000000);
        assert.equal(frequency < 28800000, hz < 28800000);
        assert.equal((await source.readSamples(1)).frequency, hz);
    }
    await source.close(); assert.equal(started, 2); assert.equal(closed, 1);
});

test('Spektrum blendet umgebrochene Randfrequenzen aus und behaelt die Empfangsmitte', () => {
    for (const offset of [-1 / 32, 1 / 32, 0]) {
        const spectrum = new CorrectedSpectrum(4096);
        spectrum.receiveSamples({ I: new Float32Array(4096).fill(.4), Q: new Float32Array(4096), frequency: 7100000, data: { iqOffset: offset } });
        const values = new Float32Array(4096); spectrum.getSpectrum(values);
        assert.ok(Number.isFinite(values[0]));
        assert.equal(spectrum.frequency(), 7100000);
        if (offset > 0) assert.ok(values.subarray(2048, 2176).every(v => v === -Infinity));
        if (offset < 0) assert.ok(values.subarray(1920, 2048).every(v => v === -Infinity));
    }
});

test('Spektrum kennzeichnet nur neue IQ-Daten, unabhaengig von FFT-Abfragen und leeren Bloecken', () => {
    const spectrum = new CorrectedSpectrum(4096), values = new Float32Array(4096);
    const block = { I: new Float32Array(4096).fill(.4), Q: new Float32Array(4096), frequency: 97000000 };
    spectrum.setSampleRate(40960);
    assert.equal(spectrum.sampleVersion, 0);
    spectrum.getSpectrum(values); assert.equal(spectrum.sampleVersion, 0);
    spectrum.receiveSamples(block); assert.equal(spectrum.sampleVersion, 1);
    assert.equal(spectrum.sampleTime, 100);
    spectrum.getSpectrum(values); spectrum.getSpectrum(values);
    spectrum.receiveSamples({ ...block, frequency: 200000, I: new Float32Array(), Q: new Float32Array() });
    assert.equal(spectrum.sampleVersion, 1);
    assert.equal(spectrum.frequency(), block.frequency);
    assert.equal(spectrum.sampleTime, 100);
    spectrum.setSampleRate(81920);
    spectrum.receiveSamples({ ...block, frequency: 200000 }); assert.equal(spectrum.sampleVersion, 2);
    assert.equal(spectrum.frequency(), 200000);
    assert.equal(spectrum.sampleTime, 150);
});


test('RSPduo-Moduswechsel zentriert DAB und stellt den AM-Offset danach wieder her', async () => {
    let digital = false, hardware;
    const source = new DcCorrectedSource({
        setSampleRate: async rate => rate,
        setCenterFrequency: async hz => { hardware = hz; return hz; },
        setParameter: async () => assert.fail('Offsetwechsel ist kein Hardwareparameter')
    }, rate => digital ? 0 : rate / 32);
    await source.setSampleRate(2048000); await source.setCenterFrequency(178352000);
    assert.equal(hardware,178416000);
    digital = true; await source.setParameter('iq_offset_mode',true);
    assert.equal(hardware,178352000); assert.equal(source.frequency,178352000);
    digital = false; await source.setParameter('iq_offset_mode',false);
    assert.equal(hardware,178416000);
});

test('Der I/Q-Versatz bleibt auch bei 2 GHz und beim Wechsel auf High-Z im Empfangsbereich', async () => {
    const { receiverMaximum, MAX_HZ } = await import('../src/frequency.js');
    const { normalizeFavorites } = await import('../src/favorites.js');
    const { normalizePreferences } = await import('../src/preferences.js');
    assert.equal(MAX_HZ,2e9);
    assert.equal(receiverMaximum('rtl'),1766e6);
    assert.equal(receiverMaximum('sdrplay','2','hiz'),2e9);
    const preset = {hz:2e9,name:'SMA',mode:'USB'};
    assert.deepEqual(normalizeFavorites([preset,{...preset,hz:2e9+1}]),[preset]);
    assert.equal(normalizePreferences(preset).hz,2e9);
    let antenna = 'sma', hardware;
    const source = new DcCorrectedSource({
        async setSampleRate(rate) {return rate;},
        async setCenterFrequency(hz) {hardware=hz;return hz;},
        async setParameter(){},
    },undefined,()=>receiverMaximum('sdrplay','1',antenna));
    await source.setSampleRate(2048000);
    assert.equal(await source.setCenterFrequency(2e9),2e9);
    assert.equal(hardware,2e9-64000);
    await assert.rejects(source.setCenterFrequency(2e9+1),RangeError);
    await source.setCenterFrequency(30e6);
    assert.equal(hardware,30e6+64000);
    antenna = 'hiz';
    await source.setParameter('rsp_config',0);
    assert.equal(hardware,30e6-64000);
    await assert.rejects(source.setCenterFrequency(30e6+1),RangeError);
});

test('Bei voller Breite bleibt der mittige AM-Traeger erhalten, RSP wechselt Rate und Frequenz gemeinsam',async()=>{
    const calls=[];
    const source = new DcCorrectedSource({
        async setSampleRate(rate){calls.push(rate);return rate;},
        async setCenterFrequency(hz){calls.push(hz);return hz;},
        async setRateAndFrequency(rate,hz){calls.push([rate,hz]);return rate;},
        async readSamples(n){return {frequency:99500000,I:new Float32Array(n).fill(.25),Q:new Float32Array(n)};}
    },()=>0,()=>2e9,()=>true);
    await source.setSampleRate(2048000);
    await source.setCenterFrequency(99500000);
    await source.setSampleRate(2400000);
    assert.deepEqual(calls,[2048000,99500000,[2400000,99500000]]);
    const block=await source.readSamples(240000);
    assert.equal(block.I.at(-1),.25);
});
