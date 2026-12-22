import { airCarrier } from './radio-dial-data.js';
import { channelWidths, csvRows } from './stations.js';
import { dabChannels } from './dab.js';
import { radioFrequency, MIN_HZ, MAX_HZ } from './frequency.js';
import { language } from './i18n.js';

const line = (...items) => items.filter(Boolean).join(' · ');
const text = value => String(value ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0,160);
const localeColumn = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const noDecoder = ['Kein Decoder','No decoder','Sans décodeur','Senza decoder','Sin decodificador','Geen decoder','Brak dekodera','Sem descodificador'][localeColumn];
const dbChannels = new Map(dabChannels.map(row => [row.name, row.hz]));

function slot(time) {
    if (!time) return { local:true };
    const pair = /^(\d\d)([0-5]\d)-(\d\d)([0-5]\d)$/.exec(time);
    if (!pair) return;
    const start = pair[1]*60 + Number(pair[2]), end = pair[3]*60 + Number(pair[4]);
    if (start < 1440 && end <= 1440 && start !== end) return { start,end };
}

// Die Tagesnummern im NDXC-Export beginnen sonntags, in OpenSDR montags.
function aoki([khz, time, mask, country, station, lang]) {
    const schedule = slot(time);
    if (!schedule || schedule.local || !station || !/^[1-7.]{1,7}$/.test(mask) || !/[1-7]/.test(mask)) return;
    const days = [...mask.replaceAll('.','')].map(d => d === '1' ? 7 : d-1).sort().join('');
    const drm = /\bDRM\b/i.test(station);
    const mode = /\b(USB|FAX)\b/i.test(station + ' ' + lang) ? 'USB' : 'AM';
    return { world:true, khz:Number(khz), ...schedule, days:days === '1234567' ? '' : days,
        country, station, language:lang, mode, band:drm ? 'drm' : khz < 300 ? 'lw' : khz < 1800 ? 'mw' : 'sw',
        format:drm ? 'DRM' : mode, info:drm ? noDecoder : '', aliases:'Aoki NDXC' };
}

function broadcast(kind, value, name, country, place, lat, lon, extra = '') {
    const mode = { fm:'WBFM',mw:'AM',dab:'DAB',tv:'DVB' }[kind];
    let hz = kind === 'dab' && dbChannels.get(value.toUpperCase());
    if (!value || !/^(?:\d+(?:[.,]\d+)?(?:\s*(?:MHz|kHz|Hz))?|\d{1,2}[A-FN])$/i.test(value)) return;
    const numeric = Number(value.replace(/\s*(MHz|kHz|Hz)$/i,'').replace(',','.'));
    if (!hz && Number.isFinite(numeric)) {
        const channel = kind === 'tv' && Number.isInteger(numeric) && numeric >= 21 && numeric <= 69;
        hz = channel ? (474+(numeric-21)*8)*1e6 : Math.round(numeric * (
            /MHz$/i.test(value) ? 1e6 : /kHz$/i.test(value) ? 1e3 : /Hz$/i.test(value) ? 1 :
            numeric > 1e6 ? 1 : kind === 'mw' || numeric > 2000 ? 1e3 : 1e6));
    }
    if (!mode || !name || !(hz >= MIN_HZ && hz <= MAX_HZ)) return;
    if (kind === 'dab' && !dabChannels.some(ch => ch.hz === hz)) return;
    if (kind === 'tv' && !(hz >= 474e6 && hz <= 690e6 && (hz - 474e6) % 8e6 === 0)) return;
    if (kind === 'fm' && (hz < 64e6 || hz > 108e6)) return;
    if (kind === 'mw' && hz > 30e6) return;
    const info = line(['dab','tv'].includes(kind) && value, extra);
    return { local:true, world:true, fm:kind === 'fm', station:name, khz:hz/1000, country, city:place, mode,
        band:kind, width:channelWidths[mode], format:mode === 'DVB' ? 'DVB-T' : mode === 'WBFM' ? 'WFM' : mode,
        aliases:line(kind, info), info, sites:[{ place, lat, lon }] };
}

