import { language, locale } from './i18n.js';

const labels = {
    title:['Weltkarte','World map','Carte du monde','Mappa mondiale','Mapa mundial','Wereldkaart','Mapa świata','Mapa mundial'],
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
    wsprLoading:['Laden …','Loading…','Chargement…','Caricamento…','Cargando…','Laden…','Pobieranie…','A carregar…'],
    wsprEmpty:['Keine Meldungen','No reports','Aucun rapport','Nessun rapporto','Sin informes','Geen meldingen','Brak raportów','Sem relatos'],
    wsprHelp:['WSPR-Empfangswege der letzten 15 Minuten. Helle Punkte markieren die Empfänger.','WSPR paths in the last 15 minutes. Bright dots mark receivers.','Trajets WSPR des 15 dernières minutes. Points clairs aux récepteurs.','Percorsi WSPR degli ultimi 15 minuti. Punti chiari sui ricevitori.','Trayectos WSPR de los últimos 15 minutos. Puntos claros en los receptores.','WSPR-paden van de laatste 15 minuten. Lichte punten markeren de ontvangers.','Trasy WSPR z ostatnich 15 minut. Jasne punkty oznaczają odbiorniki.','Percursos WSPR dos últimos 15 minutos. Pontos claros nos recetores.'],
    forecast:['MUF-Vorhersage','MUF forecast','Prévision MUF','Previsione MUF','Previsión de MUF','MUF-verwachting','Prognoza MUF','Previsão MUF'],
    now:['Jetzt','Now','Maintenant','Ora','Ahora','Nu','Teraz','Agora'],
    model:['Modell','Model','Modèle','Modello','Modelo','Model','Model','Modelo'],
    prediction:['Prognose','Forecast','Prévision','Previsione','Previsión','Verwachting','Prognoza','Previsão'],
    forecastFailed:['Vorhersage nicht verfügbar','Forecast unavailable','Prévision indisponible','Previsione non disponibile','Previsión no disponible','Verwachting niet beschikbaar','Prognoza niedostępna','Previsão indisponível'],
    modelHelp:['MUF(3000) aus den Modellwerten NmF2 und hmF2 von NOAA WAM-IPE.','MUF(3000) from NOAA WAM-IPE model values NmF2 and hmF2.','MUF(3000) estimée à partir de NmF2 et hmF2 du modèle NOAA WAM-IPE.','MUF(3000) da NmF2 e hmF2 del modello NOAA WAM-IPE.','MUF(3000) a partir de NmF2 y hmF2 del modelo NOAA WAM-IPE.','MUF(3000) uit NmF2 en hmF2 van het NOAA WAM-IPE-model.','MUF(3000) z NmF2 i hmF2 modelu NOAA WAM-IPE.','MUF(3000) a partir de NmF2 e hmF2 do modelo NOAA WAM-IPE.'],
    modelPlot:['Näherungswerte aus den Farbstufen der MUF-Karte von NOAA WAM-IPE.','Approximate values from the NOAA WAM-IPE MUF map color scale.','Valeurs approximatives selon les couleurs de la carte MUF NOAA WAM-IPE.','Valori approssimati dai colori della mappa MUF NOAA WAM-IPE.','Valores aproximados según los colores del mapa MUF de NOAA WAM-IPE.','Benadering op basis van de kleuren van de NOAA WAM-IPE MUF-kaart.','Przybliżone wartości z kolorów mapy MUF NOAA WAM-IPE.','Valores aproximados pelas cores do mapa MUF NOAA WAM-IPE.'],
    forecastHelp:['NOAA veröffentlicht bis zu 48 Stunden ab Modellstart. Der graue Abschnitt ist noch nicht verfügbar. DX-Spots und WSPR zeigen Live-Daten und pausieren während der Vorhersage.','NOAA publishes up to 48 hours from model initialization. The gray section is unavailable. Live DX spots and WSPR pause during forecasts.','NOAA publie jusqu’à 48 h à partir du début du modèle. La partie grise est indisponible. Les spots DX et WSPR sont suspendus.','NOAA pubblica fino a 48 ore dall’avvio del modello. La parte grigia non è disponibile. Spot DX e WSPR sono sospesi.','NOAA publica hasta 48 horas desde el inicio del modelo. La sección gris no está disponible. Se pausan los spots DX y WSPR.','NOAA publiceert tot 48 uur na de modelstart. Het grijze deel is niet beschikbaar. DX-spots en WSPR worden gepauzeerd.','NOAA publikuje do 48 godzin od startu modelu. Szary zakres jest niedostępny. Spoty DX i WSPR są wstrzymane.','A NOAA publica até 48 horas a partir do início do modelo. A parte cinzenta não está disponível. Os spots DX e WSPR ficam em pausa.'],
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
    if (value.mhz) return mufNumber(value.mhz) + ' MHz' + (value.fof2 ? ' · foF2 ' + mufNumber(value.fof2) + ' MHz' : '');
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
