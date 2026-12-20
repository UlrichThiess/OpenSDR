import { language, locale } from './i18n.js';

const labels = {
    title:['MUF-Weltkarte','MUF world map','Carte mondiale MUF','Mappa mondiale MUF','Mapa mundial de MUF','MUF-wereldkaart','Mapa MUF świata','Mapa mundial da MUF'],
    meaning:['Geschätzte höchste nutzbare Frequenz für einen 3.000-km-Sprung. Keine Empfangsgarantie.',
        'Estimated maximum usable frequency for a 3,000 km hop. Reception is not guaranteed.',
        'Fréquence maximale utilisable estimée pour un bond de 3 000 km. Réception non garantie.',
        'Massima frequenza utilizzabile stimata per un salto di 3.000 km. Ricezione non garantita.',
        'Frecuencia máxima utilizable estimada para un salto de 3000 km. No garantiza la recepción.',
        'Geschatte maximaal bruikbare frequentie voor één sprong van 3.000 km. Geen ontvangstgarantie.',
        'Szacowana maksymalna częstotliwość użytkowa dla skoku 3000 km. Brak gwarancji odbioru.',
        'Frequência máxima utilizável estimada para um salto de 3000 km. A receção não é garantida.'],
    below:['Band unterhalb der MUF','Band below the MUF','Bande sous la MUF','Banda sotto la MUF','Banda por debajo de la MUF','Band onder de MUF','Pasmo poniżej MUF','Banda abaixo da MUF'],
    partial:['Band im Grenzbereich der MUF','Band near the MUF limit','Bande à la limite de la MUF','Banda al limite della MUF','Banda en el límite de la MUF','Band rond de MUF-grens','Pasmo na granicy MUF','Banda no limite da MUF'],
    above:['Band oberhalb der MUF','Band above the MUF','Bande au-dessus de la MUF','Banda sopra la MUF','Banda por encima de la MUF','Band boven de MUF','Pasmo powyżej MUF','Banda acima da MUF'],
    neutral:['Keine MUF-Bewertung für dieses Band','No MUF rating for this band','Pas d’évaluation MUF pour cette bande','Nessuna valutazione MUF per questa banda','Sin evaluación MUF para esta banda','Geen MUF-beoordeling voor deze band','Brak oceny MUF dla tego pasma','Sem avaliação MUF para esta banda'],
    missing:['Locator in den Einstellungen eintragen.','Set a locator in Settings.','Renseigner le locator dans les réglages.','Inserire il locator nelle impostazioni.','Indicar el locator en los ajustes.','Vul de locator in bij de instellingen.','Wprowadzić lokator w ustawieniach.','Definir o localizador nas definições.'],
    loading:['MUF wird geladen …','Loading MUF…','Chargement MUF…','Caricamento MUF…','Cargando MUF…','MUF laden…','Pobieranie MUF…','A carregar MUF…'],
    offline:['Keine aktuellen MUF-Daten','No current MUF data','Données MUF indisponibles','Dati MUF non disponibili','No hay datos MUF actuales','Geen actuele MUF-gegevens','Brak aktualnych danych MUF','Sem dados MUF atuais'],
    failed:['Aktualisierung fehlgeschlagen','Update failed','Échec de la mise à jour','Aggiornamento non riuscito','Error al actualizar','Bijwerken mislukt','Aktualizacja nie powiodła się','Falha na atualização'],
    retrieved:['Abruf','Retrieved','Consultation','Scaricamento','Consulta','Opgehaald','Pobrano','Consulta'],
    refresh:['Aktualisieren','Refresh','Actualiser','Aggiorna','Actualizar','Bijwerken','Odśwież','Atualizar'],
    reset:['Zurück zum Locator','Return to locator','Recentrer sur le locator','Torna al locator','Volver al locator','Terug naar locator','Wróć do lokatora','Voltar ao localizador'],
    opacity:['Deckkraft','Opacity','Opacité','Opacità','Opacidad','Dekking','Krycie','Opacidade'],
    interpolated:['Aus Messpunkten geschätzt','Estimated from soundings','Estimation par sondages','Stima dai sondaggi','Estimación por sondeos','Schatting uit metingen','Szacunek na podstawie pomiarów','Estimativa por sondagens'],
    hint:['Ziehen zum Verschieben · Mausrad zum Zoomen','Drag to pan · Wheel to zoom','Glisser pour déplacer · Molette pour zoomer','Trascinare per spostare · Rotella per lo zoom','Arrastrar para mover · Rueda para ampliar','Slepen om te verschuiven · Muiswiel om te zoomen','Przeciąganie przesuwa · Kółko zmienia skalę','Arrastar para mover · Roda para ampliar']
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
    const time = new Date(field.time).toISOString().slice(11,16) + ' UTC';
    return [failed && mt('failed'), field.points && mt('interpolated'), field.downloaded && mt('retrieved'), time].filter(Boolean).join(' · ');
}
