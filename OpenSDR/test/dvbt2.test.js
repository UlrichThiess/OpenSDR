import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { T2Queue } from '../src/dvb/t2-queue.js';
import { DvbReceiver } from '../src/dvb/terrestrial.js';
import { T2Transform, layout, Terrestrial2 } from '../src/dvb/t2-ofdm.js';
import { preamble, signalling } from '../src/dvb/t2-signalling.js';
import { Baseband, T2Fec } from '../src/dvb/t2-baseband.js';
import { Bch, Ldpc, PlpDecoder, rates } from '../src/dvb/t2-fec.js';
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
    const media=new Media(({pcm,rate,unsupported,timestamp})=>{
        assert.ok(Math.abs(timestamp-1e6-samples*1e6/rate)<2);
        assert.equal(unsupported,undefined);
        assert.equal(rate,48000);
        peak=Math.max(peak,...pcm); samples+=pcm.length/2;
    },null,await mp2Module(codecs.faadwasm));
    const data=fixture('dvbt2-aac.latm');
    for (let i=0; i<data.length; i+=31) media.push('AAC-LATM',data.subarray(i,i+31),i ? null : 90000);
    media.close();
    assert.ok(peak>.02 && samples>=8192);
});

// Separat erzeugter kurzer 32K-Rahmen mit acht normalen FEC-Bloecken,
// rotierter 64-QAM und zyklisch wiederholtem OpenSDR-Teststrom.
for (const [delay,echo,noise] of [[0,0,.08],[110,.95,.05],[820,.45,.025],[1584,.30,.03]]) {
    test('DVB-T2 32K ext PP4 2/3: Bild und Ton mit '+delay+' Samples Echoverzoegerung',async()=>{
        const bytes=fixture('dvbt2-32k.iq8'), prefix=1483;
        const I=new Float32Array(prefix+bytes.length/2+2500), Q=I.slice();
        let seed=5;
        const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)*Math.sqrt(12)*noise;
        const sample=i=>(bytes.readInt8(i)+(i>=2*delay ? echo*bytes.readInt8(i-2*delay) : 0))/32;
        for (let k=0; k<bytes.length/2; k++) {
            const a=k*2*Math.PI*500/8e6, x=sample(2*k), y=sample(2*k+1);
            I[k+prefix]=x*Math.cos(a)-y*Math.sin(a)+random();
            Q[k+prefix]=x*Math.sin(a)+y*Math.cos(a)+random();
        }
        let fec, pictures=0, samples=0, peak=0, packets=0;
        const video=new Mpeg2();
        const audio=new Media(({pcm,rate,unsupported})=>{
            assert.equal(unsupported,undefined);
            assert.equal(rate,48000);
            peak=Math.max(peak,...pcm);
            samples+=pcm.length/2;
        },await mp2Module(codecs.mp2wasm));
        const ts=new Transport(()=>{},(codec,data,pts)=>{
            if (codec==='MPEG-2') video.feed(data,()=>pictures++);
            if (codec==='MP2') audio.push(codec,data,pts);
        });
        const rx=new DvbReceiver(block=>{
            if (block.lock) {
                const {standard,fft,ext,pp,guard,rate,qam,config}=block.lock;
                assert.deepEqual([standard,fft,ext,pp,guard,rate,qam],['DVB-T2',32768,true,4,'1/16','2/3','64-QAM']);
                fec=new T2Fec(config,p=>{
                    const at=(packets++*188)%original.length;
                    assert.ok(original.subarray(at,at+188).equals(p));
                    ts.push(p);
                });
            } else if (block.group) fec.receive(block.group);
            else assert.fail('Unerwarteter Signalwechsel');
        });
        for (let i=0; i<I.length; i+=13753) rx.push(I.subarray(i,i+13753),Q.subarray(i,i+13753));
        audio.close();
        assert.equal(packets,228);
        assert.equal(fec.errors,0);
        assert.ok(pictures>=20 && samples>=32000 && peak>.01,JSON.stringify({pictures,samples,peak}));
    });
}

