import test from 'node:test';
import assert from 'node:assert/strict';
import { getMode, modeParameters } from '@jtarrio/signals/demod/modes.js';
import { receiverBandwidths } from '../src/receiver-profiles.js';
import { selectBandwidth, setAnalogBandwidth } from '../src/bandwidth.js';
import { normalizeFavorites } from '../src/favorites.js';
import { DigitalPassband } from '../src/digital-passband.js';
import { WfmReceiver } from '../src/wfm.js';
import { ReceiverAudio } from '../src/receiver.js';
import { KIWI_MODES, kiwiTuning } from '../src/kiwi-client.js';

const field = () => ({ ownerDocument:{ createElement:()=>({}) }, replaceChildren(...options) { this.options = options; } });

test('Jede Betriebsart hat mehrere Filterbreiten, Favoriten akzeptieren nur gueltige Werte', () => {
    for (const [mode, widths] of Object.entries(receiverBandwidths)) {
        const input = field();
        const width = selectBandwidth(input, mode, 7074000);
        assert.equal(input.disabled,false,mode);
        assert.ok(widths.includes(width),mode);
        assert.deepEqual(input.options.map(o=>Number(o.value)), widths);
        assert.deepEqual(widths, [...new Set(widths)].sort((a,b)=>a-b));
        for (const rxBandwidth of widths) {
            const row = {mode,hz:7010000,name:'Station',rxBandwidth};
            assert.deepEqual(normalizeFavorites([row]),[row]);
            assert.equal(selectBandwidth(input,mode,row.hz,rxBandwidth),rxBandwidth);
            if (KIWI_MODES.includes(mode)) {
                const current = selectBandwidth(input, mode, row.hz, rxBandwidth, true);
                assert.ok(current >= 100 && current <= 10000);
                assert.ok(input.options.some(o=>Number(o.value)===current));
                assert.equal(input.disabled,false);
            }
        }
        assert.equal(normalizeFavorites([{mode,hz:97000000,name:'Test',rxBandwidth:99999999}])[0].rxBandwidth,undefined);
    }
    assert.equal(selectBandwidth(field(),'WBFM',97000000),150000);
    assert.equal(selectBandwidth(field(),'RTTY',147320),250);
    assert.equal(selectBandwidth(field(),'RTTY',147320,500),500);
    assert.equal(selectBandwidth(field(),'SSTV',14230000),3000);
    assert.equal(selectBandwidth(field(),'SSTV',433400000),15000);
    assert.match(kiwiTuning(77500,'DCF77',500),/low_cut=350 high_cut=850/);
    assert.match(kiwiTuning(293500,'DGNSS',1000),/low_cut=100 high_cut=1100/);
});

function tone(rate, hz, size = 16384) {
    const omega = 2*Math.PI*hz/rate;
    return [Float32Array.from({length:size}, (_,i)=>Math.cos(omega*i)),
        Float32Array.from({length:size}, (_,i)=>Math.sin(omega*i))];
}

test('WFM unterdrueckt Traeger bei ±85 kHz mit 120 kHz, laesst sie bei 200 kHz durch', () => {
    const rate = 2048000;
    for (const hz of [-85000,85000]) {
        const params = modeParameters(getMode('WBFM'));
        const rx = new WfmReceiver(rate,48000,params.mode,{useFftFilter:true});
        const power = width => {
            setAnalogBandwidth(params,width);
            rx.setMode(params.mode);
            const [I,Q] = tone(rate,hz,32768);
            rx.demodulate(I,Q,0);
            const result = rx.demodulate(I,Q,0);
            assert.ok(result.left.length && result.left.every(Number.isFinite));
            return result.snr * width / rx.rate;
        };
        assert.ok(power(200000) > .95);
        assert.ok(power(120000) < .001);
        assert.ok(power(200000) > .95);
    }
    const audio = new ReceiverAudio({}, { sampleRate:48000, play() {} });
    const params = modeParameters(getMode('WBFM'));
    setAnalogBandwidth(params,180000);
    params.setStereo(false);
    audio.setMode(params.mode);
    assert.equal(audio.getMode().bandwidth,180000);
});

test('DAB- und DVB-Filter erhalten die Blockgrenzen und den Zustand bis zur Paketluecke', () => {
    for (const [rate,width] of [[2048000,1536000],[8000000,7500000]]) {
        const run = (frequency, split, selected = width) => {
            const f = new DigitalPassband();
            const [I,Q] = tone(rate,frequency);
            f.set(rate,selected);
            f.process(I.subarray(0,split),Q.subarray(0,split));
            f.set(rate,selected);
            f.process(I.subarray(split),Q.subarray(split));
            f.reset();
            const z = new Float32Array(10);
            f.process(z,new Float32Array(10));
            assert.ok(z.every(v=>v===0));
            return [I,Q];
        };
        const power = frequency => {
            const [I,Q]=run(frequency,129);
            return I.slice(-1024).reduce((sum,sample,k)=>sum+sample**2+Q[Q.length-1024+k]**2,0)/1024;
        };
        assert.ok(power(width/4) > .99);
        assert.ok(Math.abs(power(width/2)-.5) < .001);
        assert.ok(power(rate*.498) < .001);
        assert.deepEqual(run(width/2,31),run(width/2,16384));
        assert.deepEqual(run(width/2,31,rate),tone(rate,width/2));
    }
});
