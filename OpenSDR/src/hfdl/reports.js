import { language } from '../i18n.js';
import { stationName } from './stations.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels={
    LOGON:['Anmeldeanfrage','Logon request','Demande de connexion','Richiesta di accesso','Solicitud de conexión','Aanmeldverzoek','Żądanie logowania','Pedido de ligação'],
    CONFIRM:['Anmeldebestätigung','Logon confirmation','Confirmation de connexion','Conferma di accesso','Confirmación de conexión','Aanmeldbevestiging','Potwierdzenie logowania','Confirmação de ligação'],
    DENIED:['Anmeldung abgelehnt','Logon denied','Connexion refusée','Accesso negato','Conexión denegada','Aanmelding geweigerd','Odmowa logowania','Ligação recusada'],
    RESUME:['Anmeldung fortsetzen','Resume logon','Reprise de connexion','Ripresa della connessione','Reanudar conexión','Aanmelding hervatten','Wznowienie logowania','Retomar ligação'],
    RESUMED:['Wiederanmeldung bestätigt','Resumed logon confirmed','Reconnexion confirmée','Riconnessione confermata','Reconexión confirmada','Heraanmelding bevestigd','Potwierdzenie wznowienia','Reconexão confirmada'],
    LOGOFF:['Abmeldeanfrage','Logoff request','Demande de déconnexion','Richiesta di disconnessione','Solicitud de desconexión','Afmeldverzoek','Żądanie wylogowania','Pedido de desligamento'],
    DATA:['Datenmeldung','Data message','Message de données','Messaggio dati','Mensaje de datos','Databericht','Komunikat danych','Mensagem de dados'],
    Frequency:['Frequenzbericht','Frequency report','Rapport de fréquences','Rapporto sulle frequenze','Informe de frecuencias','Frequentierapport','Raport częstotliwości','Relatório de frequências'],
    'System Table':['Systemtabelle','System table','Table système','Tabella di sistema','Tabla del sistema','Systeemtabel','Tabela systemowa','Tabela do sistema'],
    'System Table Request':['Systemtabelle angefordert','System table requested','Table système demandée','Tabella di sistema richiesta','Tabla del sistema solicitada','Systeemtabel opgevraagd','Żądanie tabeli systemowej','Tabela do sistema solicitada'],
    Echo:['Echomeldung','Echo message','Message écho','Messaggio di eco','Mensaje de eco','Echobericht','Komunikat echa','Mensagem de eco'],
    'ACARS Q0':['Verbindungstest','Link test','Test de liaison','Test di collegamento','Prueba de enlace','Verbindingstest','Test łącza','Teste de ligação'],
    'ACARS SA':['Statusmeldung','Status report','Message d’état','Messaggio di stato','Mensaje de estado','Statusbericht','Komunikat stanu','Mensagem de estado'],
    'ACARS _d':['Empfangsbestätigung','Acknowledgement','Accusé de réception','Conferma di ricezione','Acuse de recibo','Ontvangstbevestiging','Potwierdzenie odbioru','Confirmação de receção'],
    response:['Allgemeine Antwort','General response','Réponse générale','Risposta generale','Respuesta general','Algemeen antwoord','Odpowiedź ogólna','Resposta geral'],
    block:['Block','Block','Bloc','Blocco','Bloque','Blok','Blok','Bloco'],
    duplicate:['Wiederholung','Repeat','Répétition','Ripetizione','Repetición','Herhaling','Powtórzenie','Repetição'],
    noText:['Ohne Klartext','No plain text','Sans texte lisible','Senza testo leggibile','Sin texto legible','Geen leesbare tekst','Brak czytelnej treści','Sem texto legível'],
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
    if (kind!=='Performance' && kind!=='ADS-C' && kind!=='Frequency') {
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

function reportTitle({kind,link,duplicate,ack},body) {
    const type=kind || link;
    if (type.startsWith('ACARS') || type==='ADS-C' || type==='CPDLC') {
        if (body) return type;
        if (duplicate) return join([type,text('duplicate')]);
        if (type==='ACARS _d' && ack==='!') return join([type,text('response')]);
        return join([type,text(labels[type] ? type : 'noText'),
            ack && /^[A-Z0-9]$/.test(ack) && text('block')+' '+ack]);
    }
    // Eine Anmeldung kann gleichzeitig einen Frequenzbericht enthalten.
    const control=link!=='DATA' && link!==type && type!=='RESUMED' && labels[link] && text(link);
    return join([control,labels[type] ? text(type) : type]);
}

// Textlose Bestaetigungen und Tests sind auch kurz hintereinander eigene Ereignisse.
export function appendReport(row,item,now) {
    const body=reportBody(item)?.trim();
    const station=item.performance?.gs || item.gs;
    const channel=item.performance?.channel;
    const title=join([reportTitle(item,body),station && stationName(station),channel!=null && text('channel')+' '+channel]);
    const content=body ? title+'\n'+body : title;
    // Nur das Richtungsbit des empfangenen Pakets auswerten.
    const direction=item.down===true ? '↓ ' : item.down===false ? '↑ ' : '';
    const key=direction+content;
    if (body && row.lastReport===key && now-row.reportAt<30000) return;
    row.lastReport=key;
    row.reportAt=now;
    const date=new Date(now).toISOString().slice(0,10).split('-').reverse().join('.');
    const message=direction+date+' '+time(now)+' · '+content;
    const reports=row.reports ??= [];
    reports.push(message);
    if (reports.length>200) reports.shift();
    row.reportText=reports.join('\n\n');
}