test('DVB-T2 liefert parallele TI-Bloecke, Diagnosen und Signalwechsel in Empfangsreihenfolge',()=>{
    const workers=[], result=[];
    const queue=new T2Queue(()=>{
        const worker={postMessage({config}) { this.config=config; }};
        workers.push(worker);
        return worker;
    },2,item=>result.push(item));
    const lock={config:{id:0}}, group=()=>({group:{blocks:1,data:new Float32Array(2),weight:new Float32Array(1)}});
    queue.push({lock});
    queue.push(group());
    queue.push({checkpoint:1});
    queue.push(group());
    queue.push({consumed:12000});
    queue.push({lock:null});
    queue.push({lock:{config:{id:1}}});
    queue.push(group());
    assert.equal(workers.length,2);
    workers[1].onmessage({data:[2]});
    assert.equal(workers[1].config.id,1);
    workers[1].onmessage({data:[3]});
    assert.deepEqual(result,[{lock}]);
    workers[0].onmessage({data:[1]});
    assert.deepEqual(result,[{lock},{frames:[1]},{checkpoint:1},{frames:[2]},
        {consumed:12000},{lock:null},{lock:{config:{id:1}}},{frames:[3]}]);
});

for (const [codec,tag,file] of [['E-AC-3',0x7a,'dvbt2.eac3'],['AC-3',0x6a,'dvbt2.ac3']]) {
    test('DVB erkennt '+codec+' zwischen privaten Diensten und dekodiert geteilte 48-kHz-Stereorahmen',async()=>{
        let row;
        const table=new Transport(rows=>row=rows[0],()=>{});
        table.services.set(1488,{id:16968,pmt:1488});
        // PMT mit HEVC, Teletext und privater Tonspur.
        const b=[2,0xb0,0,66,72,193,0,0,229,209,240,0,
            36,229,209,240,0,6,229,214,240,7,0x56,5,100,101,117,9,0,
            6,229,210,240,3,tag,1,0];
        b[2]=b.length+1;
        let crc=-1;
        for (const value of b) {
            crc^=value<<24;
            for (let j=0;j<8;j++) crc=(crc<<1)^(crc<0 ? 0x04c11db7 : 0);
        }
        table.table(1488,Uint8Array.from([...b,crc>>>24,crc>>>16,crc>>>8,crc]));
        assert.equal(row.audioPid,1490);
        assert.equal(row.audio,codec);
        const pcm=[];
        const m=new Media(frame=>pcm.push(frame));
        const bytes=fixture(file);
        m.push(codec,bytes.subarray(0,19),90000);
        await m.audioReady;
        m.push(codec,bytes.subarray(19),null);
        m.close();
        assert.equal(pcm.length,1);
        assert.equal(pcm[0].timestamp,1000000);
        assert.equal(pcm[0].rate,48000);
        assert.equal(pcm[0].pcm.length,2*1536*2);
        assert.ok(Math.max(...pcm[0].pcm)>.02);
    });
}

test('T2-Rueckstau laesst ganze Gruppen aus und setzt geordnet ohne neuen Lock fort',()=>{
    const worker={postMessage(){}}, result=[];
    const queue=new T2Queue(()=>worker,1,item=>result.push(item),8);
    const group={blocks:2,data:new Float32Array(4),weight:new Float32Array(2)};
    queue.push({lock:{config:{id:0}}});
    queue.push({group});
    queue.push({consumed:8});
    queue.push({group});
    queue.push({checkpoint:1});
    worker.onmessage({data:[1,2]});
    queue.push({group});
    worker.onmessage({data:[5,6]});
    assert.deepEqual(result.slice(1),[{frames:[1,2]},{consumed:8},{skipped:2},{checkpoint:1},{frames:[5,6]}]);
});

