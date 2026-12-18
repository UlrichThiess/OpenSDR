// Externer DVB-T/T2-Test: Float32- oder Int16-IQ, 8 MS/s, I und Q abwechselnd, little endian.
// Optional den urspruenglichen, zyklisch ausgestrahlten Transportstrom angeben.
import { createReadStream, readFileSync } from 'node:fs';
import { DvbReceiver } from '../src/dvb/terrestrial.js';
import { T2Fec } from '../src/dvb/t2-baseband.js';
import { Fec } from '../src/dvb/fec.js';
import { Transport } from '../src/dvb/transport.js';
import { Mpeg2 } from '../src/dvb/media.js';

const [, , filename, reference] = process.argv;
if (!filename) throw Error('node scripts/check-dvb-iq.mjs recording.cf32|recording.ci16 [original.ts]');
const original = reference && readFileSync(reference);
let matches = [], programs = [], packets = 0, pictures = 0, decoder, errors = 0;
const table = new Transport(rows => { programs = rows.map(r => r.label); }, (codec, data) => {
    if (codec !== 'MPEG-2') return;
    decoder ??= new Mpeg2();
    decoder.feed(data,()=>pictures++);
});
function receive(packet) {
    if (original) {
        if (!packets) for (let i=0; i<original.length; i+=188) matches.push(i);
        matches = matches.filter(i => original.subarray(i,i+188).equals(packet)).map(i => (i+188)%original.length);
        if (!matches.length) throw Error('Transportstrom weicht bei Paket '+packets+' ab');
    }
    packets++;
    table.push(packet);
}
let fec;
const rx = new DvbReceiver(block => {
    if ('rate' in block) fec=new Fec(block.rate,receive);
    if ('lock' in block) {
        console.log(block.lock);
        if (!block.lock) fec=null;
        else if (block.lock.standard==='DVB-T2') fec=new T2Fec(block.lock.config,receive);
    }
    if (block.group) fec.receive(block.group);
    if (block.soft) fec.push(block.soft);
});

const ci16 = filename.endsWith('.ci16');
const pairBytes = ci16 ? 4 : 8;
let tail = Buffer.alloc(0);
for await (const chunk of createReadStream(filename,{highWaterMark:262144})) {
    const data = tail.length ? Buffer.concat([tail,chunk]) : chunk;
    const i = new Float32Array(Math.floor(data.length/pairBytes)), q = new Float32Array(i.length);
    for (let n=0; n<i.length; n++) {
        i[n] = ci16 ? data.readInt16LE(n*4)/32768 : data.readFloatLE(n*8);
        q[n] = ci16 ? data.readInt16LE(n*4+2)/32768 : data.readFloatLE(n*8+4);
    }
    tail = data.subarray(i.length*pairBytes);
    rx.push(i,q);
    errors = Math.max(errors,fec?.errors || 0);
}
console.log({ packets, errors, programs, pictures });
if (!packets || tail.length || (original && errors)) process.exitCode = 1;
