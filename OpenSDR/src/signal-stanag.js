// Copyright (c) 2026 Ulrich Thiess. MIT (siehe LICENSE-MIT.txt).
import { measureTracks } from './signal-analysis.js';

// STANAG 4285, Anhang A. 80 BPSK-Synchronzeichen, danach vier
// Datenbloecke zu 32 Symbolen mit drei bekannten 8-PSK-Referenzbloecken.
const baud = 2400, frame = 256, preamble = 80, minFrames = 5;
const sync = new Int8Array(preamble-1);
for (let i=0, state=0b11010;i<sync.length;i++) {
    // x^5 + x^2 + 1, niederwertigstes Bit zuerst. Nur Phasenspruenge vergleichen.
    const next = (state>>1) | (((state^(state>>2))&1)<<4);
    sync[i] = (state^next)&1 ? -1 : 1;
    state = next;
}
// Phasen der drei festen Referenzfolgen in Schritten von 45 Grad.
const probes = ['3455270134010014','1135413003415031','2500542715370074'].map((phases,k) =>
    Array.from(phases.slice(1),(value,i)=>{
        const angle = (value-phases[i])*Math.PI/4;
        return {offset:2*(112+48*k+i),r:Math.cos(angle),j:Math.sin(angle)};
    }));

// Auf die Traegermitte mischen und ueber jeweils ein Symbol integrieren.
// Zwei Zeitlagen pro Symbol, auch bei gebrochenem Kiwi-Takt. Die normierte
// Phasendifferenz beseitigt die unbekannte Anfangsphase und begrenzt Impulse.
function differences(I,Q,rate,hz) {
    const step = rate/(2*baud), angle = -2*Math.PI*hz/rate;
    const c = Math.cos(angle), s = Math.sin(angle);
    const length = Math.floor(I.length/step);
    const real = new Float32Array(length), imag = new Float32Array(length);
    let x = 1, y = 0, pos = 0, prevR = 0, prevJ = 0;
    for (let i=0;i<length;i++) {
        const end = Math.round((i+1)*step);
        let r = 0, j = 0;
        for (;pos<end;pos++) {
            const q = Q ? Q[pos] : 0;
            r += I[pos]*x-q*y;
            j += I[pos]*y+q*x;
            const next = x*c-y*s;
            y = x*s+y*c;
            x = next;
        }
        real[i] = r+prevR;
        imag[i] = j+prevJ;
        prevR = r;
        prevJ = j;
    }
    for (let i=0;i<length-2;i++) {
        const a = real[i], b = imag[i], r = real[i+2], j = imag[i+2];
        const power = a*a+b*b+r*r+j*j;
        real[i] = power ? 2*(a*r+b*j)/power : 0;
        imag[i] = power ? 2*(a*j-b*r)/power : 0;
    }
    return {real,imag};
}

// Die Restverstimmung dreht alle Phasendifferenzen um denselben Winkel.
// Die Praeambel liefert ihn. Alle drei Bloecke muessen bei gleicher
// Seitenbandlage passen, auch bei spektral gespiegeltem Empfang.
function matchProbes(real,imag,start,x,y) {
    let normal = 0, mirror = 0, minNormal = 1, minMirror = 1;
    for (const probe of probes) {
        let a = 0, b = 0;
        for (const {offset,r,j} of probe) {
            const u = real[start+offset], v = imag[start+offset];
            a += r*(u*x+v*y);
            b += j*(v*x-u*y);
        }
        const forward = (a+b)/probe.length, reverse = (a-b)/probe.length;
        normal += forward;
        mirror += reverse;
        minNormal = Math.min(minNormal,forward);
        minMirror = Math.min(minMirror,reverse);
    }
    // Mindestkorrelation pro Block sowie ueber alle Referenzzeichen.
    return (minNormal>.1 && normal>.3*probes.length) || (minMirror>.1 && mirror>.3*probes.length);
}

function countFrames({real,imag}) {
    const period = 2*frame;
    const runs = new Uint16Array(period), hits = new Uint16Array(period);
    let best = 0;
    // Index 1 integriert die ersten beiden Halbsymbole.
    for (let start=1;start+period-1<=real.length;start++) {
        let r = 0, j = 0;
        for (let i=0;i<sync.length;i++) {
            r += sync[i]*real[start+2*i];
            j += sync[i]*imag[start+2*i];
        }
        const phase = start%period, strength = Math.sqrt(r*r+j*j);
        if (strength < .35*sync.length || !matchProbes(real,imag,start,r/strength,j/strength)) {
            runs[phase] = 0;
            continue;
        }
        // Erst nach mehreren aufeinanderfolgenden Treffern im gleichen
        // Zeitraster zaehlen. Keine Doppelzaehlung benachbarter Zeitlagen.
        if (++runs[phase] === minFrames) hits[phase] += minFrames;
        else if (runs[phase] > minFrames) hits[phase]++;
        best = Math.max(best,hits[phase]);
    }
    return best;
}

export function analyzeStanag4285(I,rate,Q=null) {
    if (!(rate>=7200 && rate<=192000) || I.length<minFrames*frame*rate/baud) return null;
    // Bei I/Q kann das Signal auch im unteren Seitenband oder auf der
    // eingestellten Frequenz liegen. Keine Abfrage der Senderliste.
    for (const hz of Q ? [1800,-1800,0] : [1800]) {
        const matchedFrames = countFrames(differences(I,Q,rate,hz));
        if (matchedFrames) return {
            input:Q ? 'iq.wav' : 'audio.wav',format:'STANAG 4285',modulation:'PSK',baud,
            frameSymbols:frame,frameMs:1000*frame/baud,preambleSymbols:preamble,
            probeBlocks:probes.length,probeSymbols:16,matchedFrames
        };
    }
    return null;
}

export const measureStanag4285 = recording=>measureTracks(recording,analyzeStanag4285);
