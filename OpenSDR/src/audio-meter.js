// Spitzenwert bleibt eine Sekunde stehen; neue Spitzen werden sofort uebernommen.
export class MeterPeakHold {
    constructor() { this.reset(); }
    reset() { this.value = -Infinity; this.until = -Infinity; this.last = -Infinity; }
    update(value, now, active = true) {
        if (!active) { this.reset(); return this.value; }
        if (now < this.last) this.reset();
        this.last = now;
        const next = Number.isFinite(value) ? value : -Infinity;
        if (next >= this.value || now >= this.until) { this.value = next; this.until = now + 1000; }
        return this.value;
    }
}

// Flacher Kreisbogen ueber die gesamte Breite, unabhaengig von der Fensterhoehe.
export function needleGeometry(width, height, minimum = -60, maximum = 0) {
    const halfSpan = Math.max(1, width / 2 - 14);
    const rise = Math.max(1, Math.min(40, height - 40, halfSpan / 2));
    const radius = (halfSpan ** 2 + rise ** 2) / (2 * rise);
    const halfAngle = Math.asin(halfSpan / radius);
    return {
        cx: width / 2, cy: radius + 20, radius,
        angle: db => -Math.PI / 2 + ((Math.max(minimum, Math.min(maximum, db)) - minimum) / (maximum - minimum) * 2 - 1) * halfAngle
    };
}

// Audio und HF verwenden dieselben Farben, Segmente und Zeigergeometrie.
export function paintLevelMeter({ ctx, width: w, height: h }, { mode, displayed, active, peakDb, minimum = -60, maximum = 0 }) {
    const fraction = db => Math.max(0, Math.min(1, (db - minimum) / (maximum - minimum)));
    if (mode === 'bar') {
        const left = 9, span = Math.max(0, w - 18), y = h / 2 - 9;
        const gradient = ctx.createLinearGradient(left, 0, w - 9, 0);
        gradient.addColorStop(0, '#258ac2'); gradient.addColorStop(.65, '#60e1bc'); gradient.addColorStop(.88, '#ecc45c'); gradient.addColorStop(1, '#f26962');
        ctx.fillStyle = '#203341'; ctx.fillRect(left, y, span, 18);
        ctx.fillStyle = gradient; ctx.fillRect(left, y, span * fraction(displayed), 18);
        for (let i = 1; i < 30; i++) { ctx.fillStyle = '#0c1826'; ctx.fillRect(left + span * i / 30, y, 2, 18); }
        const ticks = minimum === -60 ? [-60, -40, -20, 0] : [minimum, minimum * .75, minimum * .5, minimum * .25, maximum];
        for (const db of ticks) {
            ctx.fillStyle = '#a4bbcb'; ctx.textAlign = db === minimum ? 'left' : db === maximum ? 'right' : 'center';
            ctx.fillText(String(db), left + span * fraction(db), y + 34);
        }
        if (active && Number.isFinite(peakDb)) { ctx.fillStyle = '#fff'; ctx.fillRect(left + span * fraction(peakDb) - 1, y - 3, 2, 24); }
    } else {
        const { radius, cx, cy, angle } = needleGeometry(w, h, minimum, maximum);
        const at = part => minimum + (maximum - minimum) * part;
        for (const [from, to, color] of [[minimum, at(.8), '#5bcdbd'], [at(.8), at(.95), '#e8c15d'], [at(.95), maximum, '#ed7167']]) {
            ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, radius, angle(from), angle(to)); ctx.stroke();
        }
        const ticks = minimum === -60 ? [-60, -40, -20, -10, 0] : [minimum, at(.25), at(.5), at(.75), maximum];
        for (const db of ticks) {
            const a = angle(db); ctx.strokeStyle = '#b7cbd7'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (radius - 7), cy + Math.sin(a) * (radius - 7)); ctx.lineTo(cx + Math.cos(a) * (radius + 7), cy + Math.sin(a) * (radius + 7)); ctx.stroke();
            ctx.fillStyle = '#a4bbcb'; ctx.textAlign = db === minimum ? 'left' : db === maximum ? 'right' : 'center';
            ctx.fillText(String(db), cx + Math.cos(a) * (radius + 13), cy + Math.sin(a) * (radius + 13) + 3);
        }
        const a = angle(displayed); ctx.strokeStyle = '#f2f7fb'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (radius + 5), cy + Math.sin(a) * (radius + 5)); ctx.stroke();
        if (active && Number.isFinite(peakDb)) {
            const peakAngle = angle(peakDb); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(peakAngle) * (radius - 9), cy + Math.sin(peakAngle) * (radius - 9));
            ctx.lineTo(cx + Math.cos(peakAngle) * (radius + 9), cy + Math.sin(peakAngle) * (radius + 9)); ctx.stroke();
        }
    }
}
