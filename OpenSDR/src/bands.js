import { stanagChannels, stanagWidth } from './stanag/channels.js';
import { hfdlFrequencies } from './hfdl/stations.js';
import { navtexWidth } from './navtex/decoder.js';
import { MIN_HZ, MAX_HZ, radioFrequency } from './frequency.js';
import { bandsForPlan } from './band-plans.js';
import { t, tr, locale } from './i18n.js';

// Eigene Zusammenstellung oeffentlicher Frequenzdaten. Quellen: BANDPLAN.md.
// Bereichsgrenzen in MHz, keine Kanalraster und keine Sendezuteilungen.
export const bandGroups = {
    ham: 'HAM · Amateurfunk', sw: 'Rundfunk', frequency: 'Frequenzbänder', broadcast: 'Rundfunk', bos: 'BOS',
    air: 'Flugfunk', marine: 'See- und Binnenfunk', personal: 'CB · Freenet · PMR', utility: 'Daten · Satelliten · SRD',
    sat: 'Satelliten', fax: 'Wetterfax', drm: 'DRM',
    pirate: 'Piratensender', dx: 'DX-Cluster'
};
const rows = [];
function add(group, entries) {
    for (const [id, name, low, high, mode = null, note = ''] of entries) {
        rows.push({ id, group, name, low: Math.round(low * 1e6), high: Math.round(high * 1e6), mode, note });
    }
}
add('ham', [
    ['ham-2200', '2200 m', .1357, .1378, 'CW'], ['ham-630', '630 m', .472, .479, 'CW'],
    ['ham-160', '160 m', 1.81, 2, 'LSB'], ['ham-80', '80 m', 3.5, 3.8, 'LSB'],
    ['ham-60', '60 m', 5.3515, 5.3665, 'USB'], ['ham-40', '40 m', 7, 7.2, 'LSB'],
    ['ham-30', '30 m', 10.1, 10.15, 'CW'], ['ham-20', '20 m', 14, 14.35, 'USB'],
    ['ham-17', '17 m', 18.068, 18.168, 'USB'], ['ham-15', '15 m', 21, 21.45, 'USB'],
    ['ham-12', '12 m', 24.89, 24.99, 'USB'], ['ham-10', '10 m', 28, 29.7, 'USB'],
    ['ham-6', '6 m', 50, 52, 'USB'], ['ham-4', '4 m', 70, 70.5, 'USB', 'Regional unterschiedlich · FreqV NB 12'],
    ['ham-2', '2 m', 144, 146, 'NBFM'], ['ham-70cm', '70 cm', 430, 440, 'NBFM'],
    ['ham-23cm', '23 cm', 1240, 1300, 'USB'], ['ham-13cm', '13 cm', 2320, 2450, 'USB'],
    ['ham-9cm', '9 cm', 3400, 3475, 'USB'], ['ham-6cm', '6 cm', 5650, 5850, 'USB'],
    ['ham-3cm', '3 cm', 10000, 10500, 'USB'], ['ham-12mm', '1,2 cm', 24000, 24250, 'USB'],
    ['ham-6mm', '6 mm', 47000, 47200, 'USB'], ['ham-4mm', '4 mm', 76000, 81000, 'USB'],
    ['ham-25mm', '2,5 mm', 122250, 123000, 'USB'], ['ham-2mm', '2 mm', 134000, 141000, 'USB'],
    ['ham-12mm-high', '1,2 mm', 241000, 250000, 'USB']
]);
add('sw', [
    ['sw-120', '120 m · Tropenband', 2.3, 2.495, 'AM', 'Tropenzone'],
    ['sw-90', '90 m · Tropenband', 3.2, 3.4, 'AM', 'Tropenzone'],
    ['sw-75', '75 m', 3.95, 4, 'AM', 'Region 1/3'],
    ['sw-60', '60 m', 4.75, 5.06, 'AM', 'Tropenzone'],
    ['sw-49', '49 m', 5.9, 6.2, 'AM'], ['sw-41', '41 m', 7.2, 7.45, 'AM'],
    ['sw-31', '31 m', 9.4, 9.9, 'AM'], ['sw-25', '25 m', 11.6, 12.1, 'AM'],
    ['sw-22', '22 m', 13.57, 13.87, 'AM'], ['sw-19', '19 m', 15.1, 15.8, 'AM'],
    ['sw-16', '16 m', 17.48, 17.9, 'AM'], ['sw-15', '15 m', 18.9, 19.02, 'AM'],
    ['sw-13', '13 m', 21.45, 21.85, 'AM'], ['sw-11', '11 m', 25.67, 26.1, 'AM']
]);
// Hoerbereiche, keine offiziellen Zuweisungen. Bei 9025 kHz nur der einzelne AM-Kanal.
add('pirate', [
    ['pirate-mw', 'Mittelwelle', 1.611, 1.8, 'AM', 'Beobachtungsbereich'],
    ['pirate-46', '46 m', 6.2, 6.4, 'AM', 'Beobachtungsbereich'],
    ['pirate-43', '43 m', 6.85, 6.99, 'AM', 'Beobachtungsbereich'],
    ['pirate-9025', radioFrequency(9025000), 9.0205, 9.0295, 'AM', 'Pirat']
]);
add('frequency', [
    ['vlf', 'Längstwelle (VLF)', .003, .03, 'CW'],
    ['lf', 'Langwelle (LF)', .03, .3, 'AM'],
    ['mf', 'Mittelwelle (MF)', .3, 3, 'AM'],
    ['vhf', 'UKW (VHF)', 30, 300],
    ['uhf', 'UHF', 300, 3000]
]);
add('broadcast', [
    ['lw', 'Langwelle (LF) Rundfunk', .1485, .2835, 'AM'], ['mw', 'Mittelwelle (MF) Rundfunk', .5265, 1.6065, 'AM'],
    ['fm', 'UKW (VHF) Rundfunk', 87.5, 108, 'WBFM'],
    ['nwr', 'NOAA Weather Radio', 162.4, 162.55, 'NBFM'],
    ['dab', 'DAB+ · Band III', 174, 240, 'DAB', ''],
    ['tv', 'DVB-T / T2 · UHF', 470, 694, 'DVB', '']
]);
add('bos', [
    ['bos-8', '8 m · BOS', 34.35, 39.85, 'NBFM', 'Nur Teilbereiche'],
    ['bos-4', '4 m · BOS', 74.205, 87.265, 'NBFM', 'Nur Teilbereiche'],
    ['bos-2', '2 m · BOS / Alarmierung', 165.2, 173.99, 'NBFM', 'Nur Teilbereiche · POCSAG nicht dekodiert'],
    ['bos-70', '70 cm · BOS', 443.59375, 449.96875, 'NBFM', 'Nur Teilbereiche'],
    ['bos-tetra-up', 'Digitalfunk · Unterband', 380, 385, null, 'TETRA · kein Decoder / keine Entschlüsselung'],
    ['bos-dmo', 'Digitalfunk · DMO', 406.1, 410, null, 'TETRA · kein Decoder / keine Entschlüsselung'],
    ['bos-tetra-down', 'Digitalfunk · Oberband', 390, 395, null, 'TETRA · kein Decoder / keine Entschlüsselung']
]);
// ADS-B nutzt gemeinsame Datenkanaele, ohne festen Senderstandort.
// Die 2 MHz sind der Anzeigeausschnitt um die jeweilige Mittenfrequenz.
const adsbPlan = [
    [978, 'ADS-B UAT (USA)', 'CPFSK', 'Universal Access Transceiver'],
    [1090, 'ADS-B 1090ES', 'PPM', 'Mode S Extended Squitter']
];
export const adsbChannels = adsbPlan.map(([mhz, station, emission, label]) => ({
    band:'adsb', khz:mhz*1000, station, alias:station, aliases:'ADSB Flugfunk Air '+label,
    local:true, mode:'ADS-B', width:2000000, rxBandwidth:2400000, emission, format:emission
}));
add('air', [
    ['air-ndb', 'NDB', .1, 1.75, 'AM'],
    ['air-nav', 'VOR / ILS · Navigation', 108, 117.975, 'AM', 'Kein Navigationsdecoder'],
    ['air-vhf', 'VHF-Sprechfunk', 117.975, 137, 'AM', 'Frequenzen, keine 8,33-kHz-Kanalnummern'],
    ['air-uhf', 'UHF-Flugfunk', 225, 400, 'AM', 'Militärisch · gemeinsam genutzter Bereich']
]);
// Ein Eintrag in der Bandwahl, zwei getrennte Empfangsfenster auf der Skala.
const adsbRanges = adsbChannels.map(({khz,width,station,emission}) => Object.freeze({
    low:khz*1000-width/2, high:khz*1000+width/2, tuneHz:khz*1000, station, emission
}));
rows.push({ id:'adsb', group:'air', name:'ADS-B', mode:'ADS-B', tuneHz:1090e6,
    low:adsbRanges[0].low, high:adsbRanges.at(-1).high, ranges:Object.freeze(adsbRanges),
    note:adsbRanges.map(r => r.station+' '+r.emission).join(' · ') });
