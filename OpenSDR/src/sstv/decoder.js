import { sstvTolerance } from './channels.js';
import { LineClock, SyncTracker } from './sync.js';
import { ToneDetector, ColorDetector } from './demod.js';
import { sstvModes } from './modes.js';
import { scanLine } from './scan.js';
import { SstvIdentifier } from './identifier.js';
import { pictureEnd } from './end.js';

// Scottie sendet den Zeilensync erst zwischen Blau und Rot.
const lineTail = mode => mode.family==='scottie' ? mode.scan+1.5 : mode.period-mode.sync;
const rowsPerSync = mode => mode.family==='pd' ? 2 : 1;

// Absolute Zeiten in Abtastwerten. Sieben Zeilenimpulse samt den
// vorhergehenden Farbanteilen passen auch bei Scottie DX in den Ring.
export class SstvDecoder {
    constructor(rate, emit, interrupted = null) {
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
        this.interrupted = interrupted;
        if (Number.isFinite(interrupted?.nextSyncMs)) {
            const mode = sstvModes.find(m=>m.vis===interrupted.vis);
            if (mode) {
                const period = (interrupted.periodMs ?? mode.period)*this.ms;
                const end = interrupted.nextSyncMs*this.ms + lineTail(mode)*period/mode.period;
                this.startGap(interrupted,mode,period,end);
            }
        }
    }

    retune(shift) {
        this.vis = null;
        if (!this.frame) {
            if (this.interrupted) this.interrupted.offset = (this.interrupted.offset ?? 0)+shift;
            return;
        }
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

    // Eine einzelne verrauschte Phasenmessung darf die Erkennung nicht
    // verhindern. Pilot und Startton ueber mehrere Millisekunden pruefen.
    pilot() {
        const {now,ms,colors} = this;
        const hz = colors.pilot(now-175*ms,now-25*ms);
        if (!hz || Math.abs(hz-1900)>sstvTolerance+10) return;
        if (colors.powerAt(now-12*ms,now,hz-700)<.16 ||
            colors.powerAt(now-55*ms,now-25*ms,hz)<.18) return;
        let best=0, start;
        for (let i=8; i<=24; i++) {
            const edge=now-i*ms;
            const score=colors.powerAt(edge-8*ms,edge,hz)+colors.powerAt(edge,edge+8*ms,hz-700);
            if (score>best) { best=score; start=edge; }
        }
        if (best>.42) this.vis = {start,offset:hz-1900};
    }

    // Alle acht VIS-Bits (niederwertiges Bit zuerst) samt gerader
    // Paritaet pruefen. Bei mehrdeutigen Toenen auf Zeilensuche bleiben.
    readVis({start, offset}) {
        const tone = (t,hz) => this.colors.powerAt(start+(t+5)*this.ms,start+(t+25)*this.ms,hz+offset);
        if (tone(0,1200)<.16 || tone(270,1200)<.16) return;
        let code = 0, parity = 0;
        for (let i=0; i<8; i++) {
            const t=(i+1)*30, one=tone(t,1100), zero=tone(t,1300);
            if (Math.max(one,zero)<.14 || Math.max(one,zero)<2*Math.min(one,zero)) return;
            const bit = one>zero ? 1 : 0;
            code |= bit << i;
            parity ^= bit;
        }
        if (parity) return;
        const mode = sstvModes.find(m => m.vis === (code & 127));
        if (!mode) {
            this.frame = this.interrupted = this.identifier = null;
            for (const tracker of this.trackers) tracker.reset(this.now);
            this.emit({type:'unknown',vis:code & 127});
            return;
        }
        const first = mode.family === 'scottie' ? 21+2*mode.scan : mode.sync;
        this.begin(mode,start+(300+first)*this.ms,offset,false);
    }

    begin(mode, anchor, offset, partial) {
        this.identifier = null;
        this.track(offset);
        // Nur ein erneuter Einstieg ohne VIS darf ein Teilbild fortsetzen.
        const previous = partial && this.interrupted?.vis===mode.vis ? this.interrupted : null;
        this.interrupted = null;
        let row = previous?.row ?? 0;
        if (row && Number.isFinite(previous.nextSyncMs)) {
            // Der erste wiedergefundene Impuls kann schon mehrere Zeilen
            // zurueckliegen. Die Dauer der Suche selbst zaehlt nicht als Luecke.
            const missed = Math.max(0,Math.round((anchor/this.ms-previous.nextSyncMs)/(previous.periodMs ?? mode.period)));
            row += missed*rowsPerSync(mode);
            // Robot 36 liefert ein Zeilenpaar erst nach dem zweiten Farbanteil.
            if (mode.vis===8) row += row%2;
            if (row>=mode.height) row = 0;
        }
        this.frame = {mode,anchor,offset,partial,period:mode.period*this.ms,row,startRow:row,misses:0,pending:[],
            clock:new LineClock(mode.period*this.ms,this.ms)};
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
            if (Math.abs(error)>4*ms || frame.aligned || frame.locked) return;
            frame.edge = end;
            frame.offset += .15*(hz-1200-frame.offset);
            if (Math.abs(frame.offset-this.sync.shift)>105) this.track(frame.offset);
            frame.locked = true;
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
            this.frame.locked = true;
            this.frame.edge = first;
        }
    }

