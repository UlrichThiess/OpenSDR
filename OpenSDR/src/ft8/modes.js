export const isFtMode = mode => mode === 'FT8' || mode === 'FT4';

// USB-Abstimmfrequenzen in kHz. Die Quellen und regionalen
// Abweichungen sind in BANDPLAN.md aufgefuehrt.
const ft8 = [
    1840, 3573, 5357, 7074, 10136, 14074, 18100, 21074, 24915, 28074, 40680, 50313, 50323, 70100, 70154, 70190, 144174,
    222174, 432174, 1296174, 2304174, 2320174, 3456174, 5760174, 10368174, 24192174
];
const ft4 = [1843, 3575, 5357, 7047.5, 10140, 14080, 18104, 21140, 24919, 28180, 50318, 144150, 144170, 432170, 1296170];

// Auf gemeinsamen USB-Abstimmfrequenzen bekommen beide Decoder
// dieselben Audiodaten, unabhaengig vom gewaehlten Listeneintrag.
const sharedHz = new Set(ft4.filter(khz => ft8.includes(khz)).map(khz => khz * 1000));
export function ftDecodeModes(mode, hz) {
    if (!isFtMode(mode)) return [];
    return sharedHz.has(hz) ? ['FT4', 'FT8'] : [mode];
}

export const ftWindows = [
    ...ft8.map(khz => ({ hz: khz * 1000, mode: 'FT8' })),
    ...ft4.map(khz => ({ hz: khz * 1000, mode: 'FT4' }))
].sort((a, b) => a.hz - b.hz);

// Auf 80 m beginnt FT4 bereits 2 kHz ueber FT8. Das Abstimmziel
// behaelt seine volle USB-Breite, die sichtbaren Abschnitte enden
// am naechsten Einstieg. Gleiche Frequenzen bleiben eine Auswahl.
export function ftWindowEnd(hz) {
    return ftWindows.find(w => w.hz > hz && w.hz < hz + 3000)?.hz ?? hz + 3000;
}
