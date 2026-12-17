import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DvbReceiver } from '../src/dvb/terrestrial.js';
import { T2Transform, layout, Terrestrial2 } from '../src/dvb/t2-ofdm.js';
import { preamble, signalling } from '../src/dvb/t2-signalling.js';
import { Baseband, T2Fec } from '../src/dvb/t2-baseband.js';
import { Bch, Ldpc, rates } from '../src/dvb/t2-fec.js';
import { Transport } from '../src/dvb/transport.js';
import { Media, mp2Module, Mpeg2 } from '../src/dvb/media.js';
import demo from '../src/dvb/demo.js';

const fixture = file => readFileSync(new URL('./fixtures/'+file,import.meta.url));
const codecs = JSON.parse(readFileSync(new URL('../third_party/offgrid-dab/codecs.json',import.meta.url)));
const original = Buffer.from(demo,'base64');

// Der externe Modulator verwendet den Transportstrom aus demo.js. Die acht
// Nachlaufwerte erlauben die Zeitnachfuehrung bis zur letzten Symbolgrenze.
function signal(offset,noise) {
    const bytes=fixture('dvbt2-16k.iq8'), prefix=3373;
    const I=new Float32Array(prefix+bytes.length/2+8), Q=I.slice();
    let seed=5;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)*noise;
    for (let k=0; k<bytes.length/2; k++) {
        const a=k*2*Math.PI*offset/8e6, x=bytes.readInt8(2*k)/32, y=bytes.readInt8(2*k+1)/32;
        I[k+prefix]=x*Math.cos(a)-y*Math.sin(a)+random();
        Q[k+prefix]=x*Math.sin(a)+y*Math.cos(a)+random();
    }
    return {I,Q};
}

for (const [offset,noise] of [[0,0],[1837,.24],[-2889,.13]]) {
    test('DVB-T2 aus I/Q bis zu TS, Programmen und Bild, Versatz '+offset+' Hz',()=>{
        const {I,Q}=signal(offset,noise);
        let fec, n=0, programs=[], pictures=0;
        const video=new Mpeg2();
        const ts=new Transport(rows=>{ programs=rows.map(r=>r.label); },(codec,data)=>{
            if (codec==='MPEG-2') video.feed(data,()=>pictures++);
        });
        const rx=new DvbReceiver(block=>{
            if ('lock' in block) {
                const {standard,fft,ext,pp,guard,rate,qam,config}=block.lock;
                assert.deepEqual([standard,fft,ext,pp,guard,rate,qam],['DVB-T2',16384,true,2,'19/128','3/5','64-QAM']);
                fec=new T2Fec(config,p=>{
                    assert.ok(original.subarray(n*188,(n+1)*188).equals(p),'TS '+n);
                    n++;
                    ts.push(p);
                });
            } else if (block.group) fec.receive(block.group);
            else assert.fail('Unerwartetes DVB-T-Signal');
        });
        for (let i=0,step=1177; i<I.length; step=step*7%19567+1) {
            rx.push(I.subarray(i,i+step),Q.subarray(i,i+step));
            i+=step;
        }
        assert.equal(n,150);
        assert.equal(fec.errors,0);
        assert.deepEqual(programs,['OpenSDR','Testbild']);
        assert.ok(pictures>=12);
    });
}

test('DVB-T2 verwirft Stille, ungueltige Signalisierung und unterbrochene Rahmen',()=>{
    const rx=new Terrestrial2(()=>assert.fail(),lock=>assert.fail(JSON.stringify(lock)));
    const zero=new Float32Array(400000);
    rx.push(zero,zero);
    const {I,Q}=signal(0,0);
    I.fill(0,5500,23000); Q.fill(0,5500,23000);
    rx.push(I,Q);
    assert.equal(preamble([new Float32Array(8944*2)]),null);
    assert.equal(signalling([new Float32Array(17888)],{mod:1,post:750,info:318,scrambled:true}),null);
});