add('marine', [
    ['marine-vhf', 'UKW-See- und Binnenfunk', 156, 162.05, 'NBFM', 'Sprechfunk und Datenkanäle'],
    ['marine-ais', 'AIS 1 / AIS 2', 161.9625, 162.0375, 'AIS', '161,975 / 162,025 MHz · GMSK · 9600 bit/s'],
]);
const hfdlRanges = hfdlFrequencies.map(tuneHz=>Object.freeze({low:tuneHz,high:tuneHz+2999,tuneHz}));
rows.push({ id:'air-hfdl', group:'air', compactRange:true, name:'HFDL', mode:'HFDL', tuneHz:8942000,
    low:hfdlRanges[0].low, high:hfdlRanges.at(-1).high, ranges:Object.freeze(hfdlRanges),
    note:'High Frequency Data Link · USB · 300–1800 bit/s' });
const stanagRanges = stanagChannels.map(({hz:tuneHz,side})=>Object.freeze(side==='LSB'
    ? {low:tuneHz-stanagWidth+1,high:tuneHz,tuneHz} : {low:tuneHz,high:tuneHz+stanagWidth-1,tuneHz}));
rows.push({ id:'utility-stanag', group:'utility', compactRange:true, name:'STANAG 4285', mode:'STANAG', tuneHz:4295000,
    low:stanagRanges[0].low, high:stanagRanges.at(-1).high, ranges:Object.freeze(stanagRanges),
    note:'USB / LSB · 2400 Bd · ITA2 / ASCII' });
