import { sstvTolerance } from './channels.js';
import { SyncTracker } from './sync.js';
import { ToneDetector, ColorDetector } from './demod.js';
import { sstvModes } from './modes.js';
import { scanLine } from './scan.js';

// Absolute Zeiten in Abtastwerten. Sieben Zeilenimpulse samt den
// vorhergehenden Farbanteilen passen auch bei Scottie DX in den Ring.
export class SstvDecoder {
    constructor(rate, emit, interrupted = null) {
        this.interrupted = interrupted;
        this.detector = new ToneDetector(rate);
        this.ms = this.detector.rate/1000;
        // Ueberlappende Suchbereiche halten die Einzelmessung schmal.
        this.trackers = [0,-180,180].map(shift=>new SyncTracker(this.detector.rate,shift));
        this.sync = this.trackers[0];
        this.tones = new Float32Array(Math.ceil(this.ms*7200));
        this.colors = new ColorDetector(this.detector.rate,this.tones.length);
        this.emit = emit;
        this.now = 0;
        this.tick = Math.round(this.ms/4);
    }

    retune(shift) {
        this.vis = null;
        if (!this.frame) return;
        this.frame.offset += shift;
        this.track(this.frame.offset);
    }

    track(offset) {
        this.sync = this.trackers.reduce((a,b)=>Math.abs(offset-a.shift)<=Math.abs(offset-b.shift) ? a : b);
        for (const tracker of this.trackers) {
            tracker.pulses.length = 0;
            tracker.low = null;
        }
    }

