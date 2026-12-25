import { t } from './i18n.js';
import { eibiLanguage } from './eibi-codes.js';
import dgnss from './dgnss-lf.json' with { type: 'json' };

// Rufzeichen, Land, Standort, Frequenzen (Hz), Modulation, Position und Suchnamen.
// Mehrere Betriebsfrequenzen sind Alternativen, keine gleichzeitige Belegung.
// Quellen und Abgrenzung historischer Beobachtungen siehe BANDPLAN.md.
const communications = [
    ['3SB', 'CN', 'Datong', [20600], 'CW / FSK', 39.94296,113.2478],
    ['HWU', 'FR', 'Rosnay', [15100,18300,19100,21750,22600], 'MSK', 46.71412,1.24431],
    ['FTA', 'FR', 'Sainte-Assise', [16800,20900,21600,63850], 'MSK', 48.545,2.5764],
    ['NWC', 'AU', 'Exmouth', [19800], 'MSK', -21.81633,114.16546, 'North West Cape Harold E. Holt'],
    ['ICV', 'IT', 'Tavolara', [20269,20760], 'MSK', 40.92289,9.73205],
    ['3SA', 'CN', 'Changde', [20600], 'CW / FSK'],
    ['RDL', 'RU', '', [18900,21100], 'CW / FSK'],
    ['NPM', 'US', 'Lualualei, Hawaii', [21400], 'MSK', 21.42038,-158.15],
    ['GQD', 'GB', 'Skelton', [22100], 'MSK', 54.73193,-2.883, 'GVT'],
    ['JJI', 'JP', 'Ebino', [22200], 'FSK', 32.09225,130.8291],
    ['DHO38', 'DE', 'Rhauderfehn', [23400], 'MSK', 53.08734,7.60865, 'DHO 38 Saterland Ramsloh'],
    ['NAA', 'US', 'Cutler, Maine', [24000], 'MSK', 44.64451,-67.28457],
    ['NLK', 'US', 'Jim Creek, Washington', [24800], 'MSK', 48.203,-121.917],
    ['Mokpo', 'KR', 'Mokpo', [25000], 'MSK', 34.68222,126.44694, 'unid25'],
    ['NML', 'US', 'LaMoure, North Dakota', [25200], 'MSK', 46.366,-98.335, 'NDK NLM4'],
    ['DG2', 'IL', 'Dimona', [26000], 'MSK'],
    ['TBB', 'TR', 'Bafa', [26690], 'MSK', 37.41,27.32],
    ['A1F3', 'IL', 'Negev', [29700], 'MSK'],
    ['SRC', 'SE', 'Grimeton', [40400], 'MSK', 57.113958,12.404425, 'Varberg'],
    ['NAU', 'PR', 'Aguada', [40750], 'FSK'],
    ['SAS2', 'SE', 'Grimeton', [42500], 'MSK', 57.113958,12.404425, 'Varberg'],
    ['SAS3', 'SE', 'Grimeton', [44200], 'MSK', 57.113958,12.404425, 'Varberg'],
    ['NSY', 'IT', 'Niscemi', [45900], 'MSK', 37.12565,14.43633],
    ['SXA', 'GR', 'Kato Souli', [48990], 'FSK', 38.145,24.0197, 'Marathon'],
    ['GYW1', 'GB', 'Crimond', [51950], 'FSK', 57.61747,-1.88762],
    ['TBG', 'TR', 'Çanakkale', [53400], 'FSK'],
    ['NPG', 'US', 'Dixon, California', [55500], 'MSK'],
    ['NRK', 'IS', 'Grindavík', [57400], 'MSK'],
    ['LBH', 'NO', 'Gossa', [57700], 'FSK'],
    ['FUG', 'FR', 'La Régine', [62600], 'MSK'],
    ['FUE', 'FR', 'Kerlouan', [65800], 'MSK', 48.63774,-4.35077],
    ['CFH', 'CA', 'Newport Corner, Nova Scotia', [73600], 'MSK'],
    ['GYN2', 'GB', 'Inskip', [81000], 'MSK / FSK'],
    ['MKL', 'GB', 'Crimond', [82800], 'FSK', 57.61747,-1.88762],
    ['REN', 'ES', 'Guardamar del Segura', [145000], 'FSK', 38.07187,-.66463]
];

// Beobachtungsfrequenzen ohne gesicherten aktuellen Sendebetrieb.
const observations = [
    ['3SB', 'CN', 'Datong', [10600], 'CW / FSK'],
    ['TACAMO', 'US', '', [17800,17900,22600], 'FSK / MSK'],
    ['JJI', 'JP', 'Ebino', [20200], 'FSK'],
    ['NDI', 'JP', 'Okinawa', [54000], 'CW / FSK'],
    ['NPN', 'GU', 'Guam', [75950], 'CW / FSK'],
    ['CKN', 'CA', 'Vancouver', [76200,124000,133150], 'FSK'],
    ['NPM', 'US', 'Lualualei, Hawaii', [78900], 'CW / FSK'],
    ['GYB', 'GB', 'London', [82800], 'FSK'],
    ['SXJ', 'GR', 'Kriti', [124500], 'FSK'],
    ['SXV', 'GR', 'Marathon', [135800], 'FSK'],
    ['TBA', 'TR', 'Ankara', [139000], 'FSK'],
    ['UKB / YLQ63', 'LV', 'Rīga', [145000], 'FSK']
];

