import { DrmDemo } from './drm/demo.js';
import { DmrDemo } from './dmr/demo.js';
import { StanagDemo } from './stanag/demo.js';
import { HfdlDemo } from './hfdl/demo.js';
import { AprsDemo } from './aprs/demo.js';
import { NavtexDemo } from './navtex/demo.js';
import { AisDemo } from './ais/demo.js';
import { AdsbDemo } from './adsb/demo.js';
import { DgnssDemo } from './dgnss/demo.js';
import { Dcf77Demo } from './dcf77/demo.js';
import { dcfFrequency } from './dcf77/decoder.js';
import { WfaxDemo } from './wfax/demo.js';
import { SstvDemo } from './sstv/demo.js';
import { ftProtocols, ftWindows, isFtMode } from './ft8/modes.js';
import { channels } from './dvb/channels.js';
import { DabDemo } from './dab.js';
import { t } from './i18n.js';
import { makeRdsBlock } from './rds.js';

// Derselbe mit dem Test-Transportstrom modulierte 16K-Rahmen wie im
// DVB-T2-Decodertest. Vite bettet ihn in die lokale Browserdatei ein.
async function loadDvbSignal() {
    const response = await fetch(new URL('../test/fixtures/dvbt2-16k.iq8', import.meta.url));
    if (!response.ok) throw Error('DVB-T2 I/Q: ' + response.status);
    return new Int8Array(await response.arrayBuffer());
}

function dvbSignal(bytes) {
    if (!bytes.length || bytes.length % 2) throw Error('DVB-T2 I/Q');
    const I = new Float32Array(bytes.length / 2), Q = new Float32Array(I.length);
    for (let i = 0; i < I.length; i++) {
        I[i] = bytes[2*i] / 128;
        Q[i] = bytes[2*i+1] / 128;
    }
    return { I, Q };
}

// FT4/FT8-Pruefvektoren (ft8_lib). Das Testsignal durchlaeuft USB, Audiofilter
// und Decoder. Die Ausgabe wird nicht aus dem Klartext vorgegeben.
const ft4Symbols = '001321033112330313112221020001330210230103123330103232220003001013123101122302032100222322333203212132010';
const ft4Reply = '001321002230213332312221001302221210233330111031013323021003012120123101222102222312330022011032103232010';
const ft8Symbols = '3140652000000001045311305210550524023140652445424273522042074672115065323140652';

// RYRYRY OPENSDR TEST 12345. Halbbit-Raster fuer 1,5 Stoppbits.
// Auch das Testsignal durchlaeuft den gesamten analogen Empfangsweg.
const testBits = [31,10,21,10,21,10,21,4,24,22,1,12,5,9,10,4,16,1,5,16,4,27,23,19,1,10,16,31,8,2]
    .flatMap(code=>[0,0,...Array.from({length:10},(_,i)=>(code>>(i>>1))&1),1,1,1]);

// Kuenstlicher UKW-Sender auf 99,5 MHz mit 440-Hz-Ton und RDS TESTFM.
export class DemoSource {
    constructor(getMode = () => 'WBFM', loadSignal = loadDvbSignal) {
        this.loadSignal = loadSignal;
        this.dvbOffset = 0;
        this.rttyTime = 0;
        this.ftTime = 0;
        this.ftPhase = {FT4:0,FT8:0};
        this.ftSignals = ftProtocols;
        this.getMode = getMode; this.dabDemo = new DabDemo();
        this.rate = 1024000;
        this.frequency = 99500000;
        this.phase = 0;
        this.audioPhase = 0;
        this.carrierPhase = 0;
        this.bitPhase = 0;
        this.bitIndex = 0;
        this.encoded = 0;
        this.seed = 123456789;
        this.closed = false;
        this.nextAt = 0;
        this.bits = [];
        const name = 'TESTFM  ';
        for (let segment = 0; segment < 4; segment++) {
            const pair = (name.charCodeAt(segment * 2) << 8) | name.charCodeAt(segment * 2 + 1);
            for (const word of [makeRdsBlock(0x1234, 'A'), makeRdsBlock(segment, 'B'), makeRdsBlock(0, 'C'), makeRdsBlock(pair, 'D')]) {
                for (let bit = 25; bit >= 0; bit--) this.bits.push((word >>> bit) & 1);
            }
        }
        this.encoded ^= this.bits[0];
    }

