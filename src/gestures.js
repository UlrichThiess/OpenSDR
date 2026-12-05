// Rad-/Trackpad-Ereignisse sammeln statt jeden Impuls als Zoomstufe auszuwerten.
export class WheelZoom {
    constructor() { this.amount = 0; this.direction = 0; this.lastEvent = -Infinity; this.lastStep = -Infinity; }
    consume({ deltaY, deltaX = 0, deltaMode = 0 }, now) {
        if (!Number.isFinite(deltaY) || !deltaY || Math.abs(deltaX) > Math.abs(deltaY)) return 0;
        const direction = Math.sign(deltaY);
        if (now - this.lastEvent > 500 || direction !== this.direction) this.amount = 0;
        this.lastEvent = now; this.direction = direction;
        if (now - this.lastStep < 300) { this.amount = 0; return 0; }
        const pixels = Math.abs(deltaY) * (deltaMode === 1 ? 40 : deltaMode === 2 ? 120 : 1);
        this.amount += Math.min(100, pixels);
        if (this.amount < 120) return 0;
        this.amount = 0; this.lastStep = now;
        return -direction * .5;
    }
}

export function contrastFromDrag(initial, deltaY, height) {
    return Math.max(50, Math.min(200, Math.round(initial - deltaY * 150 / Math.max(60, height))));
}

// Links den Verlauf verschieben, rechts die Skala nach oben aufziehen.
export function levelOffsetFromDrag(initial, deltaY, height, range) {
    return Math.max(-120, Math.min(120, Math.round(initial + deltaY / Math.max(60, height) * range)));
}

export function snrMaxFromDrag(initial, deltaY, height) {
    return Math.max(10, Math.min(120, Math.round(initial * 2 ** (-deltaY / Math.max(60, height)))));
}
