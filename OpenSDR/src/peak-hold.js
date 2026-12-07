// Gemeinsame Spitzenlinie fuer HF- und Audiospektrum.
export class PeakHold {
    constructor(size) {
        this.peaks = new Float32Array(size);
        this.peakRemaining = new Float64Array(size);
        this.resetPeaks();
    }
    resetPeaks() { this.peaks.fill(-Infinity); this.peakRemaining.fill(0); }
    setPeakDuration(seconds) {
        const duration = [10, 20, 30, Infinity].includes(seconds) ? seconds : 0;
        if (duration === this.peakSeconds) return;
        if (!duration || !this.peakSeconds) this.resetPeaks();
        else this.peakRemaining.fill(duration);
        this.peakSeconds = duration;
    }
    updatePeak(index, target, elapsed) {
        const duration = this.peakSeconds;
        if (!duration) return;
        if (duration === Infinity) this.peaks[index] = Math.max(this.peaks[index], target);
        else if (target >= this.peaks[index] || this.peakRemaining[index] <= elapsed) {
            this.peaks[index] = target;
            this.peakRemaining[index] = duration;
        } else {
            // Echte verstrichene Zeit nutzen, auch nach Hintergrund-Tab-Pausen.
            this.peaks[index] += (target - this.peaks[index]) * elapsed / this.peakRemaining[index];
            this.peakRemaining[index] -= elapsed;
        }
    }
}
