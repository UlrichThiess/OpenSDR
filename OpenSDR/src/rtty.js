import { RttyMeter } from './rtty-meter.js';
import { RttyScope } from './rtty-scope.js';

// RTTY auf der HF-Mitte abstimmen, beide Toene relativ zum selben BFO.
export const rttyTone = 600;
export const rttyProfiles = [
    { baud:50, shiftHz:85, bandwidthHz:250 },
    { baud:500/11, shiftHz:170, bandwidthHz:500 },
    { baud:50, shiftHz:170, bandwidthHz:500 },
    { baud:75, shiftHz:170, bandwidthHz:500 },
    { baud:50, shiftHz:450, bandwidthHz:1000 }
];
const pinneberg = new Map([
    [147300,'DDH47',20000], [11039000,'DDH9',10000], [14467300,'DDH8',1000]
].map(([frequencyHz,call,powerWatts]) => [frequencyHz, Object.freeze({ frequencyHz, call, powerWatts, format:'RTTY', emission:'F1B',
    ...rttyProfiles[frequencyHz === 147300 ? 0 : 4] })]));
export const dwdSignal = hz => pinneberg.get(hz);
export const rttyProfile = hz => dwdSignal(hz) || rttyProfiles[1];
export const rttyTones = ({shiftHz}) => [rttyTone - shiftHz/2, rttyTone + shiftHz/2];

// Die Profilwahl erkennt bekannte Sendermitten auch beim Einstieg neben dem Traeger.
// Die exakte Zuordnung in Senderliste und Signalanalyse bleibt davon getrennt.
export const rttyMargin = profile => (profile.bandwidthHz-profile.shiftHz)/2;
export function rttyCenter(hz,profile,previous = hz) {
    const margin = profile ? rttyMargin(profile) : Infinity;
    for (const station of pinneberg.values()) {
        if (Math.abs(hz-station.frequencyHz) <= Math.min(margin,rttyMargin(station))) return station.frequencyHz;
    }
    return Math.abs(hz-previous) <= margin ? previous : hz;
}

// ITA2, erstes Nutzbit ist das niederwertigste Bit. WRU, Klingel und NUL
// erzeugen keinen Text. Ein Fernschreiber sendet oft CR CR LF.
const letters = '\0E\nA SIU\rDRJNFCKTZLWHYPQOBG\0MXV\0';
const figures = [ '', '3', '\n', '-', ' ', "'", '8', '7', '\r', '', '4', '', ',', '!', ':', '(',
    '5', '+', ')', '2', '£', '6', '0', '1', '9', '?', '&', '', '.', '/', '=', '' ];
export class Ita2 {
    constructor() { this.figures = this.cr = false; }
    read(code) {
        if (code === 31 || code === 27) { this.figures = code === 27; return ''; }
        if (code === 8) { this.cr = true; return ''; }
        const char = (this.figures ? figures : letters)[code];
        if (!char || char === '\0') return '';
        const prefix = this.cr && char !== '\n' ? '\n' : '';
        this.cr = false;
        return prefix + char;
    }
}

// Laufende Korrelation mit beiden Tonfrequenzen ueber knapp ein Bit.
// Der Oszillator und das Fenster laufen unabhaengig von der Paketgroesse.
class Tone {
    constructor(hz,rate,length) {
        const angle = 2*Math.PI*hz/rate;
        this.c = Math.cos(angle); this.s = Math.sin(angle);
        this.x = 1; this.y = this.re = this.im = 0;
        this.i = new Float64Array(length);
        this.q = new Float64Array(length);
    }
    feed(sample,pos) {
        const {x,y,c,s} = this, i = sample*x, q = sample*y;
        this.re += i-this.i[pos]; this.im += q-this.q[pos];
        this.i[pos] = i; this.q[pos] = q;
        this.x = x*c-y*s; this.y = x*s+y*c;
    }
    power() { return this.re*this.re + this.im*this.im; }
}

