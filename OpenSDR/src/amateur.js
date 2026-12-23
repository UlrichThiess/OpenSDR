import { ftWindows } from './ft8/modes.js';
import { MAX_HZ } from './frequency.js';
import { bands } from './bands.js';
import { locatorCenter } from './locator.js';

// Weltweite Empfangsbereiche einschliesslich regionaler Erweiterungen.
// Sie aendern weder den nationalen Bandplan noch die Favoriten.
const extensions = {
    '160':[1.8,2], '80':[3.5,4], '60':[5.1,5.5], '40':[7,7.3], '6':[50,54],
    '2':[144,148], '70cm':[420,450], '13cm':[2300,2450], '9cm':[3300,3500], '4mm':[75000,81000]
};
const worldwide = bands.filter(b => b.group === 'ham').map(b => {
    const id = b.id.slice(4), range = extensions[id];
    return { ...b, id, ...range && { low:range[0]*1e6, high:range[1]*1e6 } };
});
for (const [id,name,low,high] of [['8','8 m',40,45], ['125','1,25 m',219,225], ['33cm','33 cm',902,928]]) {
    worldwide.push({ id, name, low:low*1e6, high:high*1e6, mode:'USB' });
}
export const catalogBands = ['beacons','dx'].flatMap(group => worldwide.map(b => ({
    ...b, group, id:group + '-' + b.id, mode:group === 'beacons' ? 'CW' : b.mode, catalog:true
})));
// Zusaetzliche Empfangsfrequenzen der Senderliste. Kein Eingriff in
// die nationalen Bandplaene oder den Abstimmbereich des Empfaengers.
export const ftCatalogBands = worldwide.filter(b => (b.low > MAX_HZ || b.id === '8') &&
    ftWindows.some(w => w.hz >= b.low && w.hz < b.high)).map(b => ({
        ...b, id:'ham-'+b.id, group:'ham', catalog:true,
        ...(b.id === '8' ? { tuneHz:40680000, mode:'FT8' } : {})
    }));
catalogBands.push(...ftCatalogBands);
// Eigene Verzeichnisse duerfen die normale Bandautomatik nicht verdraengen.
for (const [group, id, name, low, high, mode] of [
    ['sat','hf','HF',100000,29999999,'USB'], ['sat','vhf','VHF',30000000,299999999,'NBFM'],
    ['sat','uhf','UHF',300000000,999999999,'NBFM'], ['sat','l','L-Band',1000000000,1766000000,'USB'],
    ['fax','lf','LF',100000,299999,'USB'], ['fax','hf','HF',1500000,30000000,'USB'],
    ['drm','mw','MW',500000,1705000,'AM'], ['drm','hf','HF',2300000,30000000,'AM']
]) catalogBands.push({group,id:group+'-'+id,name,low,high,mode,catalog:true});
export const isCatalog = area => ['beacons','dx','sat','fax','drm'].includes(area);
export const inAmateurBand = ({min, max}) => worldwide.some(b => min <= b.high && max >= b.low);

export function beaconRows(records = []) {
    return records.map(([hz,station,locator,source,keying,place,slot,off]) => {
        const position = locatorCenter(locator);
        // Bei fehlender Modulationsangabe CW nur als Empfangsvorgabe verwenden.
        const format = /^A1A?$/.test(keying) ? 'CW' : keying || '';
        const mode = format === 'FM' ? 'NBFM' : /^(WSPR|MT63|PI4|JT|FT)/.test(format) ? 'USB' : 'CW';
        return {
            station, local:true, band:'beacons', khz:hz / 1000, source, slot, off, format, mode,
            width:mode === 'CW' ? 50 : mode === 'NBFM' ? 12500 : 2700, language:off ? format + ' · OFF' : format, grid:locator,
            aliases:['Bake Beacon', locator, source, source === 'NCDXF' ? 'IBP IARU' : ''].join(' '),
            sites:position || place ? [{ ...position, place, approx:true }] : []
        };
    });
}

export const ibpFrequencies = [14100000,18110000,21150000,24930000,28200000];
export const ibpSlot = date => Math.floor(date.getTime() / 10000) % 18 * 10;