const navigation = [
    ['eLoran', 'GB', ['Anthorn']],
    ['eLoran', 'KR', ['Pohang','Gwangju','Socheong-do']],
    ['LORAN-C', 'SA', ['Afif','Salwa','Al Khamasin','Ash Shaykh Humayd','Al Muwassam']],
    ['LORAN-C', 'CN', ['Hexian','Raoping','Chongzuo','Xuancheng','Rongcheng','Helong']],
    ['eLoran', 'CN', ['Dunhuang'], true],
    ['Chayka', 'RU', ['Alexandrovsk','Petropavlovsk','Ussuriysk','Okhotsk','Karachev','Petrozavodsk']],
    ['Chayka', 'BY', ['Slonim']],
    ['eLoran', 'US', ['George, Washington','Havre, Montana','Fallon, Nevada'], true]
];

// Pro Standort ein Abstimmziel, auch bei Gleichwellenbetrieb.
const broadcasts = [
    [153, 'RO', 'Antena Satelor', 'Bod, Brașov', 'RO', 45.75366,25.60698],
    [153, 'DZ', 'Radio Algérienne Chaîne 1', 'Kénadsa, Béchar', 'A'],
    [164, 'MN', 'MNB Radio 1', 'Ulaanbaatar', 'MO'],
    [171, 'MA', 'Médi 1', 'Nador', 'A,F'],
    [209, 'MN', 'MNB Radio 1 · Choibalsan', 'Choibalsan', 'MO'],
    [209, 'MN', 'MNB Radio 1 · Dalanzadgad', 'Dalanzadgad', 'MO'],
    [209, 'MN', 'MNB Radio 1 · Ölgii', 'Ölgii', 'MO'],
    [225, 'PL', 'Polskie Radio Program 1 · Jedynka', 'Solec Kujawski', 'PO'],
    [227, 'MN', 'MNB Radio 1', 'Altai', 'MO'],
    [252, 'DZ', 'Radio Algérienne Chaîne 3', 'Tipaza', 'F'],
    [252, 'FI', 'Arctic 252', 'Inari', 'FI', null,null,true],
    [261, 'SE', 'Kinna 261', 'Kinna', 'SWE', null,null,true]
];

const efr = new Map([
    [128.9, [129.1, 'DCF49 Mainflingen']],
    [135.4, [135.6, 'HGA22 Lakihegy']],
    [138.8, [139, 'DCF39 Burg']]
]);

const line = (...parts) => parts.filter(Boolean).join(' · ');
const timeService = () => t('Normalfrequenzen und Zeitzeichen');
const site = (place, lat, lon) => place ? { sites:[Number.isFinite(lat) && Number.isFinite(lon) ? { place,lat,lon } : { place }] } : {};

// Die Sendemodulation bleibt auch bei reiner Hoerkontrolle sichtbar. Der CW-Ton
// macht schmalbandige Traeger hoerbar. Impulsgruppen in AM als Huellkurve verfolgen.
function utility(row, emission, service, bandwidth = 500) {
    const mode = row.dgnss ? 'DGNSS' : bandwidth === 10000 ? 'AM' : 'CW';
    const monitor = !row.dgnss && !emission.startsWith(mode) && line(t('Hörkontrolle'), mode);
    return { ...row, world:true, lfUtility:true, band:row.khz <= 30 ? 'vlf' : 'lf',
        local:!row.observation && !Number.isFinite(row.start), mode, rxBandwidth:bandwidth,
        width:row.width || bandwidth, emission, format:row.format || emission,
        info:line(service, row.info, monitor), aliases:line(row.aliases, service, row.info) };
}

