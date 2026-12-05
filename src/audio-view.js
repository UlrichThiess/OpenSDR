import { t, tr, locale } from './i18n.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function canvasContext(canvas) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
    const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = '9px ui-monospace, monospace'; ctx.lineWidth = 1;
    return { ctx, width, height };
}

export function initAudioView(analysis, mode, onChange) {
    const button = document.getElementById('audio-meter');
    const meter = document.getElementById('audio-meter-canvas');
    const spectrum = document.getElementById('audio-spectrum');
    const value = document.getElementById('audio-level-value');
    const type = document.getElementById('audio-meter-mode');
    type.value = mode;
    const levelFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    const updateButton = () => {
        const label = type.value === 'needle' ? t('Pegelanzeige: Zeiger. Klicken für Balken.') : t('Pegelanzeige: Balken. Klicken für Zeiger.');
        button.title = label; button.setAttribute('aria-label', label);
    };
    updateButton();
    button.addEventListener('click', () => { type.value = type.value === 'needle' ? 'bar' : 'needle'; updateButton(); onChange(); paint(); });
    let displayed = -60, last = 0;
    function paint(now = performance.now()) {
        const reading = analysis.read(now);
        const target = reading.active ? clamp(reading.rmsDb, -60, 0) : -60;
        const dt = last ? Math.min(.25, (now - last) / 1000) : .1; last = now;
        displayed += (target - displayed) * (1 - Math.exp(-dt / .10));
        value.textContent = reading.active && reading.rmsDb > -100 ? `${levelFormat.format(reading.rmsDb)} dBFS` : '−∞ dBFS';
        button.classList.toggle('clipped', reading.clipped);
        const gauge = canvasContext(meter);
        if (gauge) {
            const { ctx, width: w, height: h } = gauge;
            if (type.value === 'bar') {
                const left = 9, span = w - 18, y = h / 2 - 9;
                const gradient = ctx.createLinearGradient(left, 0, w - 9, 0);
                gradient.addColorStop(0, '#258ac2'); gradient.addColorStop(.65, '#60e1bc'); gradient.addColorStop(.88, '#ecc45c'); gradient.addColorStop(1, '#f26962');
                ctx.fillStyle = '#203341'; ctx.fillRect(left, y, span, 18);
                ctx.fillStyle = gradient; ctx.fillRect(left, y, span * (displayed + 60) / 60, 18);
                for (let i = 1; i < 30; i++) { ctx.fillStyle = '#0c1826'; ctx.fillRect(left + span * i / 30, y, 2, 18); }
                for (const db of [-60, -40, -20, 0]) {
                    const x = left + span * (db + 60) / 60;
                    ctx.fillStyle = '#a4bbcb'; ctx.textAlign = db === -60 ? 'left' : db === 0 ? 'right' : 'center'; ctx.fillText(String(db), x, y + 34);
                }
                if (reading.active) { ctx.fillStyle = '#fff'; ctx.fillRect(left + span * (clamp(reading.peakDb, -60, 0) + 60) / 60 - 1, y - 3, 2, 24); }
            } else {
                const cx = w / 2, cy = h - 6, radius = Math.min(w * .47, (h - 12) / 1.02);
                const angle = db => Math.PI * (1.18 + (db + 60) / 60 * .64);
                for (const [from, to, color] of [[-60, -12, '#5bcdbd'], [-12, -3, '#e8c15d'], [-3, 0, '#ed7167']]) {
                    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, radius * .82, angle(from), angle(to)); ctx.stroke();
                }
                for (const db of [-60, -40, -20, -10, 0]) {
                    const a = angle(db); ctx.strokeStyle = '#b7cbd7'; ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * radius * .78, cy + Math.sin(a) * radius * .78); ctx.lineTo(cx + Math.cos(a) * radius * .87, cy + Math.sin(a) * radius * .87); ctx.stroke();
                    ctx.fillStyle = '#a4bbcb'; ctx.textAlign = 'center'; ctx.fillText(String(db), cx + Math.cos(a) * radius * 1.02, cy + Math.sin(a) * radius * 1.02 + 3);
                }
                const a = angle(displayed); ctx.strokeStyle = '#f2f7fb'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * radius * .77, cy + Math.sin(a) * radius * .77); ctx.stroke();
                ctx.fillStyle = '#67d6c5'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
            }
        }
        const plot = canvasContext(spectrum);
        if (!plot) return;
        const { ctx, width: w, height: h } = plot;
        const left = 27, right = w - 5, top = 7, bottom = h - 20, span = right - left;
        const maximum = Math.min(20000, analysis.sampleRate / 2), minimum = 50;
        const xAt = hz => left + Math.log(hz / minimum) / Math.log(maximum / minimum) * span;
        const yAt = db => top + (1 - (clamp(db, -90, 0) + 90) / 90) * (bottom - top);
        for (const db of [-90, -60, -30, 0]) {
            const y = yAt(db); ctx.strokeStyle = '#24394b'; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
            ctx.fillStyle = '#91aebe'; ctx.textAlign = 'right'; ctx.fillText(String(db), left - 4, y + 3);
        }
        let labelLeft = Infinity;
        for (const hz of [20000, 10000, 1000, 100].filter(hz => hz <= maximum)) {
            const x = xAt(hz); ctx.strokeStyle = '#24394b'; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
            const label = hz >= 1000 ? `${hz / 1000}k` : String(hz), width = ctx.measureText(label).width;
            const start = hz === maximum ? x - width : x - width / 2;
            if (start + width + 5 > labelLeft) continue;
            ctx.fillStyle = '#91aebe'; ctx.textAlign = 'left'; ctx.fillText(label, start, h - 5); labelLeft = start;
        }
        if (!reading.active) { spectrum.setAttribute('aria-label', t('Audiospektrum')); return; }
        let peakDb = -Infinity, peakHz = 0;
        ctx.beginPath();
        for (let x = 0; x <= Math.floor(span); x++) {
            const hz = minimum * (maximum / minimum) ** (x / span);
            const nextHz = minimum * (maximum / minimum) ** ((x + 1) / span);
            const bin = clamp(Math.round(hz * analysis.size / analysis.sampleRate), 1, reading.spectrum.length - 1);
            const end = clamp(Math.round(nextHz * analysis.size / analysis.sampleRate), bin, reading.spectrum.length - 1);
            let level = -120;
            for (let i = bin; i <= end; i++) {
                level = Math.max(level, reading.spectrum[i]);
                if (reading.spectrum[i] > peakDb) { peakDb = reading.spectrum[i]; peakHz = i * analysis.sampleRate / analysis.size; }
            }
            if (!x) ctx.moveTo(left, yAt(level)); else ctx.lineTo(left + x, yAt(level));
        }
        ctx.strokeStyle = '#68e1cf'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.lineTo(right, bottom); ctx.lineTo(left, bottom); ctx.closePath();
        const gradient = ctx.createLinearGradient(0, top, 0, bottom); gradient.addColorStop(0, '#3da7dc66'); gradient.addColorStop(1, '#3da7dc08'); ctx.fillStyle = gradient; ctx.fill();
        spectrum.setAttribute('aria-label', peakDb > -100 ? tr`Audiospektrum: Maximum bei ${Math.round(peakHz)} Hz` : t('Audiospektrum'));
    }
    return { paint };
}
