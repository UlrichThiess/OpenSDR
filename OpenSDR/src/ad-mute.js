export const containsAdvertisement = text => typeof text === 'string' && /(?:^|[^\p{L}\p{N}_])werbung(?=$|[^\p{L}\p{N}_])/iu.test(text);

export function nextHalfHour(time) {
    const date = new Date(time);
    // Minuten bis zur naechsten lokalen :00/:30-Grenze; vergangene
    // Stunden beim Wechsel der Sommerzeit nicht nochmals anwaehlen.
    return time + (30 - date.getMinutes() % 30) * 60000 - date.getSeconds() * 1000 - date.getMilliseconds();
}

export class AdMute {
    constructor({ enabled = false, now = Date.now, schedule = setTimeout, cancel = clearTimeout, onChange = () => {} } = {}) {
        // Browser-Timer ohne die AdMute-Instanz als this aufrufen.
        Object.assign(this, { enabled, now, onChange,
            schedule: (callback, delay) => schedule(callback, delay), cancel: id => cancel(id) });
        this.until = null; this.lastText = '';
    }

    get active() { return this.until !== null; }

    setEnabled(enabled) {
        this.enabled = Boolean(enabled);
        if (!this.enabled) this.release();
        this.onChange();
    }

    receive(text) {
        this.checkDeadline();
        if (!text || text === this.lastText) return;
        this.lastText = text;
        if (!this.enabled || this.active || !containsAdvertisement(text)) return;
        this.until = nextHalfHour(this.now());
        this.armTimer(); this.onChange();
    }

    armTimer() {
        if (this.timer !== undefined) this.cancel(this.timer);
        this.timer = this.schedule(() => { this.timer = undefined; this.checkDeadline(); if (this.active) this.armTimer(); }, Math.max(0, this.until - this.now()));
        this.timer?.unref?.();
    }

    checkDeadline() {
        if (this.active && this.now() >= this.until) this.release();
    }

    release() {
        if (this.timer !== undefined) this.cancel(this.timer);
        this.timer = undefined;
        if (!this.active) return;
        this.until = null; this.onChange();
    }

    reset() { this.lastText = ''; this.release(); }
}
