import { cancelWorkspaceFrame, workspaceFrame } from '../workspace.js';
// OpenSDR, GPL-3.0-or-later.
// PTS laufen nach 33 Bit bei 90 kHz ueber. WebCodecs verwendet Mikrosekunden.
const wrap = 2 ** 33 * 1e6 / 90000;
function difference(a, b) {
    const delta = a - b;
    return delta - Math.round(delta / wrap) * wrap;
}

export class DvbPlayback {
    constructor(player, draw, release = frame => frame.close()) {
        this.player = player;
        this.draw = draw;
        this.release = release;
        this.frames = [];
        this.blocks = [];
        this.tick = null;
    }
    discard(item) {
        this.release(item.frame,item.stream);
    }
    reset() {
        if (this.tick !== null) cancelWorkspaceFrame(this.tick);
        this.tick = null;
        for (const item of this.frames) this.discard(item);
        this.frames.length = this.blocks.length = 0;
        this.fallback = null;
        this.lastVideo = null;
    }
    audio(timestamp, timing) {
        if (!timing) return;
        if (!Number.isFinite(timestamp)) return;
        const blocks = this.blocks;
        if ((blocks.length && blocks[0].generation !== timing.generation) || (timing.reason && timing.aheadMs != null)) {
            blocks.length = 0;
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
            for (const item of this.frames) this.discard(item);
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
            this.discard(old);
        }
        this.schedule();
    }
    schedule() {
        if (this.tick !== null || !this.frames.length) return;
        this.tick = workspaceFrame(() => {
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
                while (frames.length && difference(frames[0].frame.timestamp,position)>5000000)
                    this.discard(frames.shift());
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
                if (due) this.discard(due);
                due = frames.shift();
            }
            if (due) {
                const offset = difference(due.frame.timestamp,position);
                if (offset > -150000) {
                    try {
                        this.draw(due.frame);
                    } finally { this.release(due.frame, due.stream); }
                } else this.discard(due);
            }
            this.schedule();
        });
    }
}
