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
    const halfSpan = Math.max(1, width / 2 - 24);
    const rise = Math.max(1, Math.min(height - 35, halfSpan));
    const radius = (halfSpan ** 2 + rise ** 2) / (2 * rise);
    const halfAngle = Math.asin(halfSpan / radius);
    return {
        cx: width / 2, cy: radius + 23, radius,
        angle: db => -Math.PI / 2 + ((Math.max(minimum, Math.min(maximum, db)) - minimum) / (maximum - minimum) * 2 - 1) * halfAngle
    };
}

// Segmentierter Balken bzw. Zeigerbogen mit durchgehender Grundlinie.
export function paintLevelMeter({ ctx, width: w, height: h }, { mode, displayed, active, peakDb, minimum = -60, maximum = 0 }) {
    const fraction = db => Math.max(0, Math.min(1, (db - minimum) / (maximum - minimum)));
    const redFrom = minimum + (maximum - minimum) * .8;
    const step = (maximum - minimum) / (w < 260 ? 3 : 6);
    const ticks = Array.from({ length: Math.round((maximum - minimum) / step) + 1 }, (_, i) => minimum + i * step);
    if (mode === 'bar') {
        const left = 9, span = Math.max(0, w - 18), y = h / 2 - 7;
        const gradient = ctx.createLinearGradient(left, 0, w - 9, 0);
        gradient.addColorStop(0, '#397aaf'); gradient.addColorStop(.65, '#83c9e8');
        gradient.addColorStop(.8, '#b8d2de'); gradient.addColorStop(.81, '#b96074'); gradient.addColorStop(1, '#e44f66');
        const blocks = 60, pitch = span / blocks, gap = Math.min(2, pitch * .3);
        const lit = active ? Math.floor(fraction(displayed) * blocks) : 0;
        for (let i = 0; i < blocks; i++) {
            ctx.fillStyle = i < lit ? gradient : '#203449';
            ctx.fillRect(left + i * pitch + gap / 2, y, Math.max(0, pitch - gap), 14);
        }
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(left, y + 14); ctx.lineTo(left + span, y + 14); ctx.stroke();
        for (let i = 0; i <= 30; i++) {
            const x = left + span * i / 30; ctx.strokeStyle = i >= 24 ? '#e78196' : '#b0c5d6'; ctx.lineWidth = i % 5 === 0 ? 2 : 1.5;
            ctx.beginPath(); ctx.moveTo(x, y - (i % 5 === 0 ? 5 : 2)); ctx.lineTo(x, y + 14); ctx.stroke();
        }
        for (const db of ticks) {
            ctx.fillStyle = db > redFrom ? '#e78196' : '#b7cbd7'; ctx.textAlign = db === minimum ? 'left' : db === maximum ? 'right' : 'center';
            ctx.fillText(String(Math.round(db)), left + span * fraction(db), y + 29);
        }
        if (active) {
            const x = left + span * fraction(displayed); ctx.strokeStyle = '#eef4ff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(x, y + 20); ctx.lineTo(x, y - 10); ctx.stroke();
        }
        if (active && Number.isFinite(peakDb)) { ctx.fillStyle = '#fff'; ctx.fillRect(left + span * fraction(peakDb) - 1, y - 4, 2, 22); }
    } else {
        const { radius, cx, cy, angle } = needleGeometry(w, h, minimum, maximum);
        for (const [from, to, band] of [[minimum, redFrom, '#5685a7'], [redFrom, maximum, '#b85e79']]) {
            ctx.strokeStyle = band; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, cy, radius, angle(from), angle(to)); ctx.stroke();
        }
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, radius - 4, angle(minimum), angle(maximum)); ctx.stroke();
        const tickLine = (db, length) => {
            const a = angle(db); ctx.strokeStyle = db > redFrom ? '#e78196' : '#b0c5d6'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (radius - 5), cy + Math.sin(a) * (radius - 5));
            ctx.lineTo(cx + Math.cos(a) * (radius + length), cy + Math.sin(a) * (radius + length)); ctx.stroke();
        };
        for (let i = 0; i <= 30; i++) tickLine(minimum + (maximum - minimum) * i / 30, 2);
        for (const db of ticks) {
            tickLine(db, 8);
            const a = angle(db); ctx.fillStyle = db > redFrom ? '#e78196' : '#b7cbd7';
            ctx.textAlign = fraction(db) < .08 ? 'left' : fraction(db) > .92 ? 'right' : 'center';
            ctx.fillText(String(Math.round(db)), cx + Math.cos(a) * (radius + 14), cy + Math.sin(a) * (radius + 14) + 3);
        }
        const a = angle(displayed); ctx.strokeStyle = '#eef4ff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (radius + 19), cy + Math.sin(a) * (radius + 19)); ctx.stroke();
        if (active && Number.isFinite(peakDb)) {
            const peakAngle = angle(peakDb); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(peakAngle) * (radius - 9), cy + Math.sin(peakAngle) * (radius - 9));
            ctx.lineTo(cx + Math.cos(peakAngle) * (radius + 9), cy + Math.sin(peakAngle) * (radius + 9)); ctx.stroke();
        }
    }
}