test('DVB-T2 8K, 16K und 32K erhalten die aeussersten Traeger und Zellzahlen',()=>{
    for (const [fft,edge,count,p2] of [[8192,3456,6298,4472],[16384,6960,12698,8944],[32768,13920,25412,22432]]) {
        const f=new T2Transform(fft), n=f.u, I=new Float32Array(n), Q=I.slice(), drift=-.33;
        for (let j=0; j<n; j++) for (const k of [edge,-edge,0]) {
            const a=(k+drift)*2*Math.PI*j/n;
            I[j]+=Math.cos(a); Q[j]+=Math.sin(a);
        }
        f.run(I,Q,0,drift*2*Math.PI);
        for (let j=0; j<n; j++) {
            const k=j-n/2, level=k===0 || Math.abs(k)===edge ? 1 : 0;
            assert.ok(Math.abs(f.X[j]/n-level)<1e-5 && Math.abs(f.Y[j]/n)<1e-5);
        }
        for (let s=0; s<2; s++) for (const [pp,cells] of [[0,p2],[2,count]]) {
            const m=layout(fft,true,pp,s);
            assert.equal(m.values.length,2*cells);
            assert.equal(new Set(m.dest.filter(x=>x>=0)).size,cells);
        }
    }
});

test('LDPC korrigiert Vorzeichenfehler in kurzen und normalen Codes aller Basisraten',()=>{
    for (const size of ['S','N']) for (const rate of rates) {
        const ldpc=new Ldpc(size+rate.replace('/',''));
        const soft=new Float32Array(ldpc.n).fill(1);
        for (let j=0; j<ldpc.n; j+=1009) soft[j]=-.5;
        for (let i=0; i<3; i++) ldpc.step(soft,!i);
        assert.ok(soft.subarray(0,ldpc.k).every(v=>v>0),size+rate);
    }
});

test('BCH korrigiert bis zur spezifizierten Fehlerzahl einschliesslich der Randbits',()=>{
    for (const [short,t,n] of [[true,12,900],[false,10,5400],[false,12,4860]]) {
        const code=new Bch(short,t), bytes=new Uint8Array(n);
        bytes[0]=128; bytes[n-1]=1;
        for (let i=2; i<t; i++) bytes[i*71]=16;
        assert.ok(code.correct(bytes));
        assert.deepEqual(bytes,new Uint8Array(n));
    }
});

function bb(data,hem,sync=0) {
    const b=new Uint8Array(data.length+10);
    b.set([240,0,hem?0:5,hem?0:224,data.length>>5,data.length<<3,hem?0:71,sync>>5,sync<<3]);
    let crc=0;
    for (const v of b.subarray(0,9)) for (let j=7; j>=0; j--) crc=(crc<<1)^((((crc>>7)^(v>>j))&1)*0xd5);
    b[9]=crc^Number(hem); b.set(data,10);
    return b;
}

test('Normal- und HE-Modus setzen TS-Pakete ueber BBFRAME-Grenzen zusammen und verwerfen defekte Header',()=>{
    for (const hem of [false,true]) {
        const packets=[], decoder=new Baseband(p=>packets.push(Buffer.from(p)));
        const payload=original.subarray(hem?1:0,188);
        decoder.push(bb(payload.subarray(0,98),hem));
        decoder.push(bb(Buffer.concat([payload.subarray(98),payload]),hem,payload.length-98));
        assert.equal(packets.length,2);
        for (const packet of packets) assert.deepEqual(packet,original.subarray(0,188));
        decoder.push(bb(payload.subarray(0,98),hem));
        const bad=bb(payload,hem); bad[9]^=2;
        decoder.push(bad);
        decoder.push(bb(Buffer.concat([payload.subarray(98),payload]),hem,payload.length-98));
        assert.equal(packets.length,3);
        assert.equal(decoder.errors,1);
    }
});

test('Geteilte LOAS/LATM-Rahmen werden mit FAAD2 als 48-kHz-Stereo wiedergegeben',async()=>{
    let samples=0,peak=0;
    const media=new Media(({pcm,rate,unsupported})=>{
        assert.equal(unsupported,undefined);
        assert.equal(rate,48000);
        peak=Math.max(peak,...pcm); samples+=pcm.length/2;
    },null,await mp2Module(codecs.faadwasm));
    const data=fixture('dvbt2-aac.latm');
    for (let i=0; i<data.length; i+=31) media.push('AAC-LATM',data.subarray(i,i+31),null);
    media.close();
    assert.ok(peak>.02 && samples>=8192);
});