const navtexRanges = [424000,486000,490000,518000,4209500].map(tuneHz=>Object.freeze({
    low:tuneHz-navtexWidth/2, high:tuneHz+navtexWidth/2, tuneHz
}));
rows.push({ id:'marine-navtex', group:'marine', name:'NAVTEX', mode:'NAVTEX', tuneHz:518000,
    low:navtexRanges[0].low, high:navtexRanges.at(-1).high, ranges:Object.freeze(navtexRanges),
    note:'SITOR-B · 100 Bd · 170 Hz' });
add('personal', [
    ['cb', 'CB · 11 m', 26.565, 27.405, 'NBFM', 'DE: Kanalmitten 1–80 · auch AM/SSB'],
    ['freenet', 'Freenet', 149.01875, 149.11875, 'NBFM', 'Deutschland'],
    ['pmr', 'PMR446', 446, 446.2, 'NBFM', 'Analoge und digitale Kanäle'],
    ['lpd', 'LPD433', 433.05, 434.79, 'NBFM', 'Gemeinsam mit SRD/Amateurfunk']
]);
add('utility', [
    ['weather-vhf', 'Wettersatelliten · VHF', 137, 138, null, 'Kein Bilddecoder'],
    ['weather-sondes', 'Wettersonden', 400.15, 406, null, 'Digital · kein Sondendecoder'],
    ['srd-433', 'SRD · 433 MHz', 433.05, 434.79, null, 'Sensoren / Fernbedienungen · kein Datendecoder'],
    ['srd-868', 'SRD · 868 MHz', 863, 870, null, 'Teilbereiche für verschiedene Anwendungen'],
    ['gnss-l1', 'GNSS · L1/E1-Bereich', 1559, 1610, null, 'Satellitennavigation · kein GNSS-Decoder'],
    ['weather-l', 'Wettersatelliten · L-Band', 1690, 1710, null, 'Digital · kein Bilddecoder']
]);
// Ein gemeinsamer Ausschnitt mit zwei Rundfunkzuweisungen und dem Zeitzeichendienst.
const tropical = rows.find(row => row.id === 'sw-60');
tropical.timeSignals = Object.freeze({ low: 4995000, high: 5005000 });
export function inBroadcastBand(band, hz) {
    if (band.id === 'lf' && hz === band.low) return false; // 30 kHz gehoeren noch zu VLF.
    if (band.ranges) return band.ranges.some(r => hz >= r.low && hz <= r.high);
    const gap = band.timeSignals;
    return hz >= band.low && hz <= band.high && (!gap || hz <= gap.low || hz >= gap.high);
}
export const bands = Object.freeze(rows.map(Object.freeze));
export const frequencyBands = new Map(bands.filter(band => band.group === 'frequency').map(band => [band.id, band]));
// Ein Frequenzband darf ueber die Geraetegrenze hinausreichen, wenn seine Mitte abstimmbar ist.
export const bandAvailable = band => band.low >= MIN_HZ && (band.high <= MAX_HZ ||
    (band.group === 'frequency' && bandCenter(band) <= MAX_HZ));
