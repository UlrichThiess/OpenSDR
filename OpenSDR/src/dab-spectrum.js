// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { DAB_RATE } from './dab.js';

const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

// Leere und schwache Kanaele frueh ueberspringen. Ein Treffer braucht weiterhin
// DAB-Synchronisation. DC und schmale Stoertraeger zaehlen nicht.
export class DabSpectrumProbe {
    constructor() { this.elapsed = 0; this.measured = 0; this.frames = 0; this.power = null; this.done = false; }
    observe(spectrum, seconds, rate = DAB_RATE) {
        if (this.done || rate !== DAB_RATE || !Number.isFinite(seconds) || seconds <= 0) return null;
        this.elapsed += seconds;
        // Die ersten USB-Bloecke nach dem Tuning nicht bewerten.
        if (this.elapsed < .15 + 1e-9) return null;
        if (spectrum.length < 512 || spectrum.some(value => Number.isNaN(value) || value === Infinity)) return null;
        if (this.power?.length !== spectrum.length) {
            // Aufloesungswechsel im Diagramm darf einen laufenden Suchlauf nicht blockieren.
            this.power = new Float64Array(spectrum.length); this.frames = 0; this.measured = 0;
        }
        for (let i = 0; i < spectrum.length; i++) this.power[i] += 10 ** (spectrum[i] / 10);
        this.frames++; this.measured += seconds;
        if (this.frames < 3 || this.measured + 1e-9 < .15) return null;
        this.done = true;
        const inner = Array.from({ length: 12 }, () => []), edges = [[], []];
        for (let i = 0; i < this.power.length; i++) {
            // Unverschobene FFT: positive Frequenzen zuerst, negative in Haelfte 2.
            const hz = (i < this.power.length / 2 ? i : i - this.power.length) * rate / this.power.length;
            const offset = Math.abs(hz), side = hz < 0 ? 0 : 1;
            if (offset >= 100000 && offset < 700000) inner[side * 6 + Math.floor((offset - 100000) / 100000)].push(this.power[i]);
            // Knapp ausserhalb des DAB-Bandes; Nyquist-Rand und Nachbarkanal meiden.
            if (offset >= 815000 && offset <= 880000) edges[side].push(this.power[i]);
        }
        const noise = Math.min(...edges.map(median));
        const bands = inner.map(median);
        if (noise === 0) return bands.some(value => value > 0) ? 'candidate' : 'empty';
        if (!(noise > 0) || bands.some(value => !Number.isFinite(value))) return 'uncertain';
        const lift = bands.map(value => 10 * Math.log10(value / noise));
        // Schnellsuche: schwache und nur teilweise belegte Baender nicht weiter abwarten.
        return median([...lift]) >= 3 && lift.filter(value => value >= 2).length >= 9 ? 'candidate' : 'empty';
    }
}
