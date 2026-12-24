import { ToneDetector } from './demod.js';
import { sstvModes } from './modes.js';
import { scanLine } from './scan.js';

// Absolute Zeiten in Abtastwerten. Der Ringspeicher reicht auch fuer
// die vor dem Synchronimpuls liegenden Farbanteile von Scottie DX.
export class SstvDecoder {
    constructor(rate, emit) {
        this.detector = new ToneDetector(rate);
        this.ms = this.detector.rate/1000;
        this.tones = new Float32Array(Math.ceil(this.ms*1500));
        this.emit = emit;
        this.now = 0;
        this.tick = Math.round(this.ms/4);
        this.pulses = [];
    }

    push(samples) {
        this.detector.push(samples, hz => {
            this.tones[this.now++ % this.tones.length] = hz;
            if (this.now % this.tick === 0) this.check();
        });
    }

    mean(start, end) {
        const {tones} = this;
        const lo = Math.max(0,Math.round(start)), hi = Math.min(this.now,Math.round(end));
        let sum = 0, count = 0;
        for (let i=lo; i<hi; i++) {
            const hz = tones[i%tones.length];
            if (hz > 700 && hz < 2750) { sum += hz; count++; }
        }
        return count && count >= (hi-lo)*.6 ? sum/count : 0;
    }

    // Die zweite 1900-Hz-Kennung liefert den Frequenzfehler. Alle acht
    // VIS-Bits (niederwertiges Bit zuerst) samt gerader Paritaet pruefen.
    readVis({start, offset}) {
        const tone = t => this.mean(start+(t+5)*this.ms,start+(t+25)*this.ms)-offset;
        if (Math.abs(tone(0)-1200)>45 || Math.abs(tone(270)-1200)>45) return;
        let code = 0, parity = 0;
        for (let i=0; i<8; i++) {
            const hz = tone((i+1)*30), bit = hz < 1200 ? 1 : 0;
            if (Math.abs(hz-(bit ? 1100 : 1300))>50) return;
            code |= bit << i;
            parity ^= bit;
        }
        if (parity) return;
        const mode = sstvModes.find(m => m.vis === (code & 127));
        if (!mode) {
            this.frame = null;
            this.emit({type:'unknown',vis:code & 127});
            return;
        }
        const first = mode.family === 'scottie' ? 21+2*mode.scan : mode.sync;
        this.begin(mode,start+(300+first)*this.ms,offset,false);
    }

    begin(mode, anchor, offset, partial) {
        this.pulses.length = 0;
        this.frame = {mode,anchor,offset,partial,period:mode.period*this.ms,row:0,misses:0,locked:false};
        this.emit({type:'start',name:mode.name,width:mode.width,height:mode.height,
            vis:mode.vis,offset:Math.round(offset),partial});
    }

    pulse(start, end) {
        const {ms,frame,pulses} = this;
        const duration = (end-start)/ms;
        if (duration < 3.2) return;
        const hz = this.mean(Math.max(start+ms,end-7*ms),end-.6*ms);
        if (Math.abs(hz-1200)>135) return;
        if (frame) {
            // Der VIS-Stopp und der erste Synchronimpuls gehen ineinander ueber.
            const error = end-frame.anchor;
            if (Math.abs(error)>4*ms || frame.locked) return;
            if (frame.measured) {
                frame.period += .08*error;
                frame.anchor += .6*error;
            } else frame.anchor = end;
            frame.offset += .15*(hz-1200-frame.offset);
            frame.locked = frame.measured = true;
            return;
        }
        if (duration>22) return;
        // Einstieg im laufenden Bild nur bei vier passenden Impulsen,
        // ihrer Dauer und drei unabhaengig gemessenen Zeilenabstaenden.
        pulses.push({end,duration,hz});
        if (pulses.length<4) return;
        const period = (end-pulses[0].end)/3;
        const mode = sstvModes.find(m => Math.abs(period/ms-m.period)<1.6 &&
            pulses.every((p,i) => Math.abs(p.duration-m.sync)<1.5 && Math.abs(p.hz-hz)<40 &&
                Math.abs(p.end-pulses[0].end-i*period)<ms));
        pulses.shift();
        if (mode) {
            this.begin(mode,end,hz-1200,true);
            this.frame.period = period;
            this.frame.locked = this.frame.measured = true;
        }
    }

    check() {
        const {now,ms,tick} = this;
        const hz = this.mean(now-tick,now);
        const edge = now-tick;
        if (hz>1040 && hz<1360) {
            if (this.low == null) {
                this.low = edge;
                if (!this.vis && now>180*ms) {
                    const recent = this.mean(edge-25*ms,edge-3*ms);
                    if (Math.abs(recent-1900)<125) {
                        const leader = this.mean(edge-170*ms,edge-5*ms);
                        if (Math.abs(leader-recent)<35) this.vis = {start:edge,offset:leader-1900};
                    }
                }
            }
        } else if (this.low != null) {
            this.pulse(this.low,edge);
            this.low = null;
        }
        // Den 10-ms-Trennimpuls vor dem zweiten Pilotton frueh aussortieren.
        if (this.vis && now-this.vis.start<25*ms && this.low==null) this.vis = null;
        if (this.vis && now-this.vis.start>=296*ms) {
            this.readVis(this.vis);
            this.vis = null;
        }
        const frame = this.frame;
        if (!frame) return;
        const tail = frame.mode.family === 'scottie' ? frame.mode.scan+1.5 : frame.mode.period-frame.mode.sync;
        if (now >= frame.anchor+tail*ms) this.line(frame);
    }

    line(frame) {
        const {mode,anchor,period,offset} = frame;
        if (frame.locked) frame.misses = 0;
        else if (++frame.misses > 4) {
            this.frame = null;
            this.emit({type:'lost'});
            return;
        }
        const scale = period/mode.period;
        const read = (start, length) => {
            const data = new Float32Array(mode.width);
            const step = length*scale/mode.width;
            for (let x=0; x<mode.width; x++) {
                const from = anchor+start*scale+x*step;
                const hz = this.mean(from,from+step);
                data[x] = hz ? Math.max(0,Math.min(255,(hz-offset-1500)*255/800)) : 128;
            }
            return data;
        };
        const separator = mode.vis === 8 ? this.mean(anchor+92*scale,anchor+94*scale)-offset : 0;
        const pixels = scanLine(frame,read,separator);
        if (pixels) {
            const row = frame.row;
            frame.row += pixels.length/(4*mode.width);
            this.emit({type:'rows',row,pixels,offset:Math.round(offset),complete:frame.row===mode.height});
            if (frame.row === mode.height) this.frame = null;
        }
        frame.anchor += period;
        frame.locked = false;
    }
}