    push(samples) {
        this.detector.push(samples, (hz,re,im) => {
            this.colors.push(this.now,re,im);
            this.tones[this.now++ % this.tones.length] = hz;
            for (const tracker of this.trackers) tracker.push(this.now,re,im);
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
            this.frame = this.interrupted = null;
            for (const tracker of this.trackers) tracker.reset(this.now);
            this.emit({type:'unknown',vis:code & 127});
            return;
        }
        const first = mode.family === 'scottie' ? 21+2*mode.scan : mode.sync;
        this.begin(mode,start+(300+first)*this.ms,offset,false);
    }

    begin(mode, anchor, offset, partial) {
        this.track(offset);
        // Nur ein erneuter Einstieg ohne VIS darf ein Teilbild fortsetzen.
        const previous = partial && this.interrupted?.vis===mode.vis ? this.interrupted : null;
        this.interrupted = null;
        let row = previous?.row ?? 0;
        if (row && Number.isFinite(previous.nextSyncMs)) {
            // Der erste wiedergefundene Impuls kann schon mehrere Zeilen
            // zurueckliegen. Die Dauer der Suche selbst zaehlt nicht als Luecke.
            const missed = Math.max(0,Math.round((anchor/this.ms-previous.nextSyncMs)/mode.period));
            row += missed*(mode.family==='pd' ? 2 : 1);
            // Robot 36 liefert ein Zeilenpaar erst nach dem zweiten Farbanteil.
            if (mode.vis===8) row += row%2;
            if (row>=mode.height) row = 0;
        }
        this.frame = {mode,anchor,offset,partial,period:mode.period*this.ms,row,startRow:row,misses:0,pending:[],locked:false};
        this.emit({type:row ? 'resume' : 'start',row,name:mode.name,width:mode.width,height:mode.height,
            vis:mode.vis,offset:Math.round(offset),partial});
    }

    pulse(start, end, sync) {
        const {ms,frame} = this;
        const {pulses} = sync;
        const duration = (end-start)/ms;
        if (duration < 3.2) return;
        const hz = this.mean(Math.max(start+ms,end-7*ms),end-.6*ms);
        if (Math.abs(hz-1200)>sstvTolerance+10 || Math.abs(hz-1200-(frame?.offset ?? sync.shift))>135) return;
        if (frame) {
            // Der VIS-Stopp und der erste Synchronimpuls gehen ineinander ueber.
            const error = end-frame.anchor;
            if (Math.abs(error)>4*ms || frame.locked) return;
            if (frame.measured) {
                frame.period += .08*error;
                frame.anchor += .6*error;
            } else frame.anchor = end;
            frame.offset += .15*(hz-1200-frame.offset);
            if (Math.abs(frame.offset-this.sync.shift)>105) this.track(frame.offset);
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
            // Auch die drei Zeilen vor der Erkennung sind noch gepuffert.
            let first = end-3*period;
            if (mode.family==='scottie' && first-this.sync.since<(10.5+2*mode.scan)*ms) first += period;
            this.begin(mode,first,hz-1200,true);
            this.frame.period = period;
            this.frame.locked = this.frame.measured = true;
        }
    }

    check() {
        const {now,ms,tick} = this;
        const hz = this.mean(now-tick,now);
        const edge = now-tick;
        // Die fallende Flanke des Pilottons auch bei verstimmtem SSB
        // unabhaengig vom Frequenzversatz eines laufenden Bilds erkennen.
        if (!this.vis && now>180*ms && this.previous>1520 && hz>880 && hz<=1520) {
            const recent = this.mean(edge-25*ms,edge-3*ms);
            if (Math.abs(recent-1900)<=sstvTolerance+10) {
                const leader = this.mean(edge-170*ms,edge-5*ms);
                if (Math.abs(leader-recent)<35) this.vis = {start:edge,offset:leader-1900};
            }
        }
        this.previous = hz;
        for (const sync of this.trackers) {
            if (this.frame && sync!==this.sync) continue;
            const offset = this.frame?.offset ?? sync.shift;
            if (Math.abs(hz-1200-offset)<145) sync.low ??= edge;
            else if (sync.low!=null) {
                const start = sync.low;
                sync.low = null;
                this.pulse(start,edge,sync);
            }
        }
        // Den 10-ms-Trennimpuls vor dem zweiten Pilotton aussortieren.
        if (this.vis && !this.vis.checked && now-this.vis.start>=23*ms) {
            const h = this.mean(this.vis.start+4*ms,this.vis.start+22*ms);
            if (Math.abs(h-1200-this.vis.offset)>65) this.vis = null;
            else this.vis.checked = true;
        }
        if (this.vis && now-this.vis.start>=296*ms) {
            this.readVis(this.vis);
            this.vis = null;
        }
        const frame = this.frame;
        if (!frame) {
            if (!this.vis && now%this.sync.step===0) {
                for (const tracker of this.trackers) {
                    const match = tracker.acquire(now,sstvModes);
                    if (match) {
                        this.begin(match.mode,match.anchor,match.offset,true);
                        break;
                    }
                }
            }
            return;
        }
        const tail = frame.mode.family === 'scottie' ? frame.mode.scan+1.5 : frame.mode.period-frame.mode.sync;
        while (this.frame===frame && now >= frame.anchor+tail*ms) this.line(frame);
    }

    interrupt(frame) {
        const row = frame.pending[0]?.row ?? frame.row;
        this.interrupted = {vis:frame.mode.vis,row,nextSyncMs:frame.nextSyncMs};
        this.frame = null;
        for (const tracker of this.trackers) tracker.reset(this.now);
        const count = frame.misses*(frame.mode.family==='pd' ? 2 : 1);
        this.emit({type:'lost',row,count:Math.min(count,frame.mode.height-row)});
    }

    line(frame) {
        const {mode,anchor,period,offset} = frame;
        const strength = this.sync.strength(anchor,mode.sync);
        const contrast = this.sync.contrast(anchor,mode.sync);
        const present = frame.locked || (mode.sync<6 ? strength>.4 && contrast>.22 : strength>.2 && contrast>.13);
        const level = present ? Math.round(100*Math.min(1,strength)) : 0;
        frame.quality = frame.quality==null ? level : .65*frame.quality+.35*level;
        if (present) frame.misses = 0;
        else if (++frame.misses > 4) return this.interrupt(frame);
        // Ohne bestaetigten Zeilentakt keine Rauschzeilen ans Bildende
        // schreiben. Bei kurzem Schwund bleiben die Bilddaten erhalten.
        if (present && frame.pending.length) {
            for (const data of frame.pending) {
                this.emit(data);
                frame.nextSyncMs = data.nextSyncMs;
            }
            frame.pending.length = 0;
        }
        if (!present) this.emit({type:'quality',quality:Math.round(frame.quality)});
        const scale = period/mode.period;
        // Bei sauberem Empfang die volle Zeitaufloesung des Phasendetektors behalten.
        const weak = !frame.locked && frame.quality<75;
        if (weak) this.colors.tune(Math.round(offset));
        let tones = 0;
        const read = (start, length) => {
            const data = new Float32Array(mode.width);
            const step = length*scale/mode.width;
            for (let x=0; x<mode.width; x++) {
                const from = anchor+start*scale+x*step;
                const hz = weak ? this.colors.tone(from+step/2,this.now) : this.mean(from,from+step);
                if (hz) tones++;
                data[x] = hz ? Math.max(0,Math.min(255,(hz-offset-1500)*255/800)) : 128;
            }
            return data;
        };
        const separator = mode.vis === 8 ? this.mean(anchor+92*scale,anchor+94*scale)-offset : 0;
        const pixels = scanLine(frame,read,separator);
        if (pixels) {
            // Auch eine einzelne ausgefallene Zeile ohne Bildtoene ist
            // schwarz. Bei bloss fehlendem Sync bleiben die Farben erhalten.
            if (!present && tones<mode.width/10) {
                pixels.fill(0);
                for (let i=3; i<pixels.length; i+=4) pixels[i] = 255;
            }
            const row = frame.row;
            frame.row += pixels.length/(4*mode.width);
            const data = {type:'rows',row,pixels,nextSyncMs:(anchor+period)/this.ms,
                offset:Math.round(offset),quality:Math.round(frame.quality),
                complete:frame.row===mode.height && !frame.partial && present};
            if (present) {
                frame.nextSyncMs = data.nextSyncMs;
                this.emit(data);
            } else frame.pending.push(data);
            if (frame.row === mode.height) {
                if (!present) return this.interrupt(frame);
                this.frame = null;
                for (const tracker of this.trackers) tracker.reset(this.now);
            }
        }
        frame.anchor += period;
        frame.locked = false;
    }
}
