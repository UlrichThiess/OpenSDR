// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { wfaxSpan } from './wfax/channels.js';

// Reihenfolge entspricht den Bits 16..14 von Tunerregister 0 des RSPduo.
export const rspWidths = [200000, 300000, 600000, 1536000, 5000000, 6000000, 7000000, 8000000];

// R820T2/R860, symmetrische Durchlassbereiche. Breite und korrigierte ZF in kHz,
// Register 0x0a, 0x0b, 0x1e. Messwerte nach IFi und r82xx_set_bandwidth aus
// https://github.com/librtlsdr/librtlsdr/blob/master/src/tuner_r82xx.c (GPL-2.0-or-later).
export const rtlFilters = [
    [290,1925,15,0xe7], [375,1857,15,0xe8], [420,2121,15,0xd7], [470,1788,15,0xe9],
    [600,1706,15,0xea], [860,1558,15,0xeb], [950,2205,15,0x88], [1100,2125,15,0x89],
    [1200,1350,15,0xee], [1300,2043,15,0x8a], [1500,1276,15,0xef,0x60], [1600,1900,15,0x8b],
    [1750,1412,15,0xcf,0x60], [1800,1400,15,0xaf], [1950,1530,15,0x8f,0x60],
    [2200,1600,15,0x8f], [3000,2000,4,0x8f], [5000,3570,11,0x6b],
    [6000,3570,16,0x6b,0x60], [7000,4570,16,0x2a,0x60], [8000,4570,16,0x0b,0x60]
];
export const rtlWidths = rtlFilters.map(row => row[0]*1000);
export const hardwareWidths = source => source === 'sdrplay' ? rspWidths : rtlWidths;
export const validHardwareWidth = value => value === 0 || rspWidths.includes(value) || rtlWidths.includes(value);

// Ein oberes/unteres Seitenband reicht von der Mitte aus bis zur vollen Filterbreite.
export function channelSpan(mode, width) {
    if (mode==='WFAX') return 2*wfaxSpan(0,width).high;
    return /^(USB|LSB|FT4|FT8|SSTV)/.test(mode) ? 2*width : width;
}
export function hardwareWidth(source, manual, span) {
    const widths = hardwareWidths(source);
    if (widths.includes(manual)) return manual;
    return widths.find(width => width >= span) ?? widths.at(-1);
}

// Gleicher 1-kHz-Ausschnitt fuer CW bei fester und automatischer Abtastrate.
export const maxRfZoom = reference => Math.max(1, reference / 1000);

// Bei einem verschobenen Fenster muss auch der weiter entfernte Rand in die FFT passen.
export function windowSpan(center, bounds) {
    return Math.ceil(2*Math.max(center-bounds.min, bounds.max-center) - .01);
}
export function rateForWindow(rates, center, bounds, minimum = 0) {
    const needed = Math.max(minimum, windowSpan(center, bounds));
    return Number(rates.find(rate => Number(rate) >= needed-.01) ?? rates.at(-1));
}
export function tuningOffset(rate, width, span) {
    const shift = Math.floor(rate / 32);
    return span + 2*shift <= Math.min(rate,width) ? shift : 0;
}