export function bandRange(band) {
    if (band.ranges && !band.compactRange) return band.ranges.map(r => radioFrequency(r.tuneHz)).join(' / ');
    return radioFrequency(band.low) + '–' + radioFrequency(band.high);
}
export function bandName(band) {
    const segment = band.segment ? tr` · Teil ${band.segment}` : '';
    return (t(band.name) + segment).replaceAll(' · ', ' ');
}
export function matchingBands(group, query = '', region = '1', country = 'DE') {
    const words = query.toLocaleLowerCase(locale).trim().split(/\s+/).filter(Boolean);
    return bandsForPlan(bands, region, country).filter((band) => bandAvailable(band) && (group === 'all' || group === band.group) && words.every((word) =>
        `${bandGroups[band.group]} ${t(bandGroups[band.group])} ${band.name} ${bandName(band)} ${bandRange(band)} ${band.note} ${t(band.note)}`.toLocaleLowerCase(locale).includes(word)));
}
export const bandCenter = band => band.tuneHz ?? Math.round((band.low + band.high) / 2);
export function bandSettings(band, sampleRate, maxFactor = 32) {
    if (!bandAvailable(band)) return null;
    const window = band.ranges?.find(r => r.tuneHz === bandCenter(band)) || band;
    const span = (window.high - window.low) * 1.1;
    return { hz: bandCenter(band), mode: band.mode,
        zoom: Math.max(0, Math.min(Math.log2(maxFactor), Math.floor(Math.log2(sampleRate / span) * 2) / 2)),
        partial: span > sampleRate };
}

// Bei ueberlappenden Baendern zuerst den Dienst, danach den engeren Bereich verwenden.
export function bandForStation(bands, hz, mode, kind) {
    const service = { STANAG: 'utility-stanag', HFDL: 'air-hfdl', DAB: 'dab', DVB: 'tv', WBFM: 'fm' }[mode];
    const priority = b => b.group === 'frequency' ? (kind === b.id || kind === b.group ? 5 : 0) :
        service === b.id ? 4 : kind === b.group || kind === b.id ? 3 :
        b.group === 'pirate' ? 0 : b.mode === mode && mode ? 2 : 1;
    let best, score = -1;
    for (const band of bands) {
        if (band.id === 'air-ndb' && kind !== band.id) continue;
        if (band.catalog && kind !== band.group && kind !== band.id) continue;
        if (!inBroadcastBand(band, hz) && !(kind === 'time' && band.timeSignals && hz > band.timeSignals.low && hz < band.timeSignals.high)) continue;
        if (band.group === 'pirate' && kind && kind !== 'pirate' && kind !== band.id) continue;
        const rank = priority(band);
        if (rank > score || (rank === score && band.high - band.low < best.high - best.low)) {
            best = band;
            score = rank;
        }
    }
    return best;
}
