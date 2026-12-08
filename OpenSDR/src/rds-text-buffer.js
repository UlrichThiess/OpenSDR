// Radiotext erst nach RT+-Zuordnung anzeigen. Ohne angekuendigten RT+-Dienst
// bleibt eine kurze Wartezeit fuer spaet eintreffende ODA-Kennungen.
export class RdsTextBuffer {
    constructor({ delay = 3000, limit = 10, now = Date.now, schedule = setTimeout, cancel = clearTimeout, onText = () => {}, onChange = () => {} } = {}) {
        // Browser-Timer ohne die RdsTextBuffer-Instanz als this aufrufen.
        Object.assign(this, { delay, limit, now, onText, onChange,
            schedule: (callback, wait) => schedule(callback, wait), cancel: id => cancel(id) });
        this.reset();
    }

    reset() {
        this.stopTimer();
        this.rows = []; this.pending = new Map(); this.music = new Set(); this.classified = new Set();
        this.lastText = ''; this.sequence = 0; this.detected = false; this.enabled = true;
    }

    stopTimer() {
        if (this.timer !== undefined) this.cancel(this.timer);
        this.timer = undefined;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        this.stopTimer();
        if (enabled) this.armTimer();
    }

    update(data) {
        if (!this.enabled) return this.rows;
        if (typeof data.rtPlusDetected === 'boolean') this.detected = data.rtPlusDetected;
        for (const text of data.rtPlus?.classifiedTexts || []) this.classified.add(text);
        for (const text of data.rtPlus?.musicTexts || []) this.music.add(text);
        this.rows = this.rows.filter(row => !this.music.has(row.text));
        const text = data.textComplete ? data.text?.trim() : '';
        if (text && text !== this.lastText) {
            this.lastText = text;
            const time = this.now();
            this.onText(text);
            this.pending.delete(text);
            this.pending.set(text, { text, time, source: data.textSource || '', order: ++this.sequence, readyAt: time + this.delay });
        }
        // Fehlerhafte oder fehlende RT+-Tags duerfen keinen unbegrenzten
        // Vorrat unklassifizierter Texte erzeugen.
        while (this.pending.size > 64) this.pending.delete(this.pending.keys().next().value);
        this.flush();
        this.armTimer();
        return this.rows;
    }

    flush() {
        const time = this.now();
        for (const [text, entry] of this.pending) {
            if (this.music.has(text)) { this.pending.delete(text); continue; }
            if (!this.classified.has(text) && (this.detected || time < entry.readyAt)) continue;
            this.pending.delete(text);
            this.rows = this.rows.filter(row => row.text !== text);
            this.rows.push({ text, time: entry.time, order: entry.order, ...(entry.source ? { source: entry.source } : {}) });
        }
        this.rows.sort((a, b) => b.order - a.order);
        this.rows.splice(this.limit);
    }

    armTimer() {
        this.stopTimer();
        if (!this.enabled || this.detected || !this.pending.size) return;
        const deadline = Math.min(...[...this.pending.values()].map(entry => entry.readyAt));
        this.timer = this.schedule(() => {
            this.timer = undefined;
            if (!this.enabled) return;
            this.flush(); this.armTimer(); this.onChange(this.rows);
        }, Math.max(0, deadline - this.now()));
        this.timer?.unref?.();
    }
}
