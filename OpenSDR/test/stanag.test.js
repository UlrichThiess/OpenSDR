import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalogCore } from '../src/analog-core.js';
import { stanagPassband } from '../src/audio-filter-presets.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { StanagDecoder } from '../src/stanag/decoder.js';
import { StanagDemo } from '../src/stanag/demo.js';
import { DataDecoder, profiles } from '../src/stanag/coding.js';
import { Output } from '../src/stanag/output.js';

test('STANAG 4285 · USB mit 1.800 Hz Tonmitte, echtes Test-I/Q durch Demodulator und Audiofilter',()=>{
    assert.equal(defaultFilterWidth('STANAG',5218000),3300);
    assert.equal(kiwiTuning(5218000,'STANAG',3300),'SET mod=usb low_cut=100 high_cut=3300 freq=5218.000');
    for (const rate of [44100,48000]) {
        const decoder=new StanagDecoder(rate), core=new AnalogCore(), demo=new StanagDemo(), out=new Output();
        const config={rate:240000,outputRate:rate,controls:{'cw-tone':600},mode:{scheme:'USB',bandwidth:3300,squelch:0},
            filter:stanagPassband().filter,rdsEnabled:false};
        for (let i=0;i<30;i++) {
            const I=new Float32Array(24000), Q=new Float32Array(I.length);
            demo.read(I,Q,config.rate);
            const {left}=core.process({block:{I,Q,frequency:5218000},config});
            const block=decoder.push(left);
            out.append(block.bits);
        }
        assert.equal(decoder.channel.profile,'1200S');
        assert.ok(decoder.locked && decoder.quality>85 && decoder.frames>=26);
        assert.match(out.text('auto'),/OPENSDR 4285  \nOPENSDR 4285/);
        assert.match(out.text('hex'),/4F 50 45 4E 53 44 52/);
        const quiet=decoder.push(new Float32Array(rate));
        assert.equal(quiet.locked,false);
        assert.equal(quiet.quality,0);
        assert.equal(quiet.profile,null);
    }
});

// Unabhaengige Senderichtung. Faltung, Wiederholung, Zeilenverzoegerung
// und Punktierung in zeitlicher Reihenfolge, anschliessend Test am Symbolstrom.
function vector(key) {
    const rate=parseInt(key,10), uncoded=key.endsWith('U');
    const width=uncoded ? rate/1200 : rate===2400 ? 3 : rate===1200 ? 2 : 1;
    const step=(key.endsWith('S') ? 1 : 12)*[0,1,2,4][width];
    const frames=key.endsWith('S') ? 38 : 128;
    const input=[], coded=[];
    let seed=9428;
    for (let i=0;i<frames*rate*256/2400;i++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        input.push(seed>>>31);
        const a=[0,2,3,5,6].reduce((v,k)=>v^input[i-k],0);
        const b=[0,1,2,3,6].reduce((v,k)=>v^input[i-k],0);
        for (let n=0;n<Math.max(1,600/rate);n++) coded.push(a,b);
    }
    const tx=uncoded ? input : new Uint8Array(coded.length);
    if (!uncoded) for (let i=0;i<coded.length;i++) {
        const row=(i*9)%32, index=(i>>5)*32+row*step*32+row;
        if (index<tx.length) tx[index]=coded[i];
    }
    const stream=!uncoded && rate===2400 ? tx.filter((_,i)=>i%4!==3) : tx;
    const points=[[], [0,4], [0,2,6,4], [1,0,2,3,6,7,5,4]][width];
    const blocks=[];
    for (let i=0;i<stream.length;) {
        const block=[];
        while (block.length<256) {
            let code=0;
            for (let n=0;n<width;n++) code=2*code+stream[i++];
            const angle=points[code]*Math.PI/4;
            block.push(Math.cos(angle),Math.sin(angle));
        }
        blocks.push(block);
    }
    return {input,blocks};
}

for (const key of profiles) test('STANAG 4285 · Bitvergleich '+key,()=>{
    const {input,blocks}=vector(key);
    const decoder=new DataDecoder(key.endsWith('U') ? key : 'auto');
    const bits=blocks.flatMap(data=>decoder.push(data));
    assert.equal(decoder.profile,key);
    assert.ok(bits.length>=128);
    assert.deepEqual(bits,input.slice(0,bits.length));
});

test('STANAG 4285 · FEC korrigiert einzelne falsche Entscheidungen, Auto behauptet keine uncodierte Rate',()=>{
    const {input,blocks}=vector('1200S');
    for (const block of blocks) {
        block[40]*=-1;
        block[41]*=-1;
    }
    const decoder=new DataDecoder();
    const bits=blocks.flatMap(data=>decoder.push(data));
    assert.equal(decoder.profile,'1200S');
    assert.deepEqual(bits,input.slice(0,bits.length));
    for (const id of ['1200U','2400U','3600U']) {
        const auto=new DataDecoder();
        for (const data of vector(id).blocks) assert.deepEqual(auto.push(data),[]);
        assert.equal(auto.profile,null);
    }
});

test('STANAG 4285 · Teilbytes werden nicht ueber Signalluecken hinweg verbunden',()=>{
    const out=new Output();
    out.append([0,1,0,0]);
    out.gap();
    out.append([0,1,0,0,0,0,0,1,1]);
    assert.equal(out.text('hex'),'41');
    assert.equal(out.text('ascii'),'A');
    out.clear();
    assert.equal(out.text('auto'),'');
});

test('STANAG 4285 · ohne Signal, bei Rauschen und bei einem Ton keine Ausgabe',()=>{
    const decoder=new StanagDecoder(12000);
    let seed=472;
    for (const f of [()=>0,()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/2**32-.5,
        i=>Math.sin(2*Math.PI*1800*i/12000)]) {
        const block=decoder.push(Float32Array.from({length:36000},(_,i)=>f(i)));
        assert.equal(block.bits.length,0);
        assert.equal(block.quality,0);
        assert.equal(block.locked,false);
    }
});

test('STANAG 4285 · Einstieg mitten im Rahmen, Frequenzabweichung und gespiegeltes Spektrum',()=>{
    for (const offset of [-75,75]) for (const side of [1,-1]) {
        const rate=11998.942177;
        const I=new Float32Array(36000), Q=new Float32Array(I.length);
        new StanagDemo().read(I,Q,rate);
        const decoder=new StanagDecoder(rate), out=new Output();
        for (let i=0;i<I.length;i++) {
            const angle=2*Math.PI*(offset+(1-side)*1800)*i/rate;
            I[i]=I[i]*Math.cos(angle)-side*Q[i]*Math.sin(angle);
        }
        for (let i=923;i<I.length;i+=257) out.append(decoder.push(I.subarray(i,i+257)).bits);
        assert.equal(decoder.channel.profile,'1200S');
        assert.ok(Math.abs(decoder.offsetHz-offset)<1);
        assert.match(out.text('auto'),/OPENSDR 4285  \nOPENSDR 4285/);
    }
});
