import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { crc32 } from 'node:zlib';
import { DvbDiagnostic } from '../src/dvb/diagnostic.js';
import { DcCorrectedSource } from '../src/iq-correction.js';

test('DVB-Diagnose kopiert die Rohwerte vor der DC-Korrektur nur waehrend der Aufnahme',async()=>{
    let recording=false;
    const buffer=new DvbDiagnostic();
    const source=new DcCorrectedSource({
        setSampleRate:async n=>n, setCenterFrequency:async n=>n,
        readSamples:async()=>({frequency:474e6,I:Float32Array.of(32767/32768,0.5),Q:Float32Array.of(-1,-1)})
    },()=>0,(_,block,dc)=>recording && buffer.raw(block,dc));
    await source.setSampleRate(8000000);
    await source.setCenterFrequency(474e6);
    assert.equal((await source.readSamples()).rawIq,undefined);
    recording=true;
    const block=await source.readSamples();
    assert.deepEqual(Array.from(block.rawIq.iq),[32767/32768,0.5,-1,-1]);
    assert.ok(block.rawIq.meanI>0 && block.I[0]<1 && block.Q[0]>-1);
});

test('DVB-ZIP hat gueltige Verzeichniseintraege, CRC32 und abwechselnde I/Q-Werte in Little Endian',async()=>{
    let blob;
    const self={postMessage:value=>blob=value};
    runInNewContext(readFileSync(new URL('../src/dvb/diagnostic-worker.js',import.meta.url),'utf8'),{self,Blob,TextEncoder});
    const send=data=>self.onmessage({data});
    send({ iq:Float32Array.from([1,2,-1,-2],v=>v/32768), count:2 });
    send({ iq:Float32Array.from([32767,4,-32768,-4],v=>v/32768), count:1 });
    send({decoder:{samples:3},statistics:{packets:0},history:{seconds:[]}});
    const bytes=Buffer.from(await blob.arrayBuffer());
    const end=bytes.length-22;
    assert.equal(bytes.readUInt32LE(end),0x06054b50);
    assert.equal(bytes.readUInt16LE(end+10),4);
    let at=bytes.readUInt32LE(end+16);
    const files={};
    for (let i=0;i<4;i++) {
        assert.equal(bytes.readUInt32LE(at),0x02014b50);
        const length=bytes.readUInt16LE(at+28), name=bytes.toString('utf8',at+46,at+46+length);
        const pos=bytes.readUInt32LE(at+42), size=bytes.readUInt32LE(at+24), start=pos+30+length;
        assert.equal(bytes.readUInt32LE(pos),0x04034b50);
        const data=files[name]=bytes.subarray(start,start+size);
        assert.equal(bytes.readUInt32LE(pos+14),crc32(data));
        assert.equal(bytes.readUInt32LE(at+16),crc32(data));
        at+=46+length;
    }
    assert.equal(at,end);
    assert.deepEqual(Array.from({length:6},(_,i)=>files['recording.ci16'].readInt16LE(i*2)),[1,-1,2,-2,32767,-32768]);
    assert.deepEqual(JSON.parse(files['history.json']),{seconds:[]});
    assert.deepEqual(JSON.parse(files['decoder.json']),{samples:3});
    assert.deepEqual(JSON.parse(files['statistics.json']),{packets:0});
});

test('Bei USB-Stillstand bleiben die Rohdaten vor dem Klick und fehlende Decoderquittungen erhalten',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const messages=[], worker={postMessage:m=>messages.push(m),terminate(){}};
    const diagnosis=new DvbDiagnostic();
    const rawIq={iq:new Float32Array(8),count:4};
    diagnosis.input({rawIq},0,false);
    diagnosis.input({rawIq:{...rawIq,iq:rawIq.iq.slice()}},12000000,true);
    let result;
    diagnosis.mark({hz:474e6,createWorker:()=>worker,state:()=>({lock:null}),at:performance.now(),
        history:{event(){},report:()=>({})},finish:blob=>result=blob});
    t.mock.timers.tick(1500);
    const { decoder,statistics }=messages.at(-1);
    assert.equal(decoder.triggerSample,8);
    assert.equal(decoder.samples,8);
    assert.equal(statistics.discardedSamples,4);
    assert.equal(statistics.decoderComplete,false);
    worker.onmessage({data:'saved'});
    assert.equal(result,'saved');
});

test('Beim Ausfall des ZIP-Workers bleiben Zeitmarke und Messwerte als Rueckfall erhalten',t=>{
    t.mock.method(console,'error',()=>{});
    const buffer=new DvbDiagnostic();
    const worker={postMessage(data,transfer){structuredClone(data,{transfer});},terminate(){}};
    buffer.input({rawIq:{iq:new Float32Array(2),count:1}},0,false);
    const results=[];
    buffer.mark({hz:570e6,at:performance.now(),createWorker:()=>worker,state:()=>({}),
        history:{event(){},report:()=>({seconds:[{}]})},finish:(...params)=>results.push(params)});
    buffer.save();
    worker.onerror(Error('Worker'));
    worker.onmessage({data:'late'});
    assert.equal(results.length,1);
    assert.equal(results[0][0],null);
    assert.equal(results[0][1].triggerUtc,results[0][2].triggerUtc);
    assert.equal(results[0][1].seconds.length,1);
    assert.equal(buffer.samples,0);
});
