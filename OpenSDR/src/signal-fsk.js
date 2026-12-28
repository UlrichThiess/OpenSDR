// Copyright (c) 2026 Ulrich Thiess. MIT (siehe LICENSE-MIT.txt).
import { FFT } from '@jtarrio/signals/dsp/fft.js';

const tau = 2*Math.PI;

// Erst zwei getrennte Spektralbereiche suchen. Die beiden staerksten
// FFT-Linien koennen zum selben, durch die Tastung verbreiterten Ton gehoeren.
function tonePair(I,Q,rate) {
    const size = 2**Math.round(Math.log2(rate/12)), bin = rate/size;
    const fft = FFT.ofLength(size);
    const window = Float32Array.from({length:size},(_,i)=>.5-.5*Math.cos(tau*i/size));
    const real = new Float32Array(size), imag = new Float32Array(size);
    const limit = Math.min(size/2-1,Math.floor(5000/bin));
    const first = Q ? -limit : Math.ceil(70/bin);
    const power = new Float64Array(limit-first+1);
    const frames = Math.min(128,Math.floor(I.length/size));
    for (let frame=0;frame<frames;frame++) {
        const pos = Math.round(frame*(I.length-size)/(frames-1));
        for (let i=0;i<size;i++) {
            real[i] = I[pos+i]*window[i];
            if (Q) imag[i] = Q[pos+i]*window[i];
        }
        const [r,j] = fft.transform(real,imag);
        for (let i=0;i<power.length;i++) {
            const k = (size+first+i)%size;
            power[i] += r[k]**2+j[k]**2;
        }
    }
    const p = power.map((v,i)=>2*v+(power[i-1]||0)+(power[i+1]||0));
    const peaks = [];
    for (let i=1;i<p.length-1;i++) {
        if (p[i]>p[i-1] && p[i]>=p[i+1]) peaks.push(i);
    }
    peaks.sort((a,b)=>p[b]-p[a]);
    for (const other of peaks.slice(1)) {
        if (p[other] < p[peaks[0]]*.07) break;
        const lo = Math.min(peaks[0],other), hi = Math.max(peaks[0],other);
        const shift = (hi-lo)*bin;
        if (shift<40 || shift>1500 || Math.min(...p.subarray(lo,hi))>.65*p[other]) continue;
        return [lo,hi].map(i=>(first+i)*bin);
    }
    return null;
}

// Auf den jeweiligen Ton mischen. Zwei gleitende Mittelwerte unterdruecken
// den anderen Ton (erste Nullstelle beim gemessenen Abstand).
function channel(I,Q,rate,hz,width,step) {
    const c = Math.cos(tau*hz/rate), s = Math.sin(tau*hz/rate);
    const x = new Float64Array(width), y = new Float64Array(width);
    const u = new Float64Array(width), v = new Float64Array(width);
    const real = new Float32Array(Math.ceil(I.length/step)), imag = new Float32Array(real.length);
    let cos = 1, sin = 0, a = 0, b = 0, r = 0, j = 0;
    for (let i=0;i<I.length;i++) {
        const k = i%width, q = Q ? Q[i] : 0;
        const re = I[i]*cos+q*sin, im = q*cos-I[i]*sin;
        a += re-x[k]; b += im-y[k];
        x[k] = re; y[k] = im;
        r += a-u[k]; j += b-v[k];
        u[k] = a; v[k] = b;
        if (i%step===0) { real[i/step] = r; imag[i/step] = j; }
        const next = cos*c-sin*s;
        sin = cos*s+sin*c;
        cos = next;
    }
    return {real,imag,hz};
}

function transitions(low,high,skip) {
    const power = (tone,i)=>tone.real[i]**2+tone.imag[i]**2;
    const edges = [];
    let last = 0, state = 0, crossing = 0, lowCount = 0, highCount = 0;
    for (let i=skip;i<low.real.length;i++) {
        const a = power(low,i), b = power(high,i);
        const diff = (b-a)/(a+b || 1);
        if (diff<-.8) lowCount++;
        if (diff>.8) highCount++;
        if ((diff>0)!==(last>0)) crossing = i-diff/(diff-last);
        last = diff;
        if (Math.abs(diff)<.5 || state===Math.sign(diff)) continue;
        state = Math.sign(diff);
        edges.push({sample:crossing,tone:state>0 ? high : low});
    }
    const n = low.real.length-skip;
    if (Math.min(lowCount,highCount)<.05*n || lowCount+highCount<.45*n) return [];
    return edges.slice(1);
}

