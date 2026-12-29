import stations from './stations.json' with { type: 'json' };
import { locale, t } from '../i18n.js';
import { navtexWidth } from './decoder.js';

const countries = new Intl.DisplayNames(locale, {type:'region'});
const languages = new Intl.DisplayNames(locale, {type:'language'});
const utc = value => value.slice(0,2)+':'+value.slice(2);
const minutes = value => Number(value.slice(0,2))*60+Number(value.slice(2));
const dateLabel = value => value.slice(2)+'.'+value.slice(0,2)+'.';

// B1 ist nur innerhalb des jeweiligen Versorgungsgebiets eindeutig.
// Pro Dienst eine Zeile mit allen Zeiten, auch bei geteilten Sendeplaetzen.
export function navtexRows() {
    return stations.map(([khz,id,call,name,country,area,lat,lon,lang,slots,flag])=>{
        const times = slots.split(' ');
        const season = flag?.includes('-') ? flag.split('-') : null;
        const status = season ? season.map(dateLabel).join('–') : flag==='test' ? t('Testbetrieb') : flag==='?' ? t('Unbestätigt') : '';
        const language = lang.split(',').map(code=>languages.of(code)).join(', ');
        const countryName = countries.of(country);
        const info = ['NAVAREA '+area,language,status].filter(Boolean).join(' · ');
        return {
            world:true, band:'marine', mode:'NAVTEX', khz, width:navtexWidth, language, country, countryName,
            station:'NAVTEX '+id+' · '+name+(call ? ' · '+call : ''), format:'NAVTEX · SITOR-B · 100 Bd · 170 Hz',
            sites:lat==null ? [] : [{name,lat,lon}], info, aliases:[countryName,info,'SITOR B F1B'].join(' '),
            navtex:{id,call,name,season,starts:times.map(minutes),duration:khz===424 ? 17 : 10,
                schedule:times.map(utc).join(' · ')+' UTC'}
        };
    });
}

export function navtexOnAir(plan,date) {
    if (plan.season) {
        const today = (date.getUTCMonth()+1)*100+date.getUTCDate();
        if (today<Number(plan.season[0]) || today>Number(plan.season[1])) return false;
    }
    const now = date.getUTCHours()*60+date.getUTCMinutes();
    return plan.starts.some(start=>(now-start+1440)%1440<plan.duration);
}

// Die bei EiBi als NAVTEX gefuehrten US-Kurzwellenzeiten sind HF-SITOR.
// Gleicher Zeichencode, aber eigene Frequenzen ausserhalb der NAVTEX-Kanaele.
export function withNavtex(rows) {
    return rows.map(row=>/\bNAVTEX\b/i.test(row.station) && !row.navtex
        ? {...row,mode:'NAVTEX',width:navtexWidth,format:'SITOR-B · 100 Bd · 170 Hz',
            station:row.station.replace('NAVTEX','SITOR-B'), aliases:[row.aliases,'NAVTEX SITOR-B'].join(' ')}
        : row).concat(navtexRows());
}
