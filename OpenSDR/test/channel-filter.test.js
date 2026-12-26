import test from 'node:test';
import assert from 'node:assert/strict';
import { IqFIRFilter, IqFFTFilter } from '@jtarrio/signals/dsp/filters.js';
import { ChannelFilter } from '../src/channel-filter.js';
import { ReceiverAudio } from '../src/receiver.js';

test('Sehr schmale Filter trennen benachbarte Traeger auch unterhalb der FIR-Aufloesung', () => {
    for (const [rate,taps,width] of [[48000,351,1],[48000,151,10],[336000,151,100]]) {
        const length = Math.ceil(6*rate/width);
        for (const mono of [true,false]) {
            const filter = new ChannelFilter(IqFIRFilter,rate,taps);
            filter.set(width/2);
            const dc = new Float32Array(length).fill(1);
            filter.inPlace(dc,mono ? undefined : dc.slice());
            assert.ok(Math.abs(dc.at(-1)-1)<.01);
            const phase = n => 2*Math.PI*4*width*n/rate;
            const i = Float32Array.from({length},(_,n)=>Math.cos(phase(n)));
            const q = mono ? undefined : Float32Array.from({length},(_,n)=>Math.sin(phase(n)));
            filter.inPlace(i,q);
            assert.ok(i.slice(-100).every(v=>Math.abs(v)<.005));
            if (q) assert.ok(q.slice(-100).every(v=>Math.abs(v)<.005));
        }
    }
});

test('Filterwechsel folgt den Samples auch bei kurzen, unregelmaessigen Bloecken', () => {
    const rate = 48000;
    for (const Filter of [IqFIRFilter, IqFFTFilter]) {
        const run = sizes => {
            const filter = new ChannelFilter(Filter, rate, 151);
            const result = [];
            let offset = 0;
            const block = size => {
                const phase = i => 2*Math.PI*5000*(i+offset)/rate;
                const I = Float32Array.from({length:size}, (_,i)=>Math.cos(phase(i)));
                const Q = Float32Array.from({length:size}, (_,i)=>Math.sin(phase(i)));
                offset += size;
                filter.inPlace(I,Q);
                for (let i=0; i<size; i++) result.push(Math.hypot(I[i],Q[i]));
            };
            filter.set(8000);
            block(1400);
            result.length = 0;
            filter.set(2000);
            for (const size of sizes) block(size);
            return result;
        };
        const single = run([1200]);
        const split = run([5,2,70,133,7,60,247,11,410,255]);
        assert.equal(single.length,split.length);
        assert.ok(single[0]>.99 && single.at(-1)<.001);
        assert.ok(single.some(value => value>.4 && value<.6));
        for (let i=1; i<single.length; i++) {
            assert.ok(Math.abs(single[i]-split[i])<.0001);
            assert.ok(Math.abs(single[i]-single[i-1])<.01);
        }
    }
});

// Synthetische I/Q-Bloecke mit ganzen Tonperioden. Die Sprunggrenze gilt
// auch am Blockanfang und beim Wechsel des internen Signalwegs.
test('AM, NFM und WFM bleiben beim Wechsel zwischen schmalen und breiten Kanaelen ohne Pegelspitze', () => {
    const rate=1024000, length=51200;
    for (const scheme of ['AM','NBFM','WBFM']) {
        const I=new Float32Array(length), Q=new Float32Array(length);
        for (let i=0; i<length; i++) {
            const tone=Math.cos(2*Math.PI*500*i/rate);
            const amplitude=scheme==='AM' ? .5+.15*tone : 1;
            const phase=scheme==='AM' ? 0 : (scheme==='WBFM' ? 12 : 1)*tone;
            I[i]=amplitude*Math.cos(phase);
            Q[i]=amplitude*Math.sin(phase);
        }
        let pcm;
        const rx=new ReceiverAudio({}, {sampleRate:48000,play(left,right) {
            assert.equal(left.length,right.length);
            pcm=left;
        }});
        rx.setSampleRate(rate);
        const widths=scheme==='WBFM' ? [120000,150000,60000,10000,200000,300000,400000,150000]
            : [6000,15000,6000,25000,28000,32000,80000,15000];
        let last;
        for (const width of widths) {
            rx.setMode({scheme,stereo:false,squelch:0,...(scheme==='NBFM' ? {maxF:width/2} : {bandwidth:width})});
            rx.receiveSamples({frequency:123000,I:I.slice(),Q:Q.slice()});
            assert.ok(Math.abs(pcm.length-2400)<=2);
            if (last!==undefined) {
                let peak=0, step=0;
                for (const value of pcm) {
                    peak=Math.max(peak,Math.abs(value));
                    step=Math.max(step,Math.abs(value-last));
                    last=value;
                }
                assert.ok(peak>.005 && peak<.5,scheme+' '+width+' Pegel '+peak);
                assert.ok(step<.035,scheme+' '+width+' Sprung '+step);
            }
            last=pcm.at(-1);
        }
    }
});

test('SSB und CW behalten beim Ziehen Oszillatorphase und Pegelregelung im Durchlassbereich', () => {
    const rate=240000;
    for (const scheme of ['USB','LSB','CW']) {
        let pcm;
        const rx=new ReceiverAudio({'cw-tone':600}, {sampleRate:48000,play(left){pcm=left;}});
        rx.setSampleRate(rate);
        let last, offset=0;
        for (const bandwidth of [3000,2400,1900,2800,3200,1800]) {
            const phase = i => 2*Math.PI*(scheme==='CW' ? 0 : scheme==='USB' ? 600 : -600)*(offset+i)/rate;
            const I=Float32Array.from({length:8800},(_,i)=>Math.cos(phase(i)));
            const Q=Float32Array.from({length:8800},(_,i)=>Math.sin(phase(i)));
            offset+=I.length;
            rx.setMode({scheme, bandwidth, squelch:0});
            rx.receiveSamples({frequency:7100000,I,Q});
            if (last!==undefined) {
                assert.ok(pcm.some(x=>Math.abs(x)>.3));
                for (const value of pcm) {
                    assert.ok(Math.abs(value-last)<.11, scheme+' '+bandwidth);
                    last=value;
                }
            }
            last=pcm.at(-1);
        }
    }
});
