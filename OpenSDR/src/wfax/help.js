import { language, locale } from '../i18n.js';
import { faxProgram } from './plans.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    acoustic:'Hydroakustische Vorhersage|Hydroacoustic forecast|Prévision hydroacoustique|Previsione idroacustica|Pronóstico hidroacústico|Hydroakoestische verwachting|Prognoza hydroakustyczna|Previsão hidroacústica',
    current:'Laut Plan|Scheduled|Au programme|In programma|Según horario|Volgens schema|Według planu|Programado',
    next:'Nächste Aussendung|Next broadcast|Prochaine émission|Prossima trasmissione|Próxima emisión|Volgende uitzending|Następna emisja|Próxima emissão',
    idle:'Sendepause laut Plan|Scheduled break|Pause prévue|Pausa prevista|Pausa prevista|Geplande pauze|Planowa przerwa|Pausa prevista',
    unknown:'Kein bestätigter Kartenplan|No confirmed chart schedule|Programme des cartes inconnu|Orari delle carte sconosciuti|Horario de mapas desconocido|Kaartenschema onbekend|Brak potwierdzonego planu map|Horário de cartas desconhecido',
    conditional:'bei Bedarf|if applicable|si nécessaire|se necessario|si procede|indien nodig|w razie potrzeby|se necessário',
    surface:'Bodenanalyse|Surface analysis|Analyse de surface|Analisi al suolo|Análisis de superficie|Grondanalyse|Analiza przyziemna|Análise de superfície',
    prelim:'Vorläufige Bodenanalyse|Preliminary surface analysis|Analyse préliminaire|Analisi preliminare|Análisis preliminar|Voorlopige grondanalyse|Analiza wstępna|Análise preliminar',
    pressure:'Bodendruckvorhersage|Surface pressure forecast|Prévision de pression|Previsione della pressione|Previsión de presión|Luchtdrukverwachting|Prognoza ciśnienia|Previsão da pressão',
    forecast:'Vorhersage|Forecast|Prévision|Previsione|Previsión|Verwachting|Prognoza|Previsão',
    sea:'Seegangsanalyse|Sea state|État de la mer|Stato del mare|Estado de la mar|Zeegang|Stan morza|Estado do mar',
    waves:'Seegangsvorhersage|Wave forecast|Prévision des vagues|Previsione onde|Previsión de oleaje|Golfverwachting|Prognoza fal|Previsão de ondas',
    period:'Wellenperiode und Dünung|Wave period and swell|Période et houle|Periodo e onde|Período y oleaje|Golfperiode en deining|Okres fal i rozkołys|Período e ondulação',
    swell:'Dünung|Swell|Houle|Onde lunghe|Mar de fondo|Deining|Rozkołys|Ondulação',
    windSea:'Wind und Seegang|Wind and waves|Vent et vagues|Vento e onde|Viento y oleaje|Wind en golven|Wiatr i fale|Vento e ondas',
    wind:'Windkarte|Wind|Vent|Vento|Viento|Wind|Wiatr|Vento',
    visibility:'Niederschlag und Sicht|Rain and visibility|Pluie et visibilité|Pioggia e visibilità|Lluvia y visibilidad|Regen en zicht|Opady i widoczność|Chuva e visibilidade',
    sst:'Wassertemperatur|Sea temperature|Température de la mer|Temperatura del mare|Temperatura del mar|Watertemperatuur|Temperatura wody|Temperatura do mar',
    upper:'Höhenwetterkarte|Upper air chart|Carte en altitude|Carta in quota|Mapa de altura|Hoogtekaart|Mapa górna|Carta de altitude',
    sat:'Satellitenbild|Satellite image|Image satellite|Immagine satellitare|Imagen de satélite|Satellietbeeld|Obraz satelitarny|Imagem de satélite',
    ice:'Eiskarte|Ice chart|Carte des glaces|Carta dei ghiacci|Mapa de hielos|IJskaart|Mapa lodowa|Carta de gelo',
    iceberg:'Eisbergvorhersage|Iceberg forecast|Prévision des icebergs|Previsione iceberg|Previsión de icebergs|IJsbergverwachting|Prognoza gór lodowych|Previsão de icebergues',
    fronts:'Meeresfronten|Ocean fronts|Fronts océaniques|Fronti oceanici|Frentes oceánicos|Oceaanfronten|Fronty oceaniczne|Frentes oceânicas',
    currents:'Meeresströmungen|Currents|Courants|Correnti|Corrientes|Zeestromingen|Prądy morskie|Correntes',
    weather:'Wetterbericht|Weather report|Bulletin météo|Meteo|Parte meteorológico|Weerbericht|Pogoda|Meteorologia',
    marine:'Seewetterbericht|Marine forecast|Météo marine|Meteo mare|Previsión marítima|Zeeverwachting|Prognoza morska|Meteorologia marítima',
    observation:'Wetterbeobachtungen|Observations|Observations|Osservazioni|Observaciones|Waarnemingen|Obserwacje|Observações',
    cyclone:'Tropische Wirbelstürme|Tropical cyclones|Cyclones tropicaux|Cicloni tropicali|Ciclones tropicales|Tropische cyclonen|Cyklony tropikalne|Ciclones tropicais',
    warning:'Sturmwarnungen|Gale warnings|Avis de tempête|Avvisi di burrasca|Avisos de temporal|Stormwaarschuwingen|Ostrzeżenia sztormowe|Avisos de tempestade',
    navigation:'Nautische Warnungen|Navigation warnings|Avis aux navigateurs|Avvisi ai naviganti|Avisos náuticos|Navigatieberichten|Ostrzeżenia nawigacyjne|Avisos à navegação',
    test:'Testbild|Test chart|Mire|Immagine di prova|Carta de ajuste|Testbeeld|Obraz kontrolny|Imagem de teste',
    schedule:'Sendeplan|Schedule|Horaires|Orari|Horario|Schema|Harmonogram|Horário',
    frequencies:'Frequenzempfehlungen|Recommended frequencies|Fréquences conseillées|Frequenze consigliate|Frecuencias recomendadas|Aanbevolen frequenties|Zalecane częstotliwości|Frequências recomendadas',
    radio:'Funkausbreitung|Radio propagation|Propagation radio|Propagazione radio|Propagación|Propagatie|Propagacja|Propagação',
    fish:'Fischereiinformationen|Fisheries|Pêche|Pesca|Pesca|Visserij|Rybołówstwo|Pesca',
    news:'Nachrichten|News|Actualités|Notizie|Noticias|Nieuws|Wiadomości|Notícias',
    notice:'Mitteilungen|Notices|Avis|Avvisi|Avisos|Mededelingen|Komunikaty|Avisos',
    repeat:'Wiederholung|Repeat|Rediffusion|Replica|Repetición|Herhaling|Powtórka|Repetição'
};
const regions = {
    AtlanticEurope:'Nordatlantik und Europa|North Atlantic and Europe|Atlantique Nord et Europe|Nord Atlantico ed Europa|Atlántico norte y Europa|Noord-Atlantische Oceaan en Europa|Atlantyk Północny i Europa|Atlântico Norte e Europa',
    Atlantic:'Nordatlantik|North Atlantic', NWAtlantic:'Nordwestatlantik|NW Atlantic', NEAtlantic:'Nordostatlantik|NE Atlantic',
    NEPacific:'Nordostpazifik|NE Pacific', NWPacific:'Nordwestpazifik|NW Pacific', SPacific:'Südpazifik|South Pacific',
    Pacific:'Pazifik|Pacific', Arctic:'Arktis|Arctic', Indian:'Indischer Ozean|Indian Ocean', Southern:'Südpolarmeer|Southern Ocean',
    Mediterranean:'Mittelmeer|Mediterranean', Aegean:'Ägäis|Aegean Sea', NorthSea:'Nordsee|North Sea', Baltic:'Ostsee|Baltic Sea',
    Asia:'Asien|Asia', Australia:'Australien|Australia', Tropics:'Tropen|Tropics', Newfoundland:'Neufundland|Newfoundland'
};
const text = key=>labels[key].split('|')[lang];
const dayName = new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'});
function chartName({type,detail}) {
    const area = detail.replace(/\w+/g,key=>{
        const local = regions[key]?.split('|');
        return local?.[lang] || local?.[1] || key;
    }).replace('*',' ('+text('conditional')+')').trim();
    return [text(type),area].filter(Boolean).join(' · ');
}

