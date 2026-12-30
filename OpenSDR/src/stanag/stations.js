import { locale } from '../i18n.js';
import { stanagWidth, stanagChannels } from './channels.js';

const countries=new Intl.DisplayNames(locale,{type:'region'});
export const stanagRows=stanagChannels.map(channel=>{
    const {call,country,site,khz,frame,service,side,rate}=channel;
    const countryName=countries.of(country);
    const code=frame==='ASCII' ? frame : (frame==='8N1' ? 'ASCII' : 'ITA2')+' · '+frame;
    return {
        station:call+' · '+site, country, countryName, khz, mode:'STANAG',
        world:true, local:true, band:'utility', stanag:channel, width:stanagWidth,
        aliases:['STANAG 4285 STANAG4285 S4285 S-4285',countryName,service,rate+'L',code,
            frame.startsWith('5') ? 'Baudot' : ''].join(' '),
        format:'STANAG 4285 · '+side, info:service+' · '+rate+' bit/s L · '+code
    };
});
export function withStanag(rows) {
    return rows.filter(row=>!row.stanag).concat(stanagRows);
}
