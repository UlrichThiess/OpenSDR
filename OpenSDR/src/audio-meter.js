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

// Kreisbogen fuellt die Flaeche. Bei flachen Anzeigen liegt der Drehpunkt ausserhalb.
export function needleGeometry(width, height, minimum = -60, maximum = 0) {
    const halfSpan = Math.max(1, width / 2 - 14);
    const rise = Math.max(1, Math.min(height - 35, halfSpan));
    const radius = (halfSpan ** 2 + rise ** 2) / (2 * rise);
    const halfAngle = Math.asin(halfSpan / radius);
    return {
        cx: width / 2, cy: radius + 23, radius,
        angle: db => -Math.PI / 2 + ((Math.max(minimum, Math.min(maximum, db)) - minimum) / (maximum - minimum) * 2 - 1) * halfAngle
    };
}

// Audio und HF verwenden dieselben Farben, Segmente und Zeigergeometrie.
export function paintLevelMeter({ ctx, width: w, height: h }, { mode, displayed, active, peakDb, minimum = -60, maximum = 0, scaleTicks, innerTicks = [], redFrom = minimum + (maximum - minimum) * .95 }) {
    const fraction = db => Math.max(0, Math.min(1, (db - minimum) / (maximum - minimum)));
    if (mode === 'bar') {
        const left = 9, span = Math.max(0, w - 18), y = h / 2 - 9;
        const gradient = ctx.createLinearGradient(left, 0, w - 9, 0);
        gradient.addColorStop(0, '#258ac2'); gradient.addColorStop(.65, '#60e1bc'); gradient.addColorStop(.88, '#ecc45c'); gradient.addColorStop(1, '#f26962');
        ctx.fillStyle = '#203341'; ctx.fillRect(left, y, span, 18);
        ctx.fillStyle = gradient; ctx.fillRect(left, y, span * fraction(displayed), 18);
        for (let i = 1; i < 30; i++) { ctx.fillStyle = '#0c1826'; ctx.fillRect(left + span * i / 30, y, 2, 18); }
        const ticks = minimum === -60 ? [-60, -40, -20, 0] : [minimum, minimum + (maximum - minimum) * .25, minimum + (maximum - minimum) * .5, minimum + (maximum - minimum) * .75, maximum];
        for (const db of ticks) {
            ctx.fillStyle = '#a4bbcb'; ctx.textAlign = db === minimum ? 'left' : db === maximum ? 'right' : 'center';
            ctx.fillText(String(db), left + span * fraction(db), y + 34);
        }
        if (active && Number.isFinite(peakDb)) { ctx.fillStyle = '#fff'; ctx.fillRect(left + span * fraction(peakDb) - 1, y - 3, 2, 24); }
    } else {
        const { radius, cx, cy, angle } = needleGeometry(w, h, minimum, maximum);
        const at = part => minimum + (maximum - minimum) * part;
        for (const [from, to, color] of [[minimum, minimum + (redFrom - minimum) * .55, '#3694c8'], [minimum + (redFrom - minimum) * .55, redFrom, '#5bcdbd'], [redFrom, maximum, '#ed7167']]) {
            ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, radius, angle(from), angle(to)); ctx.stroke();
        }
        const ticks = scaleTicks || (minimum === -60 ? [-60, -40, -20, -10, 0] : [minimum, at(.25), at(.5), at(.75), maximum]).map(db => ({ db, label: String(db) }));
        for (const { db, label } of ticks) {
            const a = angle(db); ctx.strokeStyle = '#b7cbd7'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (radius - 7), cy + Math.sin(a) * (radius - 7)); ctx.lineTo(cx + Math.cos(a) * (radius + 7), cy + Math.sin(a) * (radius + 7)); ctx.stroke();
            ctx.fillStyle = db > redFrom ? '#ed7167' : '#b7cbd7'; ctx.textAlign = fraction(db) < .08 ? 'left' : fraction(db) > .92 ? 'right' : 'center';
            ctx.fillText(label, cx + Math.cos(a) * (radius + 13), cy + Math.sin(a) * (radius + 13) + 3);
        }
        if (h >= 70) for (const db of innerTicks) {
            const a = angle(db); ctx.fillStyle = '#86abbf'; ctx.textAlign = 'center';
            const y = cy + Math.sin(a) * (radius - 23) + 3;
            if (y <= h - 4) ctx.fillText(String(db), cx + Math.cos(a) * (radius - 23), y);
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