export function worldRows(data) {
    const rows = [];
    if (!data) return rows;
    for (const [channel, ident, service, detail] of data.air) {
        const [place, country, lat, lon, iata] = data.places[ident];
        const vhf = channel < 137000;
        const hz = vhf ? airCarrier(channel) : channel*1000;
        if (!hz) continue;
        const label = (channel/1000).toFixed(3);
        rows.push({ local:true, world:true, band:'air', khz:hz/1000, mode:'AM', country, channel:label,
            station:ident+' '+service, width:vhf && channel%25 ? 7000 : 12000,
            aliases:line(iata,detail,'Flugfunk Air'), info:line(iata,detail, vhf && channel%25 && 'CH '+label),
            sites:[{place,lat,lon}] });
    }
    for (const [hz, ident, kind, place, country, lat, lon] of data.aids) {
        const ndb = kind.startsWith('NDB');
        rows.push({ local:true, world:true, band:ndb ? 'air-ndb' : 'air-nav', nav:ndb ? 'NDB' : 'VOR',
            khz:hz/1000, station:ident+' '+kind, mode:'AM', country, width:ndb ? 2000 : 12000,
            aliases:'Funkfeuer Flugfunk Navaid', sites:[{place,lat,lon}] });
    }
    for (const [hz, high, name, id, type, description, baud, names, country] of data.sat) {
        const mode = ['USB','CW','LSB','AM'].includes(type) ? type : /^(FM|FMN|AFSK|SSTV)$/.test(type) ? 'NBFM' : 'USB';
        const info = line(id && 'NORAD '+id, baud && baud+' Bd', high && radioFrequency(hz)+' – '+radioFrequency(high));
        rows.push({ local:true, world:true, band:'sat', khz:hz/1000, station:line(name,description), country, mode,
            width:mode === 'NBFM' ? 12500 : mode === 'CW' ? 100 : 3000, format:type, language:type,
            aliases:line('Satellit Satellite', names,info), info });
    }
    for (const [service, channel, name, place, lat, lon] of data.swiss) {
        const row = broadcast({ 'DAB+':'dab','DVB-T':'tv',RADIO:'fm' }[service],channel,name,'CH',place,lat,lon);
        if (row) rows.push(row);
    }
    for (const [khz, name, place, time, days, lang] of data.drm) {
        rows.push({ world:true, band:'drm', station:name, khz, mode:'AM', width:10000, format:'DRM', info:noDecoder,
            ...slot(time), days, language:lang, sites:[{place}], ...(time ? {from:20261025,until:20270327} : {country:'IN'}) });
    }
    for (const [country, place, call, freqs] of data.fax) {
        for (const entry of freqs.split(' ')) {
            const [assigned,time] = entry.split('/');
            // Die griechische Tabelle gibt bereits den USB-Traeger an.
            const hz = Math.round(assigned*1000) - (call === 'SVJ4' || call === 'HSW64' ? 0 : 1900);
            rows.push({ world:true, band:'fax', country, station:line(call,place,'Radiofax'), khz:hz/1000,
                mode:'USB', width:3000, format:'USB · FAX', language:'USB', ...slot(time),
                info:line('FAX '+assigned+' kHz', noDecoder), aliases:'Wetterfax NOAA WEFAX '+assigned });
        }
    }
    for (const [khz, call, city, state, site, lat, lon, powerWatts] of data.nwr || []) {
        const country = ['AS','GU','MP','PR','VI'].includes(state) ? state : 'US';
        const place = line(site || city,state);
        rows.push({ local:true, world:true, band:'nwr', station:line(call,city), khz, mode:'NBFM',
            width:12500, country, powerWatts, info:'NOAA Weather Radio', aliases:'NOAA NWR Wetterfunk',
            sites:[{place,lat,lon}] });
    }
    for (const fields of data.gaps) {
        const row = aoki(fields);
        if (row) rows.push(row);
    }
    return rows;
}

// Private CSV-Exporte. Headerspalten haben Vorrang vor den festen
// kHz-Positionen des FMSCAN-Userlist-Formats.
export const listTypes = { fm:'FMLIST', mw:'MWLIST', dab:'DABLIST', tv:'TVLIST', aoki:'Aoki / NDXC' };
const headerKey = value => value.toLowerCase().replace(/[^a-z0-9]/g,'');
const coordinates = (value,bound) => {
    if (!value) return;
    const label = value.trim().replace(',','.');
    if (!/^[+-]?\d+(\.\d+)?\s*[NSEW]?$/i.test(label)) return;
    const number = parseFloat(label) * (/[SW]$/i.test(label) ? -1 : 1);
    if (Math.abs(number) <= bound) return number;
};