test('HEVC setzt nach einem defekten Bild am naechsten Schluesselbild wieder ein',t=>{
    const messages=[], decoders=[];
    const oldDecoder=globalThis.VideoDecoder, oldChunk=globalThis.EncodedVideoChunk;
    t.after(()=>{
        if (oldDecoder) globalThis.VideoDecoder=oldDecoder; else delete globalThis.VideoDecoder;
        if (oldChunk) globalThis.EncodedVideoChunk=oldChunk; else delete globalThis.EncodedVideoChunk;
    });
    globalThis.VideoDecoder=class {
        constructor(options) { this.options=options; decoders.push(this); }
        configure() {}
        decode() {}
        close() {}
    };
    globalThis.EncodedVideoChunk=class {};
    const media=new Media(m=>messages.push(m));
    const key=Uint8Array.of(0,0,1,38,1), delta=Uint8Array.of(0,0,1,2,1);
    media.push('HEVC',key,0);
    decoders[0].options.error({name:'EncodingError'});
    media.push('HEVC',delta,3600);
    assert.equal(decoders.length,1);
    media.push('HEVC',key,7200);
    decoders[1].options.output({timestamp:80000});
    assert.deepEqual(messages,[{frame:{timestamp:80000}}]);
    decoders[1].options.error({name:'NotSupportedError'});
    assert.deepEqual(messages.at(-1),{unsupported:'HEVC'});
    media.close();
});

test('T2 findet nach einem Zeitsprung das naechste P1 noch vor dem alten Rahmenende',()=>{
    const bytes=fixture('dvbt2-32k.iq8'), prefix=1483, cut=1792+2*30464;
    const I=new Float32Array(prefix+cut+bytes.length/2+2500), Q=I.slice();
    for (let i=0;i<cut+bytes.length/2;i++) {
        const k=i<cut ? i : i-cut;
        I[prefix+i]=bytes.readInt8(k*2)/32;
        Q[prefix+i]=bytes.readInt8(k*2+1)/32;
    }
    let fec, packets=0;
    const locks=[];
    const rx=new DvbReceiver(block=>{
        if ('lock' in block) {
            locks.push(block.lock?.standard || null);
            fec=block.lock ? new T2Fec(block.lock.config,()=>packets++) : null;
        }
        if (block.group) fec.receive(block.group);
    });
    for (let i=0;i<I.length;i+=13753) rx.push(I.subarray(i,i+13753),Q.subarray(i,i+13753));
    assert.deepEqual(locks,['DVB-T2',null,'DVB-T2']);
    assert.equal(packets,228);
    assert.equal(fec.errors,0);
    const fft=rx.t2.transform;
    rx.lost();
    assert.equal(rx.t2.transform,fft);
    assert.equal(rx.t2.size,0);
});

test('Direkte 64-QAM-Entflechtung liefert fuer beide Blocklaengen identische Softbits',()=>{
    for (const short of [true,false]) {
        const decoder=new PlpDecoder({mod:2,cod:2,short,rotation:false});
        const blocks=5, size=decoder.cells.length, rows=size/5;
        const data=Float32Array.from({length:2*size*blocks},(_,i)=>Math.sin(i*.27)*1.3);
        const weight=Float32Array.from({length:size*blocks},(_,i)=>1+Math.cos(i*.11));
        const values=new Float32Array(data.length), power=new Float32Array(weight.length);
        for (let j=0;j<rows;j++) for (let b=0;b<blocks;b++) for (let k=0;k<5;k++) {
            const p=(j*blocks+b)*5+k, dest=b*size+k*rows+j;
            values[dest*2]=data[p*2]; values[dest*2+1]=data[p*2+1];
            power[dest]=weight[p];
        }
        const reference=[];
        decoder.recover=()=>decoder.llr.slice();
        decoder.decode(values,blocks,false,v=>reference.push(v),power);
        decoder.decode(data,blocks,true,v=>{
            const expected=reference.shift();
            assert.equal(v.findIndex((value,i)=>value!==expected[i]),-1);
        },weight);
        assert.equal(reference.length,0);
    }
});

test('16K PP2 rekonstruiert bei 75 Mikrosekunden Echo alle Transportpakete',()=>{
    const {I,Q}=signal(0,0);
    for (let i=I.length-1;i>=600;i--) {
        I[i]+=.45*I[i-600]; Q[i]+=.45*Q[i-600];
    }
    let fec,n=0;
    const rx=new Terrestrial2(group=>fec.receive(group), lock=>{
        fec=new T2Fec(lock.config,packet=>{
            assert.ok(original.subarray(n*188,(n+1)*188).equals(packet));
            n++;
        });
    });
    rx.push(I,Q);
    assert.equal(n,150);
    assert.equal(fec.errors,0);
});

