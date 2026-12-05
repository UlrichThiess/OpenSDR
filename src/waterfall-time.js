// Zeitmarken getrennt von den Signalpixeln halten: Abstimmen verschiebt keine Uhrzeiten.
export class WaterfallTimeline {
    constructor() { this.reset(); }
    reset() { this.last = null; this.markers = []; }
    resize(oldHeight, height) {
        if (oldHeight > 0) for (const marker of this.markers) marker.y *= height / oldHeight;
    }
    advance(rows, height, utc) {
        if (this.last === null) this.last = utc;
        if (!rows) return;
        for (const marker of this.markers) marker.y += rows;
        // Nach Pausen keine alten Zeitgrenzen auf wenige neue Zeilen zusammendruecken.
        if (utc > this.last && utc - this.last <= 1000) {
            const boundary = Math.floor(utc / 5000) * 5000;
            if (boundary > this.last) this.markers.unshift({ utc: boundary, y: (utc - boundary) / (utc - this.last) * rows });
        }
        this.markers = this.markers.filter(marker => marker.y < height);
        this.last = utc;
    }
}

export function paintWaterfallTimeline(canvas, timeline, ratio = 1) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `${9 * ratio}px ui-monospace, monospace`;
    ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
    for (const marker of timeline.markers) {
        const y = Math.round(marker.y);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, y, canvas.width, .5 * ratio);
        if (y < 12 * ratio) continue;
        const label = new Date(marker.utc).toISOString().slice(11, 19);
        const width = ctx.measureText(label).width + 6 * ratio;
        ctx.fillStyle = '#07121bd9'; ctx.fillRect(0, y - 12 * ratio, width, 11 * ratio);
        ctx.fillStyle = '#ffffff'; ctx.fillText(label, 3 * ratio, y - 2 * ratio);
    }
    // Letzte sichtbare Zeitmarke auch fuer assistive Technik und UI-Pruefung.
    canvas.dataset.utc = timeline.markers[0] ? new Date(timeline.markers[0].utc).toISOString() : '';
}
