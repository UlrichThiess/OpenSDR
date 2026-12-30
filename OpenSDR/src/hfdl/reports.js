import { language } from '../i18n.js';
import { stationName } from './stations.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels={
    channel:['Kanal-ID','Channel ID','ID du canal','ID canale','ID de canal','Kanaal-ID','ID kanału','ID do canal'],
    packets:['Datenpakete','Packets','Paquets','Pacchetti','Paquetes','Pakketten','Pakiety','Pacotes'],
    received:['empfangen','received','reçus','ricevuti','recibidos','ontvangen','odebrano','recebidos'],
    errors:['fehlerhaft','with errors','erronés','con errori','con errores','met fouten','z błędami','com erros'],
    sent:['gesendet','sent','envoyés','inviati','enviados','verzonden','wysłano','enviados'],
    delivered:['beim ersten Versuch bestätigt','acknowledged on first attempt','confirmés au premier essai','confermati al primo tentativo','confirmados al primer intento','bij de eerste poging bevestigd','potwierdzono za pierwszym razem','confirmados na primeira tentativa'],
    missed:['fehlerhaft oder verpasst','corrupt or missed','erronés ou manqués','errati o persi','con errores o perdidos','met fouten of gemist','błędne lub pominięte','com erros ou perdidos'],
    searches:['Frequenzwechsel','Frequency changes','Changements de fréquence','Cambi di frequenza','Cambios de frecuencia','Frequentiewisselingen','Zmiany częstotliwości','Mudanças de frequência'],
    disabled:['HFDL deaktiviert','HFDL disabled','HFDL désactivé','HFDL disattivato','HFDL desactivado','HFDL uit','HFDL wyłączone','HFDL desligado']
};
const text=key=>labels[key][lang] ?? labels[key][1];
const join=values=>values.filter(Boolean).join(' · ');
const time=ms=>new Date(ms).toISOString().slice(11,19)+' UTC';

function reportBody(item) {
    const {kind='',performance:p}=item;
    if (kind!=='Performance' && kind!=='ADS-C') {
        return kind==='CPDLC' || kind.startsWith('ACARS') ? item.message?.trim() : '';
    }
    const position=Number.isFinite(item.lat) && Number.isFinite(item.lon) ?
        item.lat.toFixed(5)+'°, '+item.lon.toFixed(5)+'°' : '';
    const values=join([
        item.altitude!=null && Math.round(item.altitude)+' ft',
        item.speed!=null && Math.round(item.speed)+' kn',
        item.track!=null && Math.round(item.track)%360+'°'
    ]);
    if (kind==='ADS-C' && !position && !values) return item.message;
    const lines=[join([item.utcSeconds!=null && time(item.utcSeconds*1000),position]),values];
    if (p) {
        lines.push(text('packets')+' · '+p.received+' '+text('received')+', '+p.errors+' '+text('errors')+
            ', '+p.sent+' '+text('sent')+', '+p.delivered+' '+text('delivered'));
        lines.push('SPDU · '+p.squitters+' '+text('received')+', '+p.missed+' '+text('missed'));
        lines.push(text('searches')+' '+p.searches+' · '+text('disabled')+' '+p.disabled+' s');
    }
    return lines.filter(Boolean).join('\n');
}

// Empfangszeit pro Meldung, Bordzeit nur bei tatsaechlich gemeldeter Position.
// Uebertragungswiederholungen bleiben im Qualitaetszaehler, aber nicht im Verlauf.
export function appendReport(row,item,now) {
    const body=reportBody(item);
    if (!body) return;
    const station=item.performance?.gs || item.gs;
    const channel=item.performance?.channel;
    const title=join([item.kind,station && stationName(station),channel!=null && text('channel')+' '+channel]);
    const content=title+'\n'+body;
    if (row.lastReport===content && now-row.reportAt<30000) return;
    row.lastReport=content;
    row.reportAt=now;
    const date=new Date(now).toISOString().slice(0,10).split('-').reverse().join('.');
    const message=date+' '+time(now)+' · '+content;
    const reports=row.reports ??= [];
    reports.push(message);
    if (reports.length>200) reports.shift();
    row.reportText=reports.join('\n\n');
}