test('16K PP2 folgt einem nach P2 hinzukommenden zweiten Echo',()=>{
    const {I,Q}=signal(0,0);
    const start=3373+1792+14336+2128;
    for (let i=I.length-1;i>=600;i--) {
        const echo=i>=start ? .27 : 0;
        I[i]+=.16*I[i-600]+echo*I[i-180];
        Q[i]+=.16*Q[i-600]+echo*Q[i-180];
    }
    let fec,n=0;
    const rx=new Terrestrial2(group=>fec.receive(group), lock=>{
        fec=new T2Fec(lock.config,packet=>{
            assert.ok(original.subarray(n*188,(n+1)*188).equals(packet));
            n++;
        });
    });
    rx.push(I,Q);
    assert.equal(n,150);
    assert.equal(fec.errors,0);
});

test('HbbTV-Portal ohne eigene Tonspur bleibt sichtbar, regulaeres Fernsehen bleibt abspielbar',()=>{
    let programs;
    const ts=new Transport(rows=>programs=rows,()=>{});
    ts.names.set(17024,'freenet TV connect');
    ts.services.set(2384,{id:17024});
    ts.table(2384,Buffer.from('02b01c4280c10000e951f00024e951f00005e957f0056f030010e0957e33e3','hex'));
    assert.equal(programs[0].internet,true);
    assert.equal(ts.selected,undefined);
    ts.services.set(2386,{...ts.services.get(2384),id:2});
    ts.services.set(2100,{...ts.services.get(2384),id:3,videoPid:2110,audio:'E-AC-3',audioPid:2120});
    ts.select(2);
    assert.equal(programs[1].internet,true);
    assert.equal(ts.selected.id,3);
    assert.ok(!ts.selected.internet);
});

test('BCH findet alle Fehlergewichte, auch an beiden Enden verkuerzter Bloecke',()=>{
    let seed=903;
    for (const [short,t,n] of [[true,12,900],[false,10,5400],[false,12,4860]]) {
        const bch=new Bch(short,t);
        for (let count=1;count<=t+1;count++) {
            const bytes=new Uint8Array(n), positions=new Set([count===1 ? 0 : n*8-1]);
            if (count>1) positions.add(0);
            while (positions.size<count) {
                seed=(Math.imul(seed,1664525)+1013904223)>>>0;
                positions.add(seed%(n*8));
            }
            for (const i of positions) bytes[i>>3]^=128>>(i&7);
            assert.equal(bch.correct(bytes),count<=t);
            assert.equal(bch.corrected,count<=t ? count : 0);
            if (count<=t) assert.ok(!bytes.some(Boolean));
        }
    }
});

test('DVB-T2 16K: Zusatzrunden retten verrauschte Bloecke bitgenau',()=>{
    const {I,Q}=signal(0,.47);
    let fec,n=0;
    const rx=new DvbReceiver(block=>{
        if (block.lock) fec=new T2Fec(block.lock.config,packet=>{
            assert.ok(original.subarray(n*188,(n+1)*188).equals(packet));
            n++;
        });
        if (block.group) fec.receive(block.group);
    });
    rx.push(I,Q);
    assert.equal(n,150);
    assert.ok(fec.stats.fecExtendedRecovered>0);
    assert.equal(fec.stats.fecUncorrectable,0);
    assert.equal(fec.errors,0);
});

test('64-QAM: Neue Gewichtung rettet den Block, schlechtes Signal bleibt zeitlich begrenzt',()=>{
    const decoder=new PlpDecoder({short:false,mod:2,cod:1,rotation:false});
    const n=decoder.cells.length;
    // Das Nullcodewort belegt bei 64-QAM auf beiden Achsen den Wert +7.
    const data=new Float32Array(2*n).fill(7/decoder.c), weight=new Float32Array(n).fill(1);
    let expected;
    decoder.decode(data,1,true,bb=>expected=bb,weight);
    assert.ok(expected);
    let seed=5;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5);
    for (let i=0;i<n;i++) {
        const power=weight[i]=random()+.5<.28 ? .04 : 1;
        const amplitude=.9/Math.sqrt(power)*Math.sqrt(12);
        data[2*i]=(7+random()*amplitude)/decoder.c;
        data[2*i+1]=(7+random()*amplitude)/decoder.c;
    }
    decoder.decode(data,1,true,bb=>assert.deepEqual(bb,expected),weight);
    assert.equal(decoder.stats.fecReweightedRecovered,1);
    assert.ok(decoder.stats.ldpcIterations<=28);
    const blocks=8, noise=Float32Array.from({length:2*n*blocks},random);
    decoder.decode(noise,blocks,true,bb=>assert.equal(bb,null),new Float32Array(n*blocks).fill(1));
    assert.equal(decoder.stats.fecUncorrectable,blocks);
    assert.ok(decoder.stats.fecBudgetExhausted>0);
    assert.ok(decoder.stats.ldpcIterations<=blocks*10+18);
});

