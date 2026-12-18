// OpenSDR, GPL-3.0-or-later.
// PTS laufen nach 33 Bit bei 90 kHz ueber. WebCodecs verwendet Mikrosekunden.
const wrap = 2 ** 33 * 1e6 / 90000;
function difference(a, b) {
    const delta = a - b;
    return delta - Math.round(delta / wrap) * wrap;
}

export class DvbPlayback {
    constructor(player, draw, release = frame => frame.close(), history) {
        this.player = player;
        this.history = history;
        this.draw = draw;
        this.release = release;
        this.frames = [];
        this.blocks = [];
        this.tick = null;
    }
    discard(item, reason) {
        this.history?.count('discarded');
        this.history?.count(reason);
        this.release(item.frame,item.stream);
    }
    sample(now) {
        const h = this.history;
        if (!h) return;
        h.measure('videoBufferFrames',this.frames.length);
        if (this.lastDraw != null) h.measure('sinceDrawMs', now-this.lastDraw);
        const clock = this.player.playbackState?.(now);
        const valid = this.blocks.length && clock?.running && this.blocks[0].generation === clock.generation;
        const last = this.blocks.at(-1);
        h.measure('audioBufferMs',valid ? Math.max(0,(last.endAt-clock.time)*1000) : 0);
        if (!valid || clock.time > last.endAt) return;
        const current = this.blocks.findLast(b=>b.startAt <= clock.time);
        if (!current) return;
        const audible = current.timestamp + (clock.time-current.startAt)*1e6;
        if (this.displayed != null) h.measure('avOffsetMs',difference(this.displayed,audible)/1000);
        if (this.frames.length) {
            h.measure('nextVideoMs',difference(this.frames[0].frame.timestamp,audible)/1000);
            h.measure('videoBufferMs',difference(this.frames.at(-1).frame.timestamp,audible)/1000);
        }
    }
    reset() {
        if (this.tick !== null) cancelAnimationFrame(this.tick);
        this.tick = null;
        for (const item of this.frames) this.discard(item, 'resetDiscarded');
        this.frames.length = this.blocks.length = 0;
        this.fallback = null;
        this.lastVideo = this.lastDraw = this.displayed = null;
    }
    audio(timestamp, timing) {
        if (!timing) {
            this.history?.count('audioNotScheduled');
            return;
        }
        if (!Number.isFinite(timestamp)) return;
        this.history?.measure('audioAheadMs',timing.aheadMs);
        const blocks = this.blocks;
        if ((blocks.length && blocks[0].generation !== timing.generation) || (timing.reason && timing.aheadMs != null)) {
            blocks.length = 0;
            this.history?.event('audioRestart',{ reason:timing.reason, aheadMs:timing.aheadMs, ptsUs:timestamp });
            this.history?.count('audioRestarts');
        }
        blocks.push({ ...timing, timestamp });
        // Auch ohne Bild (fehlender Codec) nur den Audiopuffer vorhalten.
        if (blocks.length > 96) blocks.shift();
    }
    position(now) {
        const blocks = this.blocks;
        this.audioClock = false;
        if (blocks.length) {
            const clock = this.player.playbackState(now);
            if (clock?.running && blocks[0].generation === clock.generation) {
                // Ein Zeitsprung im naechsten Block gilt erst, wenn dieser hoerbar ist.
                while (blocks.length > 1 && blocks[1].startAt <= clock.time) blocks.shift();
                const block = blocks[0];
                const timestamp = block.timestamp + (clock.time - block.startAt) * 1e6;
                this.audioClock = clock.time <= block.endAt;
                this.fallback = { timestamp, now };
                return timestamp;
            }
            blocks.length = 0;
        }
        // Programme ohne Ton und unterbrochene Audioausgabe weiter anzeigen.
        return this.fallback.timestamp + (now - this.fallback.now) * 1000;
    }
    video(frame, stream) {
        const now = performance.now();
        const timestamp = frame.timestamp;
        const jump = this.lastVideo != null && difference(timestamp, this.lastVideo);
        if (jump < -500000 || jump > 3000000) {
            for (const item of this.frames) this.discard(item, 'resetDiscarded');
            this.frames.length = 0;
            this.fallback = null;
        }
        this.lastVideo = timestamp;
        this.fallback ??= { timestamp, now: now + 300 };
        const frames = this.frames;
        let i = frames.length;
        while (i && difference(timestamp, frames[i-1].frame.timestamp) < 0) i--;
        frames.splice(i, 0, { frame, stream });
        if (frames.length > 48) {
            const old = frames.shift();
            this.discard(old,'bufferDiscarded');
        }
        this.schedule();
    }
    schedule() {
        if (this.tick !== null || !this.frames.length) return;
        this.tick = requestAnimationFrame(() => {
            this.tick = null;
            const now = performance.now();
            let position = this.position(now);
            const frames = this.frames;
            // Nach einem Lockwechsel kann der erste HEVC-I-Frame mehr als
            // drei Sekunden voraus sein. Die gueltige Tonuhr dann beibehalten.
            const lead = difference(frames[0].frame.timestamp,position);
            // Bei einem echten Ruecksprung der Audiozeit alte Videopuffer
            // freigeben, damit neuere Frames bis zur Anzeige gelangen.
            if (this.audioClock && lead > 5000000) {
                this.history?.event('timestampJump',{leadMs:Math.round(lead/1000)});
                while (frames.length && difference(frames[0].frame.timestamp,position)>5000000)
                    this.discard(frames.shift(),'timestampDiscarded');
                this.schedule();
                return;
            }
            if (Math.abs(lead) > 3000000 && !this.audioClock) {
                this.blocks.length = 0;
                position = frames[0].frame.timestamp;
                this.fallback = { timestamp: position, now };
            }
            // Bei verpassten Bildschirmtakten nur das aktuellste faellige Bild zeichnen.
            let due;
            while (frames.length && difference(frames[0].frame.timestamp, position) <= 1000) {
                if (due) this.discard(due,'superseded');
                due = frames.shift();
            }
            if (due) {
                const offset = difference(due.frame.timestamp,position);
                if (offset > -150000) {
                    try {
                        this.draw(due.frame);
                        if (this.lastDraw != null) {
                            const intervalMs = now-this.lastDraw;
                            this.history?.measure('drawIntervalMs',intervalMs);
                            if (intervalMs >= 100) this.history?.event('drawGap',{ intervalMs,
                                ptsDeltaMs:difference(due.frame.timestamp,this.displayed)/1000, queued:frames.length });
                        }
                        this.lastDraw = now;
                        this.displayed = due.frame.timestamp;
                        this.history?.count('drawn');
                        if (this.audioClock) this.history?.measure('drawOffsetMs',offset/1000);
                    } finally { this.release(due.frame, due.stream); }
                } else this.discard(due,'late');
            }
            this.schedule();
        });
    }
}