    check() {
        const {now,ms,tick} = this;
        const hz = this.mean(now-tick,now);
        const edge = now-tick;
        if (!this.vis && now>180*ms && now%(20*tick)===0) this.pilot();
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
            const power = this.colors.powerAt(this.vis.start+4*ms,this.vis.start+22*ms,1200+this.vis.offset);
            if (power<.16) this.vis = null;
            else this.vis.checked = true;
        }
        if (this.vis && now-this.vis.start>=296*ms) {
            this.readVis(this.vis);
            this.vis = null;
        }
        const frame = this.frame;
        const picture = frame ?? this.interrupted;
        if (picture && now%(16*tick)===0) {
            const start = pictureEnd(this,picture);
            if (start!=null) {
                this.frame = this.interrupted = this.vis = null;
                for (const tracker of this.trackers) tracker.reset(now);
                this.identifier = new SstvIdentifier(this,start,picture.offset ?? 0);
                this.emit({type:'end'});
                return;
            }
        }
        if (!frame) {
            if (this.interrupted && now>=this.interrupted.nextEnd) this.advanceGap();
            if (this.identifier && now%this.sync.step===0) {
                const id = this.identifier.read(this);
                if (id) {
                    this.identifier = null;
                    if (id.call) this.interrupted = null;
                    if (id.call || !this.interrupted) this.emit(id);
                } else if (!this.interrupted && this.identifier.reading && !this.identifier.notified) {
                    this.identifier.notified = true;
                    this.emit({type:'id-active'});
                }
            }
            if (!this.vis?.checked && now%this.sync.step===0) {
                for (const tracker of this.trackers) {
                    const match = tracker.acquire(now,sstvModes);
                    if (match) {
                        this.begin(match.mode,match.anchor,match.offset,true);
                        this.frame.period = match.period;
                        break;
                    }
                }
            }
            return;
        }
        const tail = lineTail(frame.mode);
        while (this.frame===frame && now>=frame.anchor+10*ms) {
            if (!frame.aligned) {
                const end = frame.locked ? frame.edge : this.sync.locate(frame.anchor,frame.mode.sync);
                frame.clock.adjust(frame,end);
                frame.aligned = true;
            }
            const end = frame.anchor+tail*frame.period/frame.mode.period;
            if (now<end) break;
            this.line(frame,end);
        }
    }

    // Die letzte bestaetigte Zeile bleibt Bezugspunkt fuer die erneute
    // Synchronisation. Der vorlaeufige Zaehler laeuft im gemessenen Takt weiter.
    startGap(state,mode,period,nextEnd) {
        this.interrupted = {...state,mode,period,nextEnd,progress:state.row,
            lastEnd:state.row ? nextEnd-period : undefined};
    }

    advanceGap() {
        const gap = this.interrupted;
        const step = rowsPerSync(gap.mode);
        const count = Math.min(gap.mode.height-gap.progress,
            step*(1+Math.floor((this.now-gap.nextEnd)/gap.period)));
        if (count<=0) return;
        this.emit({type:gap.progress===gap.row ? 'lost' : 'gap',row:gap.progress,count});
        gap.progress += count;
        gap.nextEnd += count/step*gap.period;
        if (gap.progress<gap.mode.height) return;
        this.interrupted = null;
        // Auch wenn die erste Suche nach einer Kennung schon abgelaufen
        // ist, beginnt am errechneten Bildende die volle Wartezeit.
        if (this.identifier) this.identifier.extend(this);
        else this.identifier = new SstvIdentifier(this,this.now,gap.offset ?? 0);
    }

    interrupt(frame) {
        const row = frame.pending[0]?.row ?? frame.row;
        const {mode,period,offset,nextSyncMs} = frame;
        this.frame = null;
        if (frame.lastEnd!=null && row>0) this.identifier = new SstvIdentifier(this,frame.lastEnd,offset);
        for (const tracker of this.trackers) tracker.reset(this.now);
        const nextEnd = frame.lastEnd==null ? this.now-(frame.misses-1)*period : frame.lastEnd+period;
        this.startGap({vis:mode.vis,row,nextSyncMs,offset,periodMs:period/this.ms},mode,period,nextEnd);
        this.advanceGap();
    }

    line(frame,end) {
        const {mode,anchor,period} = frame;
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
        if (!present) {
            const next = frame.row + (frame.pair ? 2 : rowsPerSync(mode));
            this.emit({type:'quality',quality:Math.round(frame.quality),next:Math.min(next,mode.height)});
        }
        // Bei zerfallener Phasenmessung die Tonlage am schmalbandigen
        // Maximum des Syncs langsam nachfuehren. Aussetzer nicht auswerten.
        if (present && !frame.locked) {
            const step = 400/(mode.sync-2);
            const power = delta=>this.colors.powerAt(anchor-(mode.sync-1)*this.ms,
                anchor-this.ms,1200+frame.offset+delta);
            const left=power(-step), mid=power(0), right=power(step);
            if (mid>.16 && mid>Math.max(left,right)) {
                frame.offset += .1*step*(right-left)/(2*mid-left-right);
                if (Math.abs(frame.offset-this.sync.shift)>105) this.track(frame.offset);
            }
        }
        const {offset} = frame;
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
            const data = {type:'rows',row,pixels,nextSyncMs:(anchor+period)/this.ms,periodMs:period/this.ms,
                offset:Math.round(offset),quality:Math.round(frame.quality),
                complete:frame.row===mode.height && !frame.partial && present};
            if (present) {
                frame.nextSyncMs = data.nextSyncMs;
                frame.lastEnd = end;
                this.emit(data);
            } else frame.pending.push(data);
            if (frame.row === mode.height) {
                if (!present) return this.interrupt(frame);
                this.frame = null;
                this.identifier = new SstvIdentifier(this,frame.lastEnd,offset);
                for (const tracker of this.trackers) tracker.reset(this.now);
            }
        }
        frame.anchor += period;
        frame.aligned = frame.locked = false;
    }
}
