import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { crc32 } from 'node:zlib';
import { DvbDiagnostic } from '../src/dvb/diagnostic.js';
import { DcCorrectedSource } from '../src/iq-correction.js';

test('DVB-Diagnose kopiert die Rohwerte vor der DC-Korrektur nur waehrend der Aufnahme',async()=>{
    let recording=false;
    const source=new DcCorrectedSource({
        setSampleRate:async n=>n, setCenterFrequency:async n=>n,
        readSamples:async()=>({frequency:474e6,I:Float32Array.of(1,1),Q:Float32Array.of(-1,-1)})
    },()=>0,()=>recording);
    await source.setSampleRate(8000000);
    await source.setCenterFrequency(474e6);
    assert.equal((await source.readSamples()).rawIq,undefined);
    recording=true;
    const block=await source.readSamples();
    assert.deepEqual(Array.from(block.rawIq.I),[1,1]);
    assert.deepEqual(Array.from(block.rawIq.Q),[-1,-1]);
    assert.ok(block.rawIq.meanI>0 && block.I[0]<1 && block.Q[0]>-1);
});

test('DVB-ZIP hat gueltige Verzeichniseintraege, CRC32 und abwechselnde I/Q-Werte in Little Endian',async()=>{
    let blob;
    const self={postMessage:value=>blob=value};
    runInNewContext(readFileSync(new URL('../src/dvb/diagnostic-worker.js',import.meta.url),'utf8'),{self,Blob,TextEncoder});
    const send=data=>self.onmessage({data});
    send({ I:[1,2], Q:[-1,-2], count:2 });
    send({ I:[0.5,4], Q:[0.25,-4], count:1 });
    send({decoder:{samples:3},statistics:{packets:0}});
    const bytes=Buffer.from(await blob.arrayBuffer());
    const end=bytes.length-22;
    assert.equal(bytes.readUInt32LE(end),0x06054b50);
    assert.equal(bytes.readUInt16LE(end+10),3);
    let at=bytes.readUInt32LE(end+16);
    const files={};
    for (let i=0;i<3;i++) {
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
    assert.deepEqual(Array.from({length:6},(_,i)=>files['recording.cf32'].readFloatLE(i*4)),[1,-1,2,-2,0.5,0.25]);
    assert.deepEqual(JSON.parse(files['decoder.json']),{samples:3});
    assert.deepEqual(JSON.parse(files['statistics.json']),{packets:0});
});

test('DVB-Diagnose sichert auch bei blockiertem Decoder alle Rohdaten und markiert die Statistik als unvollstaendig',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const messages=[], worker={postMessage:m=>messages.push(m),terminate(){}};
    const diagnosis=new DvbDiagnostic({hz:474e6,worker,state:()=>({lock:null}),rf:{postMessage(){}},progress(){},finish(){}});
    const I={length:16000001};
    assert.equal(diagnosis.capture({rawIq:{I,Q:I}},8000000,true),16000000);
    diagnosis.endInput();
    t.mock.timers.tick(4001);
    assert.equal(messages[0].count,16000000);
    assert.equal(messages[1].statistics.discardedSamples,16000000);
    assert.equal(messages[1].statistics.decoderComplete,false);
    diagnosis.stop();
});
