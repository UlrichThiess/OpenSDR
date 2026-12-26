// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// Butterworth-Tiefpass 4. Ordnung fuer I/Q oder ein einzelnes Seitenband.
// Die OFDM-Abtastrate und die Anzahl der Samples bleiben unveraendert.
export class DigitalPassband {
    set(rate, width) {
        if (this.rate === rate && this.width === width) return;
        this.rate = rate;
        this.width = width;
        this.stages = [];
        if (!(width > 0 && width < rate)) return;
        const k = Math.tan(Math.PI * width / (2 * rate));
        for (const angle of [Math.PI / 8, 3 * Math.PI / 8]) {
            const damping = 2 * k * Math.cos(angle);
            const norm = 1 / (1 + damping + k*k);
            this.stages.push({ b:k*k*norm, a1:2*(k*k-1)*norm, a2:(1-damping+k*k)*norm,
                i1:0, i2:0, q1:0, q2:0 });
        }
    }
    reset() {
        for (const s of this.stages) s.i1 = s.i2 = s.q1 = s.q2 = 0;
    }
    process(I, Q) {
        for (const s of this.stages) {
            const { b, a1, a2 } = s;
            let { i1, i2, q1, q2 } = s;
            if (!Q) {
                for (let n = 0; n < I.length; n++) {
                    const x = I[n]*b, i = x+i1;
                    i1 = 2*x - a1*i + i2;
                    i2 = x - a2*i;
                    I[n] = i;
                }
                s.i1 = i1;
                s.i2 = i2;
                continue;
            }
            for (let n = 0; n < I.length; n++) {
                const x = I[n]*b, y = Q[n]*b;
                const i = x+i1, q = y+q1;
                i1 = 2*x - a1*i + i2;
                i2 = x - a2*i;
                q1 = 2*y - a1*q + q2;
                q2 = y - a2*q;
                I[n] = i;
                Q[n] = q;
            }
            Object.assign(s, {i1,i2,q1,q2});
        }
    }
}