// EiBi-Zeitfenster und Ziele erhalten. Korrigierte Eintraege ersetzen die
// bisherige Zeile, statt eine zweite Frequenz oder ein AM-Duplikat anzulegen.
function enrich(row) {
    if (row.khz < 3 || row.khz > 300) return row;
    if (row.mode === 'DCF77' || row.rtty) return { ...row, band:'lf', lfUtility:true };
    const call = row.station.split(' ')[0];
    if (call === 'EFR' && efr.has(row.khz)) {
        const [khz, station] = efr.get(row.khz);
        return utility({ ...row, khz, station, aliases:line(row.aliases, row.station, 'EFR'),
            format:'FSK · 200 Bd' }, 'FSK', t('Funkrundsteuerung'), 1000);
    }
    if (/^RJH\d+$/.test(call)) {
        const name = row.station.replace(/^RJH66/, 'RJH86').replace(/^RJH99/, 'RJH90');
        const correctedSite = call === 'RJH99' ? site('Nizhni Novgorod',56.18333,43.95) : {};
        return utility({ ...row, ...correctedSite, station:name, aliases:line(row.aliases,call,'Beta') },
            'CW (A1N)', timeService(), 250);
    }
    switch (call) {
        case 'JJY': return utility(row,'AM (A1B)',timeService(),250);
        case 'MSF': return utility(row,'AM (OOK)',timeService(),250);
        case 'WWVB': return utility(row,'AM / BPSK',timeService(),250);
        case 'RBU': return utility({ ...row, khz:66.667, ...site('Taldom',56.73333,37.66667) },'PM (DXXXW)',timeService(),1000);
        case 'BPC': return utility({ ...row, ...site('Shangqiu, Henan',34.45,115.83333) },'PSK / PWM',timeService());
        case 'BPL': return utility(row,'LORAN-C',timeService(),10000);
        case 'RDL': return utility(row,'CW / FSK',t('Seefunk'));
        case 'JXN': return utility({ ...row, ...site('Novik, Gildeskål',66.98234,13.87247) },'MSK',t('Seefunk'));
        case 'TFK': return utility({ ...row, aliases:line(row.aliases,'NRK') },'MSK',t('Seefunk'));
        case 'GBZ': case 'VTX1': case 'VTX2': case 'VTX3': case 'VTX4':
            return utility(row,'MSK',t('Seefunk'));
        default: return row;
    }
}

export function withLongwave(rows) {
    const result = rows.map(enrich);
    result.push(utility({ station:'SAQ Grimeton', khz:17.2, country:'SE', aliases:'Alexanderson Varberg',
        ...site('Grimeton',57.113958,12.404425), powerWatts:200000, width:100, observation:true },
        'CW', t('Sondersendungen nach Ankündigung'), 250));
    function addCommunications(entries, observation) {
        for (const [call,country,place,frequencies,emission,lat,lon,aliases] of entries) {
            const station = place && place !== call ? call+' '+place : call;
            for (const hz of frequencies) {
                result.push(utility({ station, khz:hz/1000, country, ...site(place,lat,lon), aliases, observation,
                    info:observation && t('Unbestätigt') }, emission, t('Seefunk')));
            }
        }
    }
    addCommunications(communications, false);
    addCommunications(observations, true);

    result.push(utility({ station:'ALS162 Allouis', khz:162, country:'FR', ...site('Allouis',47.16667,2.2),
        aliases:'TDF ALS 162 France Horlogerie' }, 'PM', timeService(), 250));
    for (const [start,end] of [[0,19*60],[20*60,1440]]) {
        result.push(utility({ station:'RTZ Irkutsk', khz:50, country:'RU', start,end,
            ...site('Irkutsk',52.43333,103.68333) },'PM (DXXXW)',timeService(),1000));
    }
    // BIPM nennt die beiden Zeitfenster fuer die gesamte Frequenzfolge.
    for (const khz of [25,25.1,25.5,23,20.5]) {
        for (const hour of [2,6]) {
            result.push(utility({ station:'RAB99 Khabarovsk', khz, country:'RU', aliases:'Beta RAB-99',
                ...site('Khabarovsk',48.5,134.83333), start:hour*60+6, end:hour*60+36,
                info:'25 → 25,1 → 25,5 → 23 → 20,5 kHz' }, 'CW (A1N)',timeService(),250));
        }
    }
    for (const place of ['Krasnodar','Novosibirsk','Khabarovsk','Revda']) {
        for (const khz of place === 'Revda' ? [11.905,12.091,12.649,14.881,15.625] : [11.905,12.649,14.881]) {
            result.push(utility({ station:'Alpha · '+place, khz, country:'RU', ...site(place),
                aliases:'RSDN-20 Alfa', observation:true, info:t('Unbestätigt') }, 'CW',t('Funknavigation'),250));
        }
    }
    for (const [emission,country,places,trial] of navigation) {
        for (const place of places) {
            result.push(utility({ station:emission+' · '+place, khz:100, country, ...site(place),
                aliases:'LORAN', observation:trial, info:trial && t('Testbetrieb') }, emission,t('Funknavigation'),10000));
        }
    }
    for (const [hz,country,place,id,rate,lat,lon,trial] of dgnss) {
        result.push(utility({ station:'DGNSS '+place, khz:hz/1000, country, ...site(place,lat,lon),
            dgnss:{ id, rate:rate || null }, aliases:line('DGPS RTCM',id),
            format:line('MSK', rate ? rate+' bit/s' : '100 / 200 bit/s', 'RTCM 2'),
            observation:trial, info:line(id && 'ID '+id, trial && t('Testbetrieb')) }, 'MSK', t('Funknavigation')));
    }
    for (const [khz,country,station,place,languageCode,lat,lon,trial] of broadcasts) {
        const language = eibiLanguage(languageCode);
        const timing = country === 'MN' ? {start:22*60,end:15*60} :
            trial ? {observation:true,info:t('Testbetrieb')} : {local:true};
        result.push({ world:true, band:'lw', mode:'AM', width:9000, rxBandwidth:10000, station, country,
            khz, ...site(place,lat,lon), languageCode, language:language.label, aliases:language.aliases, ...timing });
    }
    return result;
}