test('DVB-T2 trennt Worker-Ausfall und erfolglose Fehlerkorrektur',()=>{
    const worker={postMessage(){},terminate(){}}, result=[];
    const queue=new T2Queue(()=>worker,1,item=>result.push(item));
    const group=()=>({group:{blocks:2,data:new Float32Array(4),weight:new Float32Array(2)}});
    queue.push({lock:{config:{id:0}}});
    queue.push(group());
    worker.onmessage({data:{frames:[null,null],stats:{fecUncorrectable:2}}});
    queue.push(group());
    worker.onerror({message:'Test'});
    assert.deepEqual(result[1].stats,{fecUncorrectable:2});
    assert.deepEqual(result[2].stats,{fecWorkerLost:2});
});

test('DVB-T2 ordnet Pilotmessung, Frequenz und AGC dem gepufferten Symbol zu',()=>{
    const {I,Q}=signal(1837,0), points=[], epoch=1600000000000;
    const rx=new DvbReceiver(({group})=>{ if (group) points.push(group.signal); });
    for (let i=0;i<I.length;i+=32000) {
        const re=I.subarray(i,i+32000), im=Q.subarray(i,i+32000);
        rx.push(re,im,{from:0,length:re.length,receivedMs:epoch+(i+re.length)/8000,
            gain:[{at:0,automatic:true,command:{grDb:30+i/32000}}]});
    }
    const {before,first,last,worstPilot}=points[1];
    assert.equal(points[0].before,null);
    assert.ok(before.sampleEnd<first.sampleEnd && first.sampleEnd<=last.sampleEnd);
    assert.ok(worstPilot.pilotErrorPct>=first.pilotErrorPct && worstPilot.pilotErrorPct>=last.pilotErrorPct);
    for (const p of [before,first,last,worstPilot]) {
        assert.ok(Math.abs(p.frequencyOffsetHz-1837)<1);
        assert.ok(p.prefixCorrelation>.98 && p.pilotErrorPct<5 && Number.isFinite(p.powerDbfs));
        assert.equal(Date.parse(p.estimatedUtc)-epoch,Math.floor(p.sampleEnd/8000));
        assert.equal(p.gain.command.grDb,30+Math.floor((p.sampleEnd-1)/32000));
    }
    rx.lost();
    rx.push(I,Q);
    assert.equal(points[2].before,null);
    assert.equal(points[2].first.gain,undefined);
});

test('64-QAM reserviert Zusatzrunden nach erfolgloser Neugewichtung und markiert die genauen Ausfaelle',()=>{
    const d=new PlpDecoder({short:false,mod:2,cod:1,rotation:false});
    // 45 Bloecke wie auf Kanal 33. Sechs Ausfaelle, danach jeweils
    // zwei zusaetzliche Schritte fuer eine erfolgreiche BCH-Pruefung.
    let index=-1, step=0;
    d.qam64=(_data,_weight,_scale,_shift,_rows,_cols,b)=>{ index=b; step=0; };
    d.ldpc.step=()=>step++;
    d.bch.valid=()=>false;
    d.bch.correct=()=>index>=6 && step===12;
    const frames=[];
    d.decode([],45,true,frame=>frames.push(!!frame),[1]);
    assert.deepEqual(frames,Array.from({length:45},(_,i)=>i>=6 && i<32));
    assert.equal(d.stats.ldpcIterations,540);
    assert.equal(d.stats.fecReweighted,1);
    assert.equal(d.stats.fecExtendedRecovered,26);
    assert.equal(d.stats.fecBudgetExhausted,18);
    assert.deepEqual(d.failures.map(f=>f.offset),frames.flatMap((ok,i)=>ok?[]:[i]));
    assert.deepEqual(d.failures[0],{offset:0,steps:14,retrySteps:14});
    assert.deepEqual(d.failures.at(-1),{offset:44,steps:10,budget:true});
});

