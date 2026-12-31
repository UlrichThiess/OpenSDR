import signal from './signal.js';

// 1,2 Sekunden zyklischer DRM30-Multiplex, Modus B, 10 kHz, 16-QAM.
export class DrmDemo {
    constructor() {
        // Bandbegrenzte Zwischenwerte verhindern Spiegel des Testkanals
        // im Abstand von 12 kHz in der breitbandigen Spektrumanzeige.
        const raw = Int8Array.from(atob(signal),c=>c.charCodeAt(0));
        this.samples = new Float32Array(raw.length*8);
        for (let phase=0;phase<8;phase++) {
            for (let tap=-16;tap<=16;tap++) {
                const x = (tap-phase/8)*Math.PI;
                const gain = (x ? Math.sin(x)/x : 1)*(.5+.5*Math.cos(x/17));
                for (let i=0;i<raw.length;i+=2) {
                    const j = (i+2*tap+raw.length)%raw.length, k = i*8+phase*2;
                    this.samples[k] += gain*raw[j];
                    this.samples[k+1] += gain*raw[j+1];
                }
            }
        }
        this.position = 0;
    }
    read(I,Q,rate) {
        const a = this.samples, step = 96000/rate;
        for (let i=0;i<I.length;i++) {
            const k = Math.floor(this.position), f = this.position-k, p = 2*k, q = (p+2)%a.length;
            I[i] = (a[p]*(1-f)+a[q]*f)/128;
            Q[i] = (a[p+1]*(1-f)+a[q+1]*f)/128;
            this.position += step;
            if (this.position>=a.length/2) this.position -= a.length/2;
        }
    }
}
