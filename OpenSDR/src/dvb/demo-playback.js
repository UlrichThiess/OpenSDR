// OpenSDR, GPL-3.0-or-later.
import { Media } from './media.js';

const rate = 48000;
const samples = rate / 25;

// Der Teststrom enthaelt eine Sekunde Video, aber 42 MP2-Rahmen zu je
// 1152 Samples. Die drei Audio-PES treffen zudem in ungleichen Abstaenden ein.
export class DemoPlayback {
    constructor(mp2, send) {
        this.send = send;
        this.video = [];
        this.frames = 0;
        this.audio = new Media(data => {
            if (!data.pcm) return send(data);
            const first = this.frames;
            this.frames += data.pcm.length / 2;
            // Die mittlere halbe Sekunde des dekodierten 440-Hz-Tons hat
            // genau 220 Perioden und enthaelt weder Encoderanlauf noch Fuellstille.
            const start = Math.max(first, rate / 4);
            const end = Math.min(this.frames, 3 * rate / 4);
            if (start >= end) return;
            this.tone ??= new Float32Array(2 * rate);
            const part = data.pcm.subarray(2 * (start - first), 2 * (end - first));
            const offset = 2 * (start - rate / 4);
            this.tone.set(part, offset);
            this.tone.set(part, offset + rate);
        }, mp2);
    }
    add(codec, bytes, pts) {
        if (codec === 'MP2') this.audio.push(codec, bytes, pts);
        else this.video.push({ codec, bytes, pts });
    }
    start(media) {
        this.audio.close();
        this.audio = null;
        if (!this.video.length) return;
        const origin = this.video[0].pts;
        let next = performance.now(), elapsed = 0, index = 0;
        const pump = () => {
            const now = performance.now();
            // Kurze Verzoegerungen aufholen, nach einer langen Pause keinen
            // alten Sekundenblock auf einmal in den Audiopuffer schreiben.
            if (now - next > 240) next = now;
            while (next <= now) {
                const ms = elapsed % 1000;
                if (!ms) index = 0;
                if (this.tone && ms % 40 === 0) {
                    const offset = 2 * ms * rate / 1000;
                    const pcm = this.tone.slice(offset, offset + 2 * samples);
                    const timestamp = Math.round(origin * 100 / 9) + elapsed * 1000;
                    this.send({ pcm, rate, timestamp }, [pcm.buffer]);
                }
                while (index < this.video.length && this.video[index].pts - origin <= ms * 90) {
                    const frame = this.video[index++];
                    media.push(frame.codec, frame.bytes, frame.pts + (elapsed - ms) * 90);
                }
                elapsed += 20;
                next += 20;
            }
            this.timer = setTimeout(pump, Math.max(1, Math.ceil(next - performance.now())));
        };
        pump();
    }
    stop() { clearTimeout(this.timer); }
}
