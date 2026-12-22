import { language, locale } from './i18n.js';

const labels = {
    title:['MUF-Weltkarte','MUF world map','Carte mondiale MUF','Mappa mondiale MUF','Mapa mundial de MUF','MUF-wereldkaart','Mapa MUF świata','Mapa mundial da MUF'],
    below:['Band unterhalb der MUF','Band below the MUF','Bande sous la MUF','Banda sotto la MUF','Banda por debajo de la MUF','Band onder de MUF','Pasmo poniżej MUF','Banda abaixo da MUF'],
    partial:['Band im Grenzbereich der MUF','Band near the MUF limit','Bande à la limite de la MUF','Banda al limite della MUF','Banda en el límite de la MUF','Band rond de MUF-grens','Pasmo na granicy MUF','Banda no limite da MUF'],
    above:['Band oberhalb der MUF','Band above the MUF','Bande au-dessus de la MUF','Banda sopra la MUF','Banda por encima de la MUF','Band boven de MUF','Pasmo powyżej MUF','Banda acima da MUF'],
    neutral:['Keine MUF-Bewertung für dieses Band','No MUF rating for this band','Pas d’évaluation MUF pour cette bande','Nessuna valutazione MUF per questa banda','Sin evaluación MUF para esta banda','Geen MUF-beoordeling voor deze band','Brak oceny MUF dla tego pasma','Sem avaliação MUF para esta banda'],
    missing:['Locator in den Einstellungen eintragen.','Set a locator in Settings.','Renseigner le locator dans les réglages.','Inserire il locator nelle impostazioni.','Indicar el locator en los ajustes.','Vul de locator in bij de instellingen.','Wprowadzić lokator w ustawieniach.','Definir o localizador nas definições.'],
    loading:['MUF wird geladen …','Loading MUF…','Chargement MUF…','Caricamento MUF…','Cargando MUF…','MUF laden…','Pobieranie MUF…','A carregar MUF…'],
    offline:['Keine aktuellen Kartendaten','No current map data','Données cartographiques indisponibles','Dati della mappa non disponibili','Datos del mapa no disponibles','Geen actuele kaartgegevens','Brak aktualnych danych mapy','Sem dados atuais do mapa'],
    failed:['Aktualisierung fehlgeschlagen','Update failed','Échec de la mise à jour','Aggiornamento non riuscito','Error al actualizar','Bijwerken mislukt','Aktualizacja nie powiodła się','Falha na atualização'],
    retrieved:['Abruf','Retrieved','Consultation','Scaricamento','Consulta','Opgehaald','Pobrano','Consulta'],
    refresh:['Aktualisieren','Refresh','Actualiser','Aggiorna','Actualizar','Bijwerken','Odśwież','Atualizar'],
    dxArea:['≈ Gebiet, genauer Standort unbekannt','≈ Area, precise location unknown','≈ Zone, position exacte inconnue','≈ Area, posizione esatta sconosciuta','≈ Zona, ubicación exacta desconocida','≈ Gebied, exacte locatie onbekend','≈ Obszar, dokładna lokalizacja nieznana','≈ Área, localização exata desconhecida'],
    dxCount:['DX-Spots mit Ortsangabe / alle aktuellen Spots','Located DX spots / all recent spots','Spots DX localisés / tous les spots récents','Spot DX localizzati / tutti gli spot recenti','Anuncios DX ubicados / todos los recientes','DX-spots met locatie / alle recente spots','Spoty DX z lokalizacją / wszystkie aktualne spoty','Anúncios DX localizados / todos os recentes'],
    locators:['Locator','Locator','Locator','Locator','Localizador','Locator','Lokator','Localizador'],
    daylight:['Tag/Nacht','Day/night','Jour/nuit','Giorno/notte','Día/noche','Dag/nacht','Dzień/noc','Dia/noite'],
    opacity:['Deckkraft','Opacity','Opacité','Opacità','Opacidad','Dekking','Krycie','Opacidade'],
};
const column = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
export const mt = key => labels[key][column];
const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits:1 });
export const mufNumber = n => decimal.format(n);
export function mufReading(value) {
    if (!value) return '';
    if (value.mhz) return '≈ ' + mufNumber(value.mhz) + ' MHz' + (value.fof2 ? ' · foF2 ≈ ' + mufNumber(value.fof2) + ' MHz' : '');
    if (value.low === 0) return '< ' + mufNumber(value.high) + ' MHz';
    if (!Number.isFinite(value.high)) return '≥ ' + mufNumber(value.low) + ' MHz';
    return mufNumber(value.low) + '–' + mufNumber(value.high) + ' MHz';
}

export function mufStatus({ field, pending, failed }) {
    if (!field) return mt(pending ? 'loading' : 'offline');
    return failed ? mt('failed') : '';
}

export function mufTime(field) {
    if (!field) return '';
    const time = new Date(field.time).toISOString().slice(11,16) + ' UTC';
    return field.downloaded ? mt('retrieved') + ' ' + time : time;
}
