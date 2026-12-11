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

function scaleMetrics(height) {
    // Auch zusammengeschoben bleibt das Farbband gut sichtbar; mehr Hoehe verbreitert es.
    const scale = Math.max(1, height / 60);
    return { scale, minor: 4 + Math.max(0, scale - 1), major: 8 + 2 * Math.max(0, scale - 1) };
}

// Kreisbogen fuellt die Flaeche. Bei flachen Anzeigen liegt der Drehpunkt ausserhalb.
export function needleGeometry(width, height, minimum = -60, maximum = 0) {
    const { scale, minor, major } = scaleMetrics(height), bandWidth = 7 * scale;
    const tip = bandWidth / 2 + major + 10, top = tip + 4;
    const halfSpan = Math.max(1, width / 2 - tip - 5);
    const rise = Math.max(1, Math.min(height - top - 12, halfSpan));
    const radius = (halfSpan ** 2 + rise ** 2) / (2 * rise);
    const halfAngle = Math.asin(halfSpan / radius);
    return {
        cx: width / 2, cy: radius + top, radius, bandWidth,
        baselineRadius: radius - bandWidth / 2, minorRadius: radius + bandWidth / 2 + minor,
        majorRadius: radius + bandWidth / 2 + major, labelRadius: radius + bandWidth / 2 + major + 6,
        needleRadius: radius + tip, peakInnerRadius: radius - bandWidth / 2 - 5, peakOuterRadius: radius + bandWidth / 2 + major,
        angle: db => -Math.PI / 2 + ((Math.max(minimum, Math.min(maximum, db)) - minimum) / (maximum - minimum) * 2 - 1) * halfAngle
    };
}

// Durchgehender Farbbalken bzw. Zeigerbogen mit durchgehender Grundlinie.
export function paintLevelMeter({ ctx, width: w, height: h }, { mode, displayed, active, peakDb, minimum = -60, maximum = 0, tickScale = 1 }) {
    const fraction = db => Math.max(0, Math.min(1, (db - minimum) / (maximum - minimum)));
    const redFrom = minimum + (maximum - minimum) * .8;
    const step = (maximum - minimum) / (w < 260 ? 3 : 6);
    const ticks = Array.from({ length: Math.round((maximum - minimum) / step) + 1 }, (_, i) => minimum + i * step);
    if (mode === 'bar') {
        const { scale, minor, major } = scaleMetrics(h), bandHeight = 14 * scale;
        const left = 9, span = Math.max(0, w - 18), y = (h - bandHeight) / 2, baseline = y + bandHeight;
        const gradient = ctx.createLinearGradient(left, 0, w - 9, 0);
        gradient.addColorStop(0, '#397aaf'); gradient.addColorStop(.65, '#83c9e8');
        gradient.addColorStop(.8, '#b8d2de'); gradient.addColorStop(.81, '#b96074'); gradient.addColorStop(1, '#e44f66');
        ctx.fillStyle = '#203449'; ctx.fillRect(left, y, span, bandHeight);
        if (active && fraction(displayed) > 0) {
            ctx.fillStyle = gradient; ctx.fillRect(left, y, span * fraction(displayed), bandHeight);
        }
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(left, baseline); ctx.lineTo(left + span, baseline); ctx.stroke();
        for (let i = 0; i <= 30; i++) {
            const x = left + span * i / 30; ctx.strokeStyle = i >= 24 ? '#e78196' : '#b0c5d6'; ctx.lineWidth = (i % 5 === 0 ? 2 : 1.5) * tickScale;
            ctx.beginPath(); ctx.moveTo(x, y - (i % 5 === 0 ? major : minor)); ctx.lineTo(x, baseline); ctx.stroke();
        }
        for (const db of ticks) {
            ctx.fillStyle = db > redFrom ? '#e78196' : '#b7cbd7'; ctx.textAlign = db === minimum ? 'left' : db === maximum ? 'right' : 'center';
            ctx.fillText(String(Math.round(db)), left + span * fraction(db), baseline + 15);
        }
        if (active) {
            const x = left + span * fraction(displayed); ctx.strokeStyle = '#eef4ff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(x, baseline + 6); ctx.lineTo(x, y - major - 7); ctx.stroke();
        }
        if (active && Number.isFinite(peakDb)) { ctx.fillStyle = '#fff'; ctx.fillRect(left + span * fraction(peakDb) - 1, y - minor, 2, bandHeight + minor + 4); }
    } else {
        const { radius, cx, cy, angle, bandWidth, baselineRadius, minorRadius, majorRadius, labelRadius, needleRadius, peakInnerRadius, peakOuterRadius } = needleGeometry(w, h, minimum, maximum);
        for (const [from, to, band] of [[minimum, redFrom, '#5685a7'], [redFrom, maximum, '#b85e79']]) {
            ctx.strokeStyle = band; ctx.lineWidth = bandWidth; ctx.beginPath(); ctx.arc(cx, cy, radius, angle(from), angle(to)); ctx.stroke();
        }
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, baselineRadius, angle(minimum), angle(maximum)); ctx.stroke();
        const tickLine = (db, outerRadius) => {
            const a = angle(db); ctx.strokeStyle = db > redFrom ? '#e78196' : '#b0c5d6'; ctx.lineWidth = tickScale;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * baselineRadius, cy + Math.sin(a) * baselineRadius);
            ctx.lineTo(cx + Math.cos(a) * outerRadius, cy + Math.sin(a) * outerRadius); ctx.stroke();
        };
        for (let i = 0; i <= 30; i++) tickLine(minimum + (maximum - minimum) * i / 30, minorRadius);
        for (const db of ticks) {
            tickLine(db, majorRadius);
            const a = angle(db); ctx.fillStyle = db > redFrom ? '#e78196' : '#b7cbd7';
            ctx.textAlign = fraction(db) < .08 ? 'left' : fraction(db) > .92 ? 'right' : 'center';
            ctx.fillText(String(Math.round(db)), cx + Math.cos(a) * labelRadius, cy + Math.sin(a) * labelRadius + 3);
        }
        const a = angle(displayed); ctx.strokeStyle = '#eef4ff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * needleRadius, cy + Math.sin(a) * needleRadius); ctx.stroke();
        if (active && Number.isFinite(peakDb)) {
            const peakAngle = angle(peakDb); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(peakAngle) * peakInnerRadius, cy + Math.sin(peakAngle) * peakInnerRadius);
            ctx.lineTo(cx + Math.cos(peakAngle) * peakOuterRadius, cy + Math.sin(peakAngle) * peakOuterRadius); ctx.stroke();
        }
    }
}