    async setSampleRate(rate) { this.rate = rate; return rate; }
    async setCenterFrequency(frequency) {
        if (frequency !== this.frequency) this.drm = this.dmr = this.stanag = this.hfdl = this.aprs = this.navtex = this.ais = this.wfax = this.sstv = this.dcf77 = this.dgnss = null;
        this.frequency = frequency;
        // An bekannten Einstiegen das zugehoerige Testsignal, sonst beide.
        const modes = ftWindows.filter(w => w.hz === frequency).map(w => w.mode);
        this.ftSignals = modes.length ? modes : ftProtocols;
        return frequency;
    }
    async setParameter(name, value) { return value; }
    async startReceiving() { this.drm = this.dmr = this.stanag = this.hfdl = this.aprs = this.navtex = this.ais = this.wfax = this.sstv = this.dcf77 = this.dgnss = null; this.closed = false; this.nextAt = performance.now(); }
    async close() { this.closed = true; this.dabDemo.close(); }

    async readSamples(length) {
        if (this.closed) throw new Error(t('Testsignal beendet'));
        this.nextAt = Math.max(performance.now() - (this.getMode() === 'DAB' ? 250 : 0), this.nextAt) + length / this.rate * 1000;
        await new Promise((resolve) => setTimeout(resolve, Math.max(0, this.nextAt - performance.now())));
        if (this.closed) throw new Error(t('Testsignal beendet'));
        if (this.getMode() === 'DAB') return this.dabDemo.read(length, this.frequency);
        const I = new Float32Array(length);
        const Q = new Float32Array(length);
        if (this.getMode() === 'DVB') {
            const frequency = this.frequency;
            if (frequency === channels[0].hz) {
                this.dvbSignal ??= this.loadSignal().then(dvbSignal);
                const signal = await this.dvbSignal;
                if (this.closed) throw new Error(t('Testsignal beendet'));
                for (let pos = 0; pos < length;) {
                    const start = this.dvbOffset;
                    const end = Math.min(signal.I.length, start + length - pos);
                    I.set(signal.I.subarray(start, end), pos);
                    Q.set(signal.Q.subarray(start, end), pos);
                    this.dvbOffset = end % signal.I.length;
                    pos += end - start;
                }
            }
            return { I, Q, frequency };
        }
        const mode = this.getMode();
        if (mode === 'AIS') {
            this.ais ??= new AisDemo();
            if (this.frequency === 162e6 && this.rate === 2400000) this.ais.read(I,Q);
            return { I,Q,frequency:this.frequency };
        }
        this.ais = null;
        if (mode === 'ADS-B') {
            if (this.adsb?.rate!==this.rate || this.adsb.hz!==this.frequency) this.adsb=new AdsbDemo(this.rate,this.frequency);
            this.adsb.read(I,Q);
            return { I,Q,frequency:this.frequency };
        }
        this.adsb=null;
        if (mode === 'DRM') {
            this.drm ??= new DrmDemo();
            this.drm.read(I,Q,this.rate);
            return { I,Q,frequency:this.frequency };
        }
        this.drm=null;
        if (mode === 'DMR') {
            this.dmr ??= new DmrDemo();
            this.dmr.read(I,Q,this.rate);
            return { I,Q,frequency:this.frequency };
        }
        this.dmr=null;
        if (mode === 'STANAG') {
            this.stanag ??= new StanagDemo(this.frequency);
            this.stanag.read(I,Q,this.rate);
            return { I,Q,frequency:this.frequency };
        }
        this.stanag = null;
        if (mode === 'HFDL') {
            this.hfdl ??= new HfdlDemo();
            this.hfdl.read(I,Q,this.rate);
            return { I,Q,frequency:this.frequency };
        }
        this.hfdl = null;
        if (mode === 'APRS') {
            this.aprs ??= new AprsDemo(this.frequency);
            this.aprs.read(I,Q,this.rate);
            return { I,Q,frequency:this.frequency };
        }
        this.aprs = null;
        if (mode === 'NAVTEX') {
            this.navtex ??= new NavtexDemo();
            this.navtex.read(I,Q,this.rate);
            return { I,Q,frequency:this.frequency };
        }
        this.navtex = null;
        if (mode === 'DGNSS') {
            this.dgnss ??= new DgnssDemo();
            this.dgnss.read(I,Q,this.rate,this.frequency);
            return { I,Q,frequency:this.frequency };
        }
        this.dgnss = null;
        if (mode === 'DCF77' && this.frequency === dcfFrequency) {
            this.dcf77 ??= new Dcf77Demo();
            this.dcf77.read(I,this.rate);
            return { I,Q,frequency:this.frequency };
        }
        this.dcf77 = null;
        if (mode === 'WFAX') {
            if (this.frequency === 7878100) {
                this.wfax ??= new WfaxDemo();
                this.wfax.read(I,Q,this.rate);
            }
            return { I,Q,frequency:this.frequency };
        }
        this.wfax = null;
        if (mode === 'SSTV') {
            if (this.frequency === 14230000) {
                this.sstv ??= new SstvDemo();
                this.sstv.read(I,Q,this.rate);
            }
            return { I,Q,frequency:this.frequency };
        }
        this.sstv = null;
        if (isFtMode(mode)) {
            const dual = this.ftSignals.length > 1;
            for (const kind of this.ftSignals) {
                const ft4 = kind === 'FT4';
                const offset = dual ? (ft4 ? 750 : 1800) : 1250;
                if (Math.abs(offset) >= this.rate*.45) continue;
                const tones = ft4 ? (dual ? ft4Reply : ft4Symbols) : ft8Symbols;
                const symbol = (ft4 ? .048 : .16)*this.rate;
                const period = (ft4 ? 7.5 : 15)*this.rate;
                let phase = this.ftPhase[kind];
                for (let n = 0; n < length; n++) {
                    const index = Math.floor(((this.ftTime+n)%period-.5*this.rate)/symbol);
                    if (index < 0 || index >= tones.length) continue;
                    const hz = offset + Number(tones[index])*this.rate/symbol;
                    phase = (phase + 2*Math.PI*hz/this.rate) % (2*Math.PI);
                    I[n] += .3*Math.cos(phase);
                    Q[n] += .3*Math.sin(phase);
                }
                this.ftPhase[kind] = phase;
            }
            this.ftTime = (this.ftTime+length) % (15*this.rate);
            return { I,Q,frequency:this.frequency };
        }
        if (this.getMode() === 'RTTY') {
            const offset = 147300-this.frequency;
            if (Math.abs(offset)<this.rate*.45) {
                for (let n=0;n<length;n++) {
                    const bit = testBits[Math.floor(this.rttyTime)];
                    this.phase = (this.phase+2*Math.PI*(offset+(bit ? 42.5 : -42.5))/this.rate)%(2*Math.PI);
                    this.rttyTime = (this.rttyTime+100/this.rate)%testBits.length;
                    I[n] = .5*Math.cos(this.phase); Q[n] = .5*Math.sin(this.phase);
                }
            }
            return { I,Q,frequency:this.frequency };
        }
        const offset = 99500000 - this.frequency;
        const amplitude = Math.abs(offset) < this.rate * .45 ? .7 : 0;
        const tau = 2 * Math.PI;
        const audioStep = tau * 440 / this.rate;
        const carrierStep = tau * 57000 / this.rate;
        const bitStep = 1187.5 / this.rate;
        for (let n = 0; n < length; n++) {
            const symbol = (this.encoded ? -1 : 1) * (this.bitPhase < .5 ? 1 : -1);
            const deviation = 22000 * Math.sin(this.audioPhase) + 6000 * symbol * Math.cos(this.carrierPhase);
            this.phase = (this.phase + tau * (offset + deviation) / this.rate) % tau;
            this.seed = (1664525 * this.seed + 1013904223) >>> 0;
            const noise = (this.seed / 4294967296 - .5) * .006;
            I[n] = amplitude * Math.cos(this.phase) + noise;
            Q[n] = amplitude * Math.sin(this.phase) - noise;
            this.audioPhase = (this.audioPhase + audioStep) % tau;
            this.carrierPhase = (this.carrierPhase + carrierStep) % tau;
            this.bitPhase += bitStep;
            if (this.bitPhase >= 1) {
                this.bitPhase -= 1;
                this.bitIndex = (this.bitIndex + 1) % this.bits.length;
                this.encoded ^= this.bits[this.bitIndex];
            }
        }
        return { I, Q, frequency: this.frequency };
    }
}
