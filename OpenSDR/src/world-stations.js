import { faxPlan } from './wfax/plans.js';
import { faxCallSign, faxTone } from './wfax/channels.js';
import { sstvWidth } from './sstv/channels.js';
import { airCarrier } from './radio-dial-data.js';
import { channelWidths } from './stations.js';
import { dabChannels } from './dab.js';
import { channels as dvbChannels } from './dvb/channels.js';
import { radioFrequency } from './frequency.js';
import { language } from './i18n.js';

const line = (...items) => items.filter(Boolean).join(' · ');
const localeColumn = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const noDecoder = ['Kein Decoder','No decoder','Sans décodeur','Senza decoder','Sin decodificador','Geen decoder','Brak dekodera','Sem descodificador'][localeColumn];
const dabFrequencies = new Map(dabChannels.map(row => [row.name, row.hz]));
const dvbFrequencies = new Map(dvbChannels.map(row => [String(row.number), row.hz]));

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
        country, station, language:lang, mode, band:drm ? 'drm' : 'sw',
        format:drm ? 'DRM' : mode, info:drm ? noDecoder : '', aliases:'Aoki NDXC' };
}

function swissStation([service, channel, name, place, lat, lon]) {
    const kind = { 'DAB+':'dab','DVB-T':'tv',RADIO:'fm' }[service];
    const mode = { fm:'WBFM',dab:'DAB',tv:'DVB' }[kind];
    const hz = kind === 'dab' ? dabFrequencies.get(channel) : kind === 'tv' ? dvbFrequencies.get(channel) :
        Math.round(Number(channel.replace(/\s*MHz$/i,'').replace(',','.'))*1e6);
    if (!mode || !name || !hz || (kind === 'fm' && (hz < 64e6 || hz > 108e6))) return;
    const info = kind === 'fm' ? '' : channel;
    return { local:true, world:true, fm:kind === 'fm', station:name, khz:hz/1000, country:'CH', city:place, mode,
        band:kind, width:channelWidths[mode], format:mode === 'DVB' ? 'DVB-T' : mode === 'WBFM' ? 'WFM' : mode,
        aliases:line(kind, info), info, sites:[{ place, lat, lon }] };
}

// EiBi listet meist die Bildmitte, der Wetterfaxkatalog den USB-Traeger.
// Nur explizite Faxplaene am selben Standort vereinigen. Sprachsendungen,
// RTTY und fremde Stationen auf der gleichen Frequenz bleiben getrennt.
export function withWfaxSchedules(rows) {
    const channels = rows.filter(row=>row.mode==='WFAX');
    const replaced = new Set();
    const result = rows.map(row=>{
        if (row.world || !Number.isFinite(row.start) || !/\bFax\b/i.test(row.station) ||
            /RTTY/i.test(row.station) || row.languageCode==='-TY') return row;
        const hz = Math.round(row.khz*1000);
        const name = row.station.split(' ')[0];
        const call = faxCallSign(name,hz-faxTone) || name;
        const channel = channels.find(item=>{
            const carrier = Math.round(item.khz*1000);
            if (call==='SWA18') return item.station.startsWith('SVJ4 ') && Math.abs(hz-carrier)<500;
            const same = item.station.startsWith(call);
            return same && Math.abs(hz-carrier-faxTone)<=(call==='HSW64' ? 100 : 0);
        });
        if (channel) replaced.add(channel);
        const carrier = channel ? Math.round(channel.khz*1000) : call==='SWA18' ? hz : hz-faxTone;
        const plan = channel?.faxPlan ?? faxPlan(call,row.khz);
        return {...channel,...row,faxPlan:plan,faxCall:channel?.faxCall ?? faxCallSign(call,carrier),
            local:false,world:true,band:'fax',mode:'WFAX',language:'USB',width:channelWidths.WFAX,
            station:channel?.station ?? (name!==call ? line(call,row.station) : row.station),
            khz:carrier/1000,format:'WFAX · USB',
            info:'FAX '+(carrier+faxTone)/1000+' kHz',
            aliases:line(row.aliases,row.station,channel?.aliases ?? 'WFAX WEFAX Wetterfax Weatherfax Radiofax',row.khz)};
    });
    return result.filter(row=>!replaced.has(row));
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
        const sstv = /\bSSTV\b/i.test(type+' '+description) && !baud;
        const aprs = type==='AFSK' && baud===1200 && /\bAPRS\b/i.test(description);
        const mode = aprs ? 'APRS' : sstv ? 'SSTV' : ['USB','CW','LSB','AM'].includes(type) ? type : /^(FM|FMN|AFSK|SSTV)$/.test(type) ? 'NBFM' : 'USB';
        const info = line(id && 'NORAD '+id, baud && baud+' Bd', high && radioFrequency(hz)+' – '+radioFrequency(high));
        rows.push({ local:true, world:true, band:'sat', khz:hz/1000, station:line(name,description,sstv && !/SSTV/i.test(description) && 'SSTV'), country, mode,
            width:sstv ? sstvWidth(hz) : aprs || mode === 'NBFM' ? 12500 : mode === 'CW' ? 100 : 3000,
            format:aprs ? 'APRS · FM · 1200 Bd · AX.25' : type, language:aprs ? 'APRS' : type,
            aliases:line('Satellit Satellite', names,info), info });
    }
    for (const fields of data.swiss) {
        const row = swissStation(fields);
        if (row) rows.push(row);
    }
    for (const [khz, name, place, time, days, lang] of data.drm) {
        rows.push({ world:true, band:'drm', station:name, khz, mode:'AM', width:10000, format:'DRM', info:noDecoder,
            ...slot(time), days, language:lang, sites:[{place}], ...(time ? {from:20261025,until:20270327} : {country:'IN'}) });
    }
    for (const [country, place, call, freqs] of data.fax) {
        for (const entry of freqs.split(' ')) {
            const [assigned,time] = entry.split('/');
            // Die griechische und die thailaendische Tabelle geben bereits den USB-Traeger an.
            const hz = Math.round(assigned*1000) - (call === 'SVJ4' || call === 'HSW64' ? 0 : faxTone);
            const window = slot(time);
            const plan = faxPlan(call,assigned,window);
            rows.push({ world:true, band:'fax', country, station:line(call,place,'Radiofax'), khz:hz/1000,
                mode:'WFAX', width:channelWidths.WFAX, format:'WFAX · USB', language:'USB', ...window,
                faxCall:faxCallSign(call,hz), faxPlan:plan, local:!plan && !!window.local,
                info:'FAX '+(hz+faxTone)/1000+' kHz', aliases:'Wetterfax Weatherfax NOAA WEFAX WFAX '+assigned });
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