// Flanken bilden ein Impulsraster. Bei 1,5 Stoppbits erscheint der Takt
// auch mit doppelter Frequenz. Die Laengen einzelner Zeichenfolgen
// unterscheiden den Symboltakt von Oberwellen und rein periodischen Toenen.
function clockRate(edges,rate,shift) {
    if (edges.length<24) return null;
    const span = edges.at(-1).sample-edges[0].sample;
    const maxHz = Math.min(2.6*shift,1600);
    const fft = FFT.ofLength(Math.ceil(span/rate*maxHz*8)+4);
    const pulses = new Float32Array(fft.length);
    const scale = (fft.length-2)/span;
    for (const {sample} of edges) {
        const pos = (sample-edges[0].sample)*scale;
        const i = Math.floor(pos);
        pulses[i] += i+1-pos;
        pulses[i+1] += pos-i;
    }
    const [r,j] = fft.transform(pulses);
    const bin = rate*scale/fft.length;
    const peak = i=>r[i]**2+j[i]**2;
    const peaks = [];
    for (let i=Math.max(1,Math.ceil(19/bin));i*bin<=maxHz;i++) {
        if (peak(i)>.2*peak(0) && peak(i)>peak(i-1) && peak(i)>=peak(i+1)) peaks.push(i);
    }
    peaks.sort((a,b)=>peak(b)-peak(a));
    for (const i of peaks.slice(0,6)) {
        // Komplexe Dreipunkt-Interpolation des Peaks (Jacobsen).
        const x = 2*r[i]-r[i-1]-r[i+1], y = 2*j[i]-j[i-1]-j[i+1];
        const offset = ((r[i-1]-r[i+1])*x+(j[i-1]-j[i+1])*y)/(x*x+y*y);
        for (const divider of [1,2]) {
            const baud = (i+offset)*bin/divider;
            if (baud<19 || baud>1.3*shift || baud>1000) continue;
            let single = 0, longer = 0, short = 0;
            for (let k=1;k<edges.length;k++) {
                const symbols = (edges[k].sample-edges[k-1].sample)*baud/rate;
                if (symbols<.65) short++;
                else if (Math.abs(symbols-1)<.25) single++;
                else if (symbols>1.3 && symbols<8.25) longer++;
            }
            if (short<edges.length*.08 && single>edges.length*.18 && longer>edges.length*.12) return baud;
        }
    }
    return null;
}

// Phasendrehung innerhalb stabiler Abschnitte messen. Der Median der
// einzelnen Messungen ist weitgehend unempfindlich gegen kurze Stoerungen.
function toneFrequency(tone,edges,rate,width) {
    const {real,imag,hz} = tone;
    const measured = [];
    for (let k=1;k<edges.length;k++) {
        if (edges[k-1].tone!==tone) continue;
        const start = Math.ceil(edges[k-1].sample)+2*width;
        const end = Math.floor(edges[k].sample)-2*width;
        if (end-start<width) continue;
        let r = 0, j = 0;
        for (let i=start+width;i<=end;i++) {
            r += real[i]*real[i-width]+imag[i]*imag[i-width];
            j += imag[i]*real[i-width]-real[i]*imag[i-width];
        }
        if (r>0) measured.push(hz+Math.atan2(j,r)*rate/(tau*width));
    }
    if (measured.length<3) return null;
    measured.sort((a,b)=>a-b);
    return measured[Math.floor(measured.length/2)];
}

export function analyzeFsk(I,rate,Q=null) {
    if (!(rate>=4000 && rate<=192000) || I.length<rate) return null;
    const pair = tonePair(I,Q,rate);
    if (!pair) return null;
    const shift = pair[1]-pair[0];
    const step = Math.max(1,Math.floor(rate/12000));
    const width = Math.round(rate/shift);
    const [low,high] = pair.map(hz=>channel(I,Q,rate,hz,width,step));
    const samples = Math.round(width/step);
    const edges = transitions(low,high,2*samples);
    const baud = clockRate(edges,rate/step,shift);
    if (!baud) return null;
    const lo = toneFrequency(low,edges,rate/step,samples);
    const hi = toneFrequency(high,edges,rate/step,samples);
    if (lo===null || hi===null || Math.abs(hi-lo-shift)>.25*shift) return null;
    const tenth = hz=>Math.round(hz*10)/10;
    const tonesHz = [tenth(lo),tenth(hi)];
    return {input:Q ? 'iq.wav' : 'audio.wav',baud:Math.round(baud*100)/100,
        shiftHz:tenth(tonesHz[1]-tonesHz[0]),tonesHz};
}

// Luecken veraendern die Taktphase. Nur den laengsten zusammenhaengenden
// Teil der Aufnahme auswerten, ohne Daten in der ZIP-Datei zu kuerzen.
export function measureFsk({plan,config,I,Q,count,audio,audioCount,gaps}) {
    if (plan.digital) return null;
    try {
        let start = 0, end = 0, last = 0;
        for (const pos of [...gaps,count]) {
            if (pos-last>end-start) { start = last; end = pos; }
            last = pos;
        }
        if (audioCount) {
            const ratio = config.audioHz/plan.rate;
            const part = audio.subarray(Math.round(start*ratio),gaps.length ? Math.round(end*ratio) : audioCount);
            const result = analyzeFsk(part,config.audioHz);
            if (result) return result;
        }
        return analyzeFsk(I.subarray(start,end),plan.rate,Q?.subarray(start,end));
    } catch (error) {
        // Optionale Messung darf den Download nicht verhindern.
        console.warn('OpenSDR FSK',error);
        return null;
    }
}
