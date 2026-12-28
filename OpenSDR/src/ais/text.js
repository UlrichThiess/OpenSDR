import { language, locale } from '../i18n.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    ship:'Schiff|Vessel|Navire|Nave|Buque|Schip|Statek|Navio',
    track:'Kurs|Track|Route|Rotta|Rumbo|Koers|Kurs|Rota',
    age:'Alter|Age|Âge|Età|Edad|Leeftijd|Wiek|Idade',
    waiting:'Warte…|Waiting…|Attente…|Attesa…|Esperando…|Wachten…|Oczekiwanie…|A aguardar…',
    error:'Dekoder gestoppt|Decoder stopped|Décodeur arrêté|Decoder fermo|Decodificador detenido|Decoder gestopt|Dekoder zatrzymany|Descodificador parado',
    quality:'Symbolqualität gültiger Meldungen der letzten 5 s|Symbol quality of valid messages over 5 s|Qualité des symboles des messages valides sur 5 s|Qualità dei simboli dei messaggi validi in 5 s|Calidad de símbolos de mensajes válidos en 5 s|Symboolkwaliteit van geldige berichten over 5 s|Jakość symboli poprawnych komunikatów z 5 s|Qualidade dos símbolos de mensagens válidas em 5 s',
    draft:'Tiefgang|Draught|Tirant d’eau|Pescaggio|Calado|Diepgang|Zanurzenie|Calado',
    destination:'Ziel|Destination|Destination|Destinazione|Destino|Bestemming|Cel|Destino',
    kind:'Schiffstyp|Vessel type|Type de navire|Tipo di nave|Tipo de buque|Scheepstype|Typ statku|Tipo de navio',
    status:'Navigationsstatus|Navigation status|Statut de navigation|Stato di navigazione|Estado de navegación|Navigatiestatus|Stan nawigacji|Estado de navegação',
    narrow:'Filter zu schmal|Filter too narrow|Filtre trop étroit|Filtro troppo stretto|Filtro demasiado estrecho|Filter te smal|Filtr zbyt wąski|Filtro demasiado estreito'
};
export const text = key => labels[key].split('|')[lang] || labels[key].split('|')[1];
const num = new Intl.NumberFormat(locale,{maximumFractionDigits:2});
export const value = (n,unit='') => Number.isFinite(n) ? num.format(n)+unit : '—';
const statuses = ['In Fahrt mit Maschine','Vor Anker','Manövrierunfähig','Manövrierbehindert',
    'Tiefgangbehindert','Festgemacht','Auf Grund','Beim Fischen','Unter Segeln',
    null,null,'Schleppverband','Schubverband',null,'AIS-SART'];
const kinds = {20:'Bodeneffektfahrzeug',30:'Fischereifahrzeug',31:'Schleppverband',32:'Schleppverband',
    33:'Bagger',34:'Taucherfahrzeug',35:'Militärschiff',36:'Segelboot',37:'Sportboot',40:'Hochgeschwindigkeitsfahrzeug',
    50:'Lotsenboot',51:'Seenotrettung',52:'Schlepper',53:'Hafendienst',54:'Behördenschiff',
    55:'Behördenschiff',58:'Sanitätsschiff',60:'Fahrgastschiff',70:'Frachtschiff',80:'Tanker',90:'Sonstiges Schiff'};

export function shipInfo(row) {
    const lines = [[row.name,row.call,'MMSI '+row.id].filter(Boolean).join(' · ')];
    const kind = row.kind;
    const type = kind && ((language==='de' && (kinds[kind] || (kind>=60 && kinds[kind-kind%10]))) || text('kind')+' '+kind);
    const info = [type,row.eri && 'ERI '+row.eri,row.eni && 'ENI '+row.eni,row.imo && 'IMO '+row.imo].filter(Boolean);
    if (info.length) lines.push(info.join(' · '));
    const length = row.inlandLength || row.length, beam = row.inlandBeam || row.beam;
    const draft = row.inlandDraft || row.draft;
    const dims = [length && beam && value(length)+' × '+value(beam,' m'),draft && text('draft')+' '+value(draft,' m')].filter(Boolean);
    if (dims.length) lines.push(dims.join(' · '));
    if (row.speed != null) lines.push(value(row.speed,' kn')+' · '+value(Math.round(row.speed*185.2)/100,' km/h'));
    const track = [row.track != null && text('track')+' '+value(row.track,'°'),row.distance != null && value(row.distance,' km')].filter(Boolean);
    if (track.length) lines.push(track.join(' · '));
    if (row.lat != null) lines.push(row.lat.toFixed(5)+'°, '+row.lon.toFixed(5)+'°');
    if (row.status < 15) lines.push((language==='de' && statuses[row.status]) || text('status')+' '+row.status);
    const eta = row.eta;
    const dest = [row.destination && text('destination')+' '+row.destination,
        eta && 'ETA '+eta[0]+'.'+eta[1]+'. '+eta[2]+':'+eta[3]+' UTC'].filter(Boolean);
    if (dest.length) lines.push(dest.join(' · '));
    lines.push(row.channels === 3 ? 'AIS 1 / AIS 2' : 'AIS '+row.channel);
    return lines.join('\n');
}