test('DVB-T2 nutzt das Restbudget und liefert nachtraeglich gerettete Bloecke in Reihenfolge',()=>{
    const d=new PlpDecoder({short:false,mod:2,cod:1,rotation:false});
    let index=-1;
    d.qam64=(_data,_weight,_scale,_shift,_rows,_cols,b)=>{ index=b; };
    d.recover=retry=>{
        d.steps=retry?14:10;
        if (retry) d.extra-=14;
        return index===0 || (index===1 && !retry) ? null : index;
    };
    const frames=[];
    d.decode([],20,true,frame=>frames.push(frame),[1]);
    assert.deepEqual(frames,[null,...Array.from({length:19},(_,i)=>i+1)]);
    assert.equal(d.stats.fecReweightedRecovered,1);
    assert.equal(d.stats.fecUncorrectable,1);
    assert.equal(d.failures[0].offset,0);
});

test('16K PP2 behaelt bei einem verrauschten P2-Symbol und Echo alle Transportpakete',()=>{
    const {I,Q}=signal(0,0);
    const start=3373+1792;
    let seed=5;
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)*.7;
    for (let i=I.length-1;i>=600;i--) {
        I[i]+=.16*I[i-600]; Q[i]+=.16*Q[i-600];
        if (i>=start && i<start+14336+2128) { I[i]+=noise(); Q[i]+=noise(); }
    }
    let fec,n=0;
    const rx=new Terrestrial2(group=>{
        const profile=group.signal.p2;
        assert.ok(profile.residual>.08 && profile.nearby>.07);
        assert.ok(profile.local>0 && profile.local<.75);
        fec.receive(group);
    },lock=>{
        fec=new T2Fec(lock.config,packet=>{
            assert.ok(original.subarray(n*188,(n+1)*188).equals(packet));
            n++;
        });
    });
    rx.push(I,Q);
    assert.equal(n,150);
    assert.equal(fec.errors,0);
});

test('64-QAM 3/5 begrenzt ueberbewertete Traeger und liefert das gepruefte Codewort',()=>{
    const decoder=new PlpDecoder({short:false,mod:2,cod:1,rotation:false});
    const n=decoder.cells.length;
    const data=new Float32Array(2*n).fill(7/decoder.c), weight=new Float32Array(n).fill(1);
    let expected;
    decoder.decode(data,1,true,frame=>expected=frame,weight);
    assert.ok(expected);
    // Auf einem Teil der Traeger ist die Leistung ueberschaetzt,
    // obwohl die empfangenen Zellen nur Stoerungen enthalten.
    for (const interval of [256,128]) {
        let seed=5;
        const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5);
        for (let i=0;i<n;i++) {
            const peak=i%interval===0;
            weight[i]=peak ? 48 : 1;
            for (let k=0;k<2;k++) data[2*i+k]=(peak ? random()*14 : 7+random()*.85*Math.sqrt(12))/decoder.c;
        }
        const frames=[];
        decoder.decode(data,1,true,frame=>frames.push(frame),weight);
        assert.deepEqual(frames,[expected]);
        assert.equal(decoder.stats.fecReweightedRecovered,interval===128 ? 1 : 0);
        assert.ok(decoder.stats.ldpcIterations<=28);
    }
});

test('LDPC-SIMD uebernimmt alle Vorzeichen und quantisiert Daten und Paritaet bitgenau',()=>{
    for (const size of ['S','N']) for (const rate of rates) {
        const d=new Ldpc(size+rate.replace('/',''));
        const soft=d.soft;
        for (let i=0;i<soft.length;i++) soft[i]=Math.sin(i*.17)*(i%19===0 ? 300 : 7);
        soft.set([0,-0,-.00001,.001,200,-200,-1.23,1.23]);
        d.core.initial(d.hard.length);
        for (let i=0;i<d.k;i++)
            assert.equal(!!(d.hard[i>>3]&(128>>(i&7))),soft[i]<0);
        d.core.prepare(d.k,d.n);
        for (let i=0;i<d.n;i++)
            assert.equal(d.llr[d.index[i]],Math.max(-12000,Math.min(12000,64*soft[i]))|0);
    }
});