function chart(slot,day,date) {
    const {start} = slot;
    const time = String(Math.floor(start/60)).padStart(2,'0')+':'+String(start%60).padStart(2,'0');
    const weekday = day ? dayName.format(date.getTime()+day*86400000)+' ' : '';
    return weekday+time+' UTC · '+chartName(slot);
}

function broadcast(row,date) {
    const call = row?.faxCall;
    if (!row?.faxPlan) return {call,current:text('unknown')};
    const {current,next,day} = faxProgram(row.faxPlan,date);
    return {
        call, slot:current,
        nextMinute:next ? day*1440+next.start : Infinity,
        title:current && chartName(current),
        current:current && text('current')+' · '+chart(current,0,date),
        next:next && text('next')+' · '+chart(next,day,date)
    };
}

export function faxHelp(row,date) {
    const {current,next} = broadcast(row,date);
    return [current || text('idle'),next];
}

// Die Liste kann pro Sender mehrere EiBi-Zeitfenster enthalten. Bei
// Gleichwellen zuerst die Auswahl aus Senderliste oder Radioskala nutzen.
export function faxReception(channels,hz,selected,date,demo=false) {
    if (demo) return {current:text('test'),title:text('test')};
    const matches = channels.filter(row=>Math.abs(Math.round(row.khz*1000)-hz)<=180);
    const chosen = matches.find(row=>row.station===selected);
    if (chosen || matches.length<=1) return broadcast(chosen || matches[0],date);
    const plans = matches.map(row=>broadcast(row,date));
    const active = plans.filter(item=>item.slot);
    if (active.length===1) return active[0];
    if (!active.length) return plans.sort((a,b)=>a.nextMinute-b.nextMinute)[0];
    return {current:text('unknown')};
}

export function faxPngName({hz,stamp,speed,program}) {
    // Zeit und Frequenz bleiben sortierbar. Bereiche wie 850/700 hPa
    // duerfen keine Verzeichnistrenner in den Dateinamen uebernehmen.
    const suffix = program?.title?.replace(/[^\p{L}\p{N}+.]+/gu,'-').replace(/^-+|-+$/g,'');
    return ['OpenSDR','WFAX',program?.call,hz+'Hz',stamp,speed+'LPM',suffix].filter(Boolean).join('-')+'.png';
}