const ticks = 16;
export class RttyDecoder {
    constructor(rate,profile,polarity = 'auto') {
        if (!Number.isFinite(rate) || rate < 4000 || rate > 384000) throw Error('RTTY sample rate');
        const samples = rate/profile.baud, length = Math.round(samples*.94);
        [this.low,this.high] = rttyTones(profile).map(hz => new Tone(hz,rate,length));
        this.step = ticks/samples;
        this.rate = rate;
        this.baud = profile.baud;
        this.meter = new RttyMeter(rate,length,profile,rttyTone);
        this.tracking = null;
        this.scope = new RttyScope(profile.baud,ticks);
        this.energy = new Float64Array(length);
        this.sum = this.pos = this.phase = this.time = this.lock = 0;
        this.last = -Infinity;
        this.confidence = 0;
        this.history = new Float32Array(ticks*10);
        this.polarity = polarity === 'auto' ? 0 : polarity === 'normal' ? 1 : -1;
        this.candidates = new Map();
        this.ita = new Ita2();
    }
    // Nach einer ausgebliebenen Zeichenfolge bis zum Verlust der
    // Synchronisation abfallen. Kein Mass fuer die Zeichenfehlerrate.
    get quality() {
        if (!this.lock) return 0;
        const age = (this.time-this.last)/ticks;
        return Math.round(100*this.confidence*Math.max(0,Math.min(1,(60-age)/50)));
    }
    // Versetzte Tonpaare, z.B. ein auf Mark gemeldeter DX-Spot. Nur die
    // Zeichenauswertung nachfuehren. Die Abstimmhilfe behaelt ihren Bezug.
    track() {
        const {low,high} = this.meter;
        if (!low || !high) {
            if (!low && !high) this.tracking = null;
            return;
        }
        // Bei kleinen Abweichungen reichen die festen Korrelatoren aus.
        // Hysterese verhindert wiederholtes Einschwingen bei leichtem Fading.
        if (this.tracking && Math.max(Math.abs(this.tracking.low-low),Math.abs(this.tracking.high-high))<8) return;
        if (Math.abs(this.meter.midpoint-rttyTone)<this.baud*.45) {
            this.tracking = null;
            return;
        }
        const tones = [low,high].map(hz=>new Tone(hz,this.rate,this.energy.length));
        this.tracking = {low,high,tones};
    }
    push(samples) {
        let text = '';
        for (let n=0;n<samples.length;n++) {
            const v = Number.isFinite(samples[n]) ? samples[n] : 0;
            this.meter.pcm[this.pos] = v;
            this.low.feed(v,this.pos);
            this.high.feed(v,this.pos);
            const tracked = this.tracking?.tones;
            if (tracked) {
                tracked[0].feed(v,this.pos);
                tracked[1].feed(v,this.pos);
            }
            this.sum += v*v-this.energy[this.pos];
            this.energy[this.pos] = v*v;
            if (++this.pos === this.energy.length) this.pos = 0;
            this.phase += this.step;
            if (this.phase < 1) continue;
            this.phase -= 1;
            const denom = this.sum*this.energy.length;
            const value = denom > 1e-12 ? 2*(this.high.power()-this.low.power())/denom : 0;
            this.scope.sample(value>0 ? this.high : this.low,value);
            const symbol = tracked && denom>1e-12 ? 2*(tracked[1].power()-tracked[0].power())/denom : value;
            text += this.scan(symbol);
            if (this.time%(ticks/4)===0 && this.meter.measure(this.pos)) this.track();
        }
        return text;
    }
    scan(value) {
        const h = this.history, now = ++this.time;
        h[now%h.length] = value;
        if (this.lock && now-this.last > ticks*60) {
            this.lock = 0;
            this.ita = new Ita2();
            this.candidates.clear();
        }
        // Die Startflanke liegt sieben Bitzeiten hinter der aktuellen Probe.
        // Am Ende der Stoppzeit sind alle fuenf Datenbits im Ringpuffer.
        if (now < ticks*7) return '';
        const at = delta => h[(now + h.length - ticks*7 + delta)%h.length];
        const sign = at(0) >= 0 ? 1 : -1;
        if (sign*at(1) >= 0 || (this.polarity && sign !== this.polarity)) return '';
        const bit = i => sign*at(i*ticks+8);
        if (bit(-1)<.23 || bit(0)>-.28 || bit(6)<.28 || sign*value<.15) return '';
        let code = 0, quality = 0;
        for (let i=0;i<5;i++) {
            const v = bit(i+1);
            if (v>0) code |= 1<<i;
            quality += Math.abs(v);
        }
        if (quality<1.8) return '';
        // Auch nach der Synchronisation beide Lagen verfolgen. So kann
        // eine zufaellige Folge im Datenfeld die Polaritaet nicht festhalten.
        const prev = this.candidates.get(sign);
        const distance = (now-(prev?.time ?? -Infinity))/ticks;
        if (distance < 7.15) return '';
        const run = distance < 8.3 ? prev.run + 1 : 1;
        this.candidates.set(sign,{time:now,code,run,prior:prev?.code});
        // Mittlere normierte Energiedifferenz der beiden Toene in den
        // fuenf Datenbitmitten. Nur akzeptierte Zeichen tragen bei.
        const confidence = Math.min(1,quality/5);
        if (sign !== this.lock) {
            if (run < 3 || (this.lock && now-this.last < ticks*15)) return '';
            this.lock = sign;
            this.confidence = confidence;
            this.last = now;
            this.ita = new Ita2();
            return this.ita.read(prev.prior)+this.ita.read(prev.code)+this.ita.read(code);
        }
        this.confidence += (confidence-this.confidence)*.2;
        this.last = now;
        return this.ita.read(code);
    }
}