test('64-QAM 3/5 nutzt die 16. Runde nur im zweiten Versuch und innerhalb des Budgets',()=>{
    for (const [blocks,peak,success] of [[10,48,true],[9,48,false],[10,1,false]]) {
        const d=new PlpDecoder({short:false,mod:2,cod:1,rotation:false});
        let index,step,attempt=0;
        d.qam64=(_data,_weight,_scale,_shift,_rows,_cols,b)=>{ index=b; step=0; if (b===0) attempt++; };
        d.ldpc.step=()=>step++;
        d.bch.valid=()=>index!==0;
        d.bch.correct=()=>attempt===2 && step===16;
        const frames=[];
        const weights=new Float32Array(100).fill(1);
        weights[0]=peak;
        d.decode([],blocks,true,frame=>frames.push(!!frame),weights);
        assert.equal(attempt,2);
        assert.equal(frames[0],success);
        assert.ok(frames.slice(1).every(Boolean));
        assert.equal(d.stats.fecReweightedRecovered,Number(success));
        assert.equal(d.stats.ldpcIterations,success ? 30 : 28);
        assert.equal(d.extra,blocks*2-(success ? 20 : 18));
    }
});

test('T2-Rueckstau behaelt die neueste Gruppe und quittiert alle Bloecke in Sendereihenfolge',()=>{
    const posted=[],out=[];
    const worker={postMessage({group}){posted.push(group.id);}};
    const queue=new T2Queue(()=>worker,1,item=>out.push(item),8);
    queue.push({lock:{config:{id:0}}});
    for(let id=1;id<=4;id++) {
        queue.push({group:{id,blocks:2,data:new Float32Array(4),weight:new Float32Array(2)}});
        queue.push({consumed:4});
    }
    assert.deepEqual(posted,[1]);
    worker.onmessage({data:[1,2]});
    assert.deepEqual(posted,[1,4]);
    worker.onmessage({data:[7,8]});
    assert.deepEqual(out.slice(1),[{frames:[1,2]},{consumed:4},{skipped:2},{consumed:4},
        {skipped:2},{consumed:4},{frames:[7,8]},{consumed:4}]);
    assert.equal(queue.pending,0);
});

test('64-QAM nutzt freie Rechenzeit nur nach erfolgreicher Korrektur und begrenzt Totalausfaelle',()=>{
    for (const [reserve,partial,expected] of [[false,true,2],[true,true,3],[true,false,0]]) {
        const d=new PlpDecoder({short:false,mod:2,cod:1,rotation:false});
        let index,step;
        d.qam64=(_data,_weight,_scale,_shift,_rows,_cols,b)=>{ index=b; step=0; };
        d.ldpc.step=()=>step++;
        d.bch.valid=()=>false;
        d.bch.correct=()=>partial && (index<2 && step===12 || index===2 && step===20);
        const frames=[];
        d.decode([],45,true,f=>frames.push(!!f),[1],reserve);
        assert.equal(frames.filter(Boolean).length,expected);
        assert.equal(d.stats.fecReserveRecovered || 0,Number(expected===3));
        assert.ok(d.stats.ldpcIterations<=45*(partial && reserve ? 14 : 12));
    }
});

test('Keine FEC-Reserve bei hoher Auslastung oder einem Viertel der maximalen Warteschlange',()=>{
    const posted=[];
    const q=new T2Queue(()=>({postMessage:m=>posted.push(m.reserve)}),4,()=>{},8000000);
    q.push({lock:{config:{}}});
    const group=()=>q.push({group:{blocks:1,data:new Float32Array(2),weight:new Float32Array(1)}});
    group(); group(); group(); group();
    assert.deepEqual(posted,[true,true,true,false]);
    for (const slot of q.slots) slot.worker.onmessage({data:[]});
    group(); q.push({consumed:2000000}); group();
    assert.deepEqual(posted.slice(4),[true,false]);
});