export function parseStationFile(kind, source) {
    if (!Object.hasOwn(listTypes,kind)) throw new Error('CSV');
    const csv = source.replace(/^\uFEFF/,'').trim();
    const first = csv.split(/\r?\n/,1)[0];
    const separator = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
    const rows = csvRows(csv,separator);
    const headers = rows[0]?.map(headerKey) || [];
    const col = (...keys) => headers.findIndex(field => keys.includes(field));
    const frequency = col('freq','frequency','frequenz','frequencykhz','frequencymhz','frequencyhz','frequenzmhz','frequenzkhz',
        'mhz','khz','hz','freqmhz','freqkhz','channel','block','kanal','ch');
    const name = col('station','name','program','programm','programname','programme','programmename','sender','service','label','network','ensemble','multiplex','mux');
    const country = col('country','land','cc','itu','cty');
    const city = col('location','ort','standort','place','city','site','txsite','transmitter','transmittersite');
    const lat = col('latitude','lat','breitengrad'), lon = col('longitude','lon','lng','laengengrad');
    const pi = col('rdspi','pi','picode'), ps = col('rdsps','ps'), sid = col('sid','serviceid');
    const hasHeader = frequency >= 0;
    if (hasHeader && kind !== 'aoki' && name < 0) throw new Error('CSV');
    if (hasHeader) rows.shift();
    const unit = hasHeader ? (headers[frequency].match(/(khz|mhz|hz)$/)?.[1] || '') : '';
    const timeColumn = col('time','times','utc','sendezeit'), daysColumn = col('days','tage');
    const records = [], seen = new Set();
    let skipped = 0;
    for (const raw of rows) {
        const fields = raw.map(text);
        let row;
        if (kind === 'aoki') {
            row = aoki(fields);
        } else {
            const userlist = !hasHeader && fields.length >= 8;
            const field = (column, index) => fields[hasHeader ? column : index] || '';
            const value = field(frequency,0);
            const freq = /^\d+([.,]\d+)?$/.test(value) ? value + (unit || (userlist ? 'kHz' : '')) : value;
            const extra = line(field(ps,kind === 'fm' ? 14 : -1), field(pi,kind === 'fm' ? 15 : -1) && 'PI '+field(pi,15),
                field(sid,-1) && 'SID '+field(sid,-1));
            const position = userlist ? 5 : 3;
            row = broadcast(kind,freq,field(name,userlist ? 3 : 1),field(country,userlist ? 1 : 2),
                field(city,position),coordinates(field(lat,position+1),90),coordinates(field(lon,position+2),180),extra);
            if (row && kind === 'mw') {
                const utc = field(timeColumn,userlist ? 15 : -1).replace(/:/g,'');
                const schedule = slot(utc);
                if (utc && schedule) {
                    const days = field(daysColumn,userlist ? 16 : -1);
                    row = {...row, ...schedule, local:false, days:/^[1-7]+$/.test(days) ? days : '',
                        language:field(col('language','sprache'),userlist ? 2 : -1)};
                }
            }
        }
        if (!row || !(row.khz * 1000 >= MIN_HZ && row.khz * 1000 <= MAX_HZ)) { skipped++; continue; }
        const key = fields.join('\0');
        if (seen.has(key)) { skipped++; continue; }
        seen.add(key);
        records.push(row);
    }
    if (!records.length) throw new Error('CSV');
    return {records,skipped};
}

export function combineStations(base, lists) {
    if (!lists.size) return base;
    const key = row => [row.khz,row.station.trim().toLowerCase(),row.country,row.mode,row.start,row.end,row.days,
        row.city,row.sites?.[0]?.lat,row.sites?.[0]?.lon,row.language].join('\0');
    const result = base.slice(), known = new Set(base.map(key));
    for (const {records} of lists.values()) for (const row of records) {
        const id = key(row);
        if (!known.has(id)) { known.add(id); result.push(row); }
    }
    return result;
}
