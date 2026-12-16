// Externer DVB-T-Test: Float32-IQ, 8 MS/s, I und Q abwechselnd, little endian.
// Optional den urspruenglichen, zyklisch ausgestrahlten Transportstrom angeben.
import { createReadStream, readFileSync } from 'node:fs';
import { Terrestrial } from '../src/dvb/ofdm.js';
import { Fec } from '../src/dvb/fec.js';
import { Transport } from '../src/dvb/transport.js';
import { Mpeg2 } from '../src/dvb/media.js';

const [, , filename, reference] = process.argv;
if (!filename) throw Error('node scripts/check-dvb-iq.mjs recording.cf32 [original.ts]');
const original = reference && readFileSync(reference);
let matches = [], programs = [], packets = 0, pictures = 0, decoder, errors = 0;
const table = new Transport(rows => { programs = rows.map(r => r.label); }, (codec, data) => {
    if (codec !== 'MPEG-2') return;
    decoder ??= new Mpeg2();
    decoder.feed(data,()=>pictures++);
});
const rx = new Terrestrial(rate => new Fec(rate, packet => {
    if (original) {
        if (!packets) for (let i=0; i<original.length; i+=188) matches.push(i);
        matches = matches.filter(i => original.subarray(i,i+188).equals(packet)).map(i => (i+188)%original.length);
        if (!matches.length) throw Error('Transportstrom weicht bei Paket '+packets+' ab');
    }
    packets++;
    table.push(packet);
}), info => console.log(info));

let tail = Buffer.alloc(0);
for await (const chunk of createReadStream(filename,{highWaterMark:262144})) {
    const data = tail.length ? Buffer.concat([tail,chunk]) : chunk;
    const i = new Float32Array(Math.floor(data.length/8)), q = new Float32Array(i.length);
    for (let n=0; n<i.length; n++) {
        i[n] = data.readFloatLE(n*8);
        q[n] = data.readFloatLE(n*8+4);
    }
    tail = data.subarray(i.length*8);
    rx.push(i,q);
    errors = rx.symbols?.fec?.errors ?? errors;
}
console.log({ packets, errors, programs, pictures });
if (!packets || tail.length || (original && errors)) process.exitCode = 1;
