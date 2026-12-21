// Frequenzen in Hz fuer den Empfang beider Relaisseiten. Die API-Zugangsdaten und Freitexte der Betreiber bleiben lokal.
import { distanceKm, locatorCenter, normalizeLocator } from '../src/locator.js';
import { countries } from '../src/band-plans.js';
import accessData from './repeater-access.json' with { type:'json' };
import regional from './repeaters-fr-ch.json' with { type:'json' };
import review from './repeater-review.json' with { type:'json' };

const bands = [[28,29.7],[50,54],[70,70.5],[144,148],[220,225],[420,450],[902,928],[1240,1325]];
export const inBand = hz => Number.isSafeInteger(hz) && bands.some(([lo,hi]) => hz >= lo*1e6 && hz <= hi*1e6);
// Keine ueberlappenden 12,5-kHz-Kanaele als Duplexpaar importieren.
// Absolute Eingaben speichern. Eine feste Bandablage waere bei Crossband falsch.
export function inputFrequencies(output, ...lists) {
    return [...new Set(lists.flat().filter(hz => inBand(hz) && Math.abs(hz - output) >= 12500))];
}

const key = (hz,call,country) => [hz,call,country].join('/');
const byFrequency = (a,b) => a[0]-b[0] || a[1].localeCompare(b[1],'en');
const clean = value => String(value ?? '').replace(/[<>\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim();
const position = (lat,lon) => Number.isFinite(lat) && Number.isFinite(lon) &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0);
const formats = new Map([
    ['FM','FM'],['FM-FUNKNETZ','FM'],['NFM','FM'],['C4FM','C4FM'],['YSF','C4FM'],
    ['DSTAR','D-STAR'],['D-STAR','D-STAR'],['DMR','DMR'],['TETRA','TETRA'],
    ['M17','M17'],['NXDN','NXDN'],['P25','P25']
]);

// Abgleich mit den Ortsverbaenden (Quellen in BANDPLAN.md). Ein altes
// Rufzeichen gilt nur auf der angegebenen Ausgabe, nie fuer den ganzen Standort.
const local = [
    { hz:439175000, call:'DB0DB', place:'Hochblauen, Aussichtsturm', format:'FM/C4FM', alias:'DB0YE', club:'DARC A47' },
    { hz:438700000, call:'DB0FRG', place:'Freiburg/Schauinsland', format:'FM', club:'DARC A05' },
    { hz:145750000, call:'DB0ZF', place:'Kaiserstuhl, Totenkopf', format:'FM', club:'VFDB Z06' },
    { hz:1298550000, call:'DB0ZF', place:'Kaiserstuhl, Totenkopf', format:'FM', club:'VFDB Z06' },
    { hz:438850000, call:'DB0ZF', place:'Kaiserstuhl, Totenkopf', format:'FM', club:'VFDB Z06' },
    { hz:438900000, call:'DB0FB', place:'Feldberg, Schwarzwald', format:'FM', club:'DARC A34' },
    { hz:438475000, call:'DB0WBD', place:'Bonndorf', format:'D-STAR', club:'DARC A34' },
    { hz:438375000, call:'DB0WBD', place:'Bonndorf', format:'C4FM', club:'DARC A34' },
    { hz:439487500, call:'DB0TIT', place:'Titisee-Neustadt', format:'D-STAR/C4FM', club:'DARC A34' },
    { hz:439000000, call:'DB0TN', place:'Brandenkopf', format:'FM/C4FM', club:'DARC A28' },
    { hz:439400000, call:'DB0LHR', place:'Lahr', format:'FM', club:'VFDB Z06' }
];

// Nur als Ergaenzung fuer DMR-Eintraege ohne Eingabe. Quellen in BANDPLAN.md.
const dmrInputs = [
    // DO1JG, BrandMeister Deutschland, August 2026
    ['DB0MAK',438325000,430725000],
    ['DO0AKW',439825000,430425000],
    ['DB0OA',438212500,430612500],
    ['DB0GRF',438912500,431312500],
    ['DO1KBL',439275000,431675000],
    ['DB0LR',439975000,430575000],
    ['DG3NF',438225000,430625000],
    ['DB0DRI',438437500,430837500],
    ['DB0GIS',438375000,430775000],
    ['DB0FHA',439012500,431412500],
    ['DB0BP',438925000,431325000],
    ['DB0SAQ',438300000,430700000],
    ['DB0WBZ',439512500,431912500],
    ['DM0ESS',438562500,430962500],
    ['DK0WUE',438425000,430825000],
    ['DM0ESS',439950000,430550000],
    ['DB0YC',438475000,430875000],
    // DJ1WHV, Juli 2020, mit dem Standort in HearHam abgeglichen
    ['DO0JG',145625000,145025000],
    ['DB0FHA',145662500,145062500],
    ['DB0BHN',145762500,145162500],
    ['DB0IUZ',438250000,430650000],
    ['DB0HE',438262500,430662500],
    ['DB0VEL',438287500,430687500],
    ['DB0DIF',438300000,430700000],
    ['DB0VEL',438312500,430712500],
    ['DB0KRE',438387500,430787500],
    ['DB0EAT',438400000,430800000],
    ['DM0HMB',438450000,430850000],
    ['DB0EIF',438500000,430900000],
    ['DB0SEN',438525000,430925000],
    ['DB0EEE',438550000,430950000],
    ['DB0BUX',438587500,430987500],
    ['DB0NDS',438650000,431050000],
    ['DB0ZEA',438650000,431050000],
    ['DB0FA',438712500,431112500],
    ['DB0FAA',439112500,431512500],
    ['DB0SDO',439300000,431700000],
    ['DO0SMZ',439300000,431700000],
    ['DB0EIG',439375000,431775000],
    ['DM0GRI',439450000,431850000],
    ['DO0SZ',439462500,431862500],
    ['DB0FAA',439487500,431887500],
    ['DB0HPA',439512500,431912500],
    ['DB0MDW',439537500,431937500],
    ['DM0RDT',439825000,430425000],
    ['DB0MI',439875000,430475000],
    ['DB0ORT',439962500,430562500],
    ['DB0DBN',439975000,430575000]
];

// Standortdaten aus afu.tools / HamnetDB, genauer als die Mitte eines Locatorfeldes.
const sites = new Map([
    ['DB0FRG',[47.95039,7.87548]], ['DB0DB',[47.77838,7.70124]], ['DB0ZF',[48.08089,7.66908]], ['DB0FB',[47.87263,8.00565]],
    ['DB0TN',[48.33866,8.15399]], ['DB0LHR',[48.34845,7.8638]], ['DB0WBD',[47.82467,8.342]],
    ['DB0TIT',[47.9475,8.23333]]
]);

// JSON-Schnittstelle von afu.tools. RX/TX aus Sicht des Empfangsgeraets.
// Eine Zeile je Ausgabe und Betriebsart. Eingaben bleiben an der Ausgabe.
export function afuSnapshot(data) {
    const credit = clean(data.quellenangabe?.nennung);
    if (!credit.includes('afu.tools') || !Array.isArray(data.repeaters) ||
        (data.count != null && data.count !== data.repeaters.length)) throw Error('Unvollstaendiger afu.tools-Export');
    const rows = [];
    for (const row of data.repeaters) {
        const hz = Math.round(row.rx_mhz * 1e6);
        const tx = Array.isArray(row.tx_mhz) ? row.tx_mhz : [row.tx_mhz];
        const inputs = inputFrequencies(hz, tx.map(value => Math.round(value * 1e6)));
        if (!inBand(hz) || !inputs.length) continue;
        const call = clean(row.callsign).toUpperCase(), country = clean(row.land).toUpperCase() || (/^D[A-R]\d/.test(call) ? 'DE' : '');
        const mode = formats.get(clean(row.mode).toUpperCase());
        if (!mode || !countries[country] || !/^[A-Z0-9][A-Z0-9/-]{2,19}$/.test(call) ||
            !/\d/.test(call) || !/[A-Z]/.test(call) || call.endsWith('-XLX')) continue;
        const grid = normalizeLocator(row.locator);
        const item = [hz,call,country,clean(row.qth).slice(0,90),grid,mode];
        if (position(row.lat,row.lon)) item.push(row.lat,row.lon);
        else item.push(null,null);
        rows.push([...item,inputs]);
    }
    if (!rows.length) throw Error('Keine Relais im afu.tools-Export');
    return { credit, rows:rows.sort(byFrequency) };
}

export const jsonRows = rows => '[\n' + rows.map(row=>JSON.stringify(row)).join(',\n') + '\n]\n';
export const snapshotText = ({ credit,rows }) => '{"credit":' + JSON.stringify(credit) + ',"rows":' + jsonRows(rows).trimEnd() + '}\n';

// Abgleich vom 21.12.2026. Nur die konkrete HearHam-Zeile korrigieren,
// bevor afu.tools unabhaengige Betriebsarten und weitere Eingaenge liefert.
function applyReview(stations) {
    for (const {country,call,hz,output = hz,status,format,input,hint,offset} of review) {
        const id = key(hz,call,country), row = stations.get(id);
        if (!row) continue;
        const target = key(output,call,country);
        if (hz !== output) stations.delete(id);
        const current = stations.get(target);
        const meta = { ...current?.[7] };
        delete meta.suggestedInput;
        delete meta.inputStatus;
        // Nur den bekannten, fraglichen Versatz entfernen. Andere Eingaenge
        // (z.B. Crossband) werden nicht aus einer Bandablage abgeleitet.
        const inputs = inputFrequencies(output,meta.inputs, status === 'reversed' ? hz : input)
            .filter(value => offset == null || value !== hz + offset);
        if (inputs.length) meta.inputs = inputs;
        else delete meta.inputs;
        if (hint && !inputs.length) meta.suggestedInput = hint;
        if (status === 'historical' || status === 'inactive' || status === 'planned' ||
            (!inputs.length && ['unconfirmed','simplex','unclear'].includes(status))) meta.inputStatus = status;
        const base = current || row;
        const modes = new Set(base[6].split('/'));
        if (format) {
            modes.delete('DMR');
            for (const mode of format.split('/')) modes.add(mode);
            if (modes.has('C4FM')) modes.delete('YSF');
        }
        stations.set(target,[output,call,country,...base.slice(3,6),[...modes].sort().join('/'),meta]);
    }
}

// Der Abgleich gilt nur fuer das konkrete Land, Rufzeichen und die Ausgabe.
// Erst alte Schluessel berichtigen, dann die am Standort belegten Modi und
// absoluten Eingaben setzen. Auch ein erneuter Import muss dasselbe liefern.
function applyRegionalReview(stations, country) {
    const { corrections, stations:reviewed } = regional[country];
    for (const [hz,call,output,name = call,place] of corrections) {
        const id = key(hz,call,country), old = stations.get(id);
        // HB9DD auf 438,4375 MHz kann schon der korrigierte Monte Generoso sein.
        if (!old || (place && old[3] !== place)) continue;
        const target = key(output,name,country);
        const row = stations.get(target) || old;
        const meta = { ...row[7] };
        if (call !== name) meta.alias = call;
        stations.delete(id);
        stations.set(target,[output,name,country,...row.slice(3,7),meta]);
    }

    const seen = new Set();
    for (const [hz,call,place,grid,format,frequencies,status] of reviewed) {
        const id = key(hz,call,country), old = stations.get(id);
        const center = locatorCenter(grid);
        const lat = center ? +center.lat.toFixed(5) : null;
        const lon = center ? +center.lon.toFixed(5) : null;
        const inputs = inputFrequencies(hz,frequencies);
        // Gleiches Frequenzpaar an mehreren Standorten. Betriebsarten und
        // Koordinaten bleiben je Standort getrennt, z.B. HB9DR in Rheineck.
        if (seen.has(id)) {
            const meta = old[7];
            if (status || meta.inputStatus || !inputs.length || inputs.join() !== meta.inputs?.join())
                throw Error('Abweichendes Frequenzpaar am weiteren Standort ' + id);
            (meta.otherSites ??= []).push([place,lat,lon,format,grid]);
            continue;
        }
        seen.add(id);
        const meta = {};
        if (old?.[7]?.alias) meta.alias = old[7].alias;
        if (grid) meta.grid = grid;
        const useCenter = center && (!old || !position(old[4],old[5]) || old[7]?.approx ||
            distanceKm(center,old[4],old[5]) > 10);
        if (useCenter) meta.approx = true;
        if (status) meta.inputStatus = status;
        if (status === 'unconfirmed') meta.suggestedInput = inputs[0];
        else if (inputs.length) meta.inputs = inputs;
        stations.set(id,[hz,call,country,place,useCenter ? lat : old?.[4] ?? null,
            useCenter ? lon : old?.[5] ?? null,format,meta]);
    }
}

// HearHam: nur "encode" ist der vom Benutzer gesendete Ton. Kein Rueckschluss
// aus "decode", leeren Angaben, DCS-Codes, Color Codes oder der Bandablage.
const ctcss = new Set([67,69.3,71.9,74.4,77,79.7,82.5,85.4,88.5,91.5,94.8,97.4,100,103.5,
    107.2,110.9,114.8,118.8,123,127.3,131.8,136.5,141.3,146.2,151.4,156.7,159.8,162.2,
    165.5,167.9,171.3,173.8,177.3,179.9,183.5,186.2,189.9,192.8,196.6,199.5,203.5,206.5,
    210.7,218.1,225.7,229.1,233.6,241.8,250.3,254.1]);

function hearHamAccess(raw) {
    const tones = new Map();
    for (const {operational,mode,callsign,frequency,offset,encode} of raw) {
        if (!operational || !/(^|[^A-Z0-9])N?FM($|[^A-Z0-9])/i.test(mode)) continue;
        const value = String(encode ?? '').trim().replace(/^1\s+750/,'1750').replace(',','.');
        if (!/^\d{2,4}(?:\.\d+)?$/.test(value)) continue;
        const tone = Number(value);
        if (tone !== 1750 && !ctcss.has(tone)) continue;
        const id = key(frequency,callsign.trim().toUpperCase(),frequency + Number(offset));
        // Widerspruechliche Meldungen sind keine bestaetigten Alternativen.
        tones.set(id,tones.has(id) && tones.get(id) !== tone ? null : tone);
    }
    return tones;
}

function applyAccess(stations,raw) {
    const tones = hearHamAccess(raw);
    for (const [id,row] of stations) {
        const [hz,call,country,,,,mode,meta] = row;
        // Fuer diese Laender gelten die einzeln abgeglichenen Angaben unten.
        if (['DE','FR','CH'].includes(country) || !mode.split('/').includes('FM') || !meta?.inputs) continue;
        const access = { ...meta.access };
        for (const input of meta.inputs) {
            const tone = tones.get(key(hz,call,input));
            if (tone) access[input] = [tone];
        }
        if (Object.keys(access).length) stations.set(id,[...row.slice(0,7),{...meta,access}]);
    }
    const completed = new Set();
    for (const [country,hz,call,input,methods,source,grid] of accessData.rows) {
        const id = key(hz,call,country), row = stations.get(id);
        if (!row) continue;
        const meta = { ...row[7] };
        if ((!grid || grid===meta.grid) && !row[6].split('/').includes('FM')) continue;
        // IK2ANE nennt zusaetzlich zum Ton das in HearHam fehlende Frequenzpaar.
        if (source === 'IK2ANE' && !meta.inputStatus && (!meta.inputs || completed.has(id))) {
            meta.inputs = inputFrequencies(hz,meta.inputs,input);
            completed.add(id);
        }
        if (!meta.inputs?.includes(input)) continue;
        if (grid && grid !== meta.grid) {
            const site = meta.otherSites?.find(s=>s[4]===grid && s[3].split('/').includes('FM'));
            if (!site) continue;
            meta.otherSites = meta.otherSites.map(s=>s===site ? [...s.slice(0,5),{...s[5],[input]:methods}] : s);
        } else {
            meta.access = {...meta.access,[input]:methods};
        }
        stations.set(id,[...row.slice(0,7),meta]);
    }
}

export function mergeRepeaters(hearham, afu, raw = []) {
    const stations = new Map();
    for (const row of hearham) {
        // Rochlitzer Berg: in HearHam um 100 Hz versetzt. Kein allgemeines
        // Runden, benachbarte Ausgaben muessen eigenstaendig bleiben.
        const [hz,call,country] = row;
        const corrected = hz === 438762600 && call === 'DM0RLB' && country === 'DE'
            ? [438762500,...row.slice(1)] : row;
        stations.set(key(corrected[0],call,country),corrected);
    }
    applyRegionalReview(stations,'FR');
    applyRegionalReview(stations,'CH');
    applyReview(stations);
    for (const [hz,name,country,place,grid,mode,lat,lon,inputs] of afu.rows) {
        // Modul-/Bandkennung nur zusammenfassen, wenn das Grundrufzeichen
        // auf exakt derselben Frequenz vorhanden ist.
        const base = name.replace(/-(?:[ABCUV]|10|23|70)$/,'');
        const call = stations.has(key(hz,base,country)) ? base : name;
        const id = key(hz,call,country), old = stations.get(id);
        const modes = new Set([...(old?.[6].split('/') || []),mode]);
        if (modes.has('C4FM')) modes.delete('YSF');
        const meta = { ...old?.[7], credit:afu.credit };
        const direct = inputFrequencies(hz,inputs);
        if (direct.length) {
            // Aktuelle afu.tools-Angaben gehen einem alten Kanal oder Hinweis vor.
            const outdated = ['historical','planned','inactive'].includes(meta.inputStatus);
            meta.inputs = inputFrequencies(hz,outdated ? [] : meta.inputs,direct);
            delete meta.suggestedInput;
            delete meta.inputStatus;
        }
        if (call !== name) meta.alias = name;
        // Bestehende Koordinaten vor einem ungenauen Locatorzentrum bevorzugen.
        // Bei groben Abweichungen sind haeufig gleichnamige Orte verwechselt.
        const center = locatorCenter(grid);
        let latitude = old?.[4], longitude = old?.[5], city = old?.[3] || place;
        const conflict = center && grid.length >= 6 && position(latitude,longitude) &&
            distanceKm(center,latitude,longitude) > 10;
        if (position(lat,lon)) {
            latitude = lat; longitude = lon;
            delete meta.approx;
        } else if (center && (!position(latitude,longitude) || conflict)) {
            latitude = +center.lat.toFixed(5); longitude = +center.lon.toFixed(5);
            meta.approx = true;
        }
        if (conflict && place) city = place;
        if (grid) meta.grid = grid;
        stations.set(id,[hz,call,country,city,latitude ?? null,longitude ?? null,[...modes].sort().join('/'),meta]);
    }
    // Die bestaetigten Ortsverbandsdaten haben Vorrang, auch bei spaeteren Updates.
    for (const {hz,call,place,format,alias,club} of local) {
        const id = key(hz,call,'DE'), meta = { ...stations.get(id)?.[7] };
        const [lat,lon] = sites.get(call);
        delete meta.approx;
        if (alias) {
            const previous = stations.get(key(hz,alias,'DE'));
            if (!meta.inputs && previous?.[7]?.inputs) meta.inputs = previous[7].inputs;
            stations.delete(key(hz,alias,'DE'));
            meta.alias = alias;
        }
        meta.operator = club;
        meta.credit = [meta.credit || 'afu.tools', !meta.credit?.includes('HamnetDB') && 'HamnetDB'].filter(Boolean).join(' · ');
        stations.set(id,[hz,call,'DE',place,lat,lon,format,meta]);
    }
    for (const [call,hz,input] of dmrInputs) {
        const id = key(hz,call,'DE'), row = stations.get(id);
        if (row?.[6] !== 'DMR' || row[7]?.inputs?.length) continue;
        stations.set(id,[...row.slice(0,7),{ ...row[7], inputs:[input] }]);
    }
    // Gekoppelte Eingaenge laut Betreiber (BANDPLAN.md). Nie auf weitere
    // Ausgaben desselben Rufzeichens schliessen. Erste Eingabe ist die Standardwahl.
    for (const [call,hz,inputs] of [
        ['DM0DOS', 29660000, [29560000,431587500]],
        ['DM0DOS',439187500, [431587500,29560000]],
        ['DF0MOT', 29670000, [29570000,431025000]],
        ['DF0MOT',438625000, [431025000,29570000]],
        ['DB0BLO', 29640000, [29540000,432525000]]
    ]) {
        const id = key(hz,call,'DE'), row = stations.get(id);
        if (row) stations.set(id,[...row.slice(0,7),{ ...row[7], inputs }]);
    }
    applyAccess(stations,raw);
    return [...stations.values()].sort(byFrequency);
}
