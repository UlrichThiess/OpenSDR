import { language, locale } from './i18n.js';

const labels = {
    stations:['Sender','Stations','Émetteurs','Emittenti','Emisoras','Zenders','Nadajniki','Estações'],
    stationsHelp:[
        'Graue Punkte markieren die Landesmitte bei unbekanntem Standort. Ein Klick stellt den Sender ein und schließt die Karte. Umschalt+Klick zeigt den nächsten Sender am selben Ort.',
        'Grey dots mark country centres when the site is unknown. Click to tune to the station and close the map. Shift+click shows the next station at the same location.',
        'Un point gris indique le centre du pays si le site est inconnu. Un clic sélectionne la station et ferme la carte. Maj+clic affiche la station suivante au même endroit.',
        'I punti grigi indicano il centro del paese se il sito è sconosciuto. Un clic sintonizza la stazione e chiude la mappa. Maiusc+clic mostra la stazione successiva nello stesso luogo.',
        'Los puntos grises indican el centro del país si se desconoce la ubicación. Un clic sintoniza la emisora y cierra el mapa. Mayús+clic muestra la siguiente emisora en el mismo lugar.',
        'Grijze punten geven het midden van het land aan als de locatie onbekend is. Een klik stemt af op de zender en sluit de kaart. Shift+klik toont de volgende zender op dezelfde plek.',
        'Szare punkty oznaczają środek kraju, gdy lokalizacja jest nieznana. Kliknięcie dostraja odbiornik do stacji i zamyka mapę. Shift+kliknięcie pokazuje kolejną stację w tym miejscu.',
        'Os pontos cinzentos indicam o centro do país quando o local é desconhecido. Um clique sintoniza a estação e fecha o mapa. Shift+clique mostra a estação seguinte no mesmo local.'
    ],
    noStations:['Keine Sender mit Standort oder Land','No stations with a location or country','Aucun émetteur avec un site ou un pays','Nessuna emittente con posizione o paese','No hay emisoras con ubicación o país','Geen zenders met locatie of land','Brak nadajników z lokalizacją lub krajem','Sem estações com localização ou país'],
    water:['Gewässer','Waterways','Hydrographie','Acque','Aguas','Wateren','Wody','Águas'],
    cities:['Städte','Cities','Villes','Città','Ciudades','Steden','Miasta','Cidades'],
    regions:['Regionen','Regions','Régions','Regioni','Regiones','Regio’s','Regiony','Regiões'],
    waterHelp:[
        'Flüsse, Kanäle und große Seen. Für Schiffsfunk und andere Bereiche wird die Auswahl getrennt gespeichert.',
        'Rivers, canals and large lakes. Saved separately for marine radio and other services.',
        'Fleuves, rivières, canaux et grands lacs. Réglage distinct pour la radio maritime et les autres services.',
        'Fiumi, canali e grandi laghi. Impostazione separata per la radio marittima e gli altri servizi.',
        'Ríos, canales y grandes lagos. Ajuste independiente para radio marítima y otros servicios.',
        'Rivieren, kanalen en grote meren. Aparte instelling voor scheepvaart en andere diensten.',
        'Rzeki, kanały i duże jeziora. Osobne ustawienia dla łączności morskiej i pozostałych usług.',
        'Rios, canais e grandes lagos. Definição separada para a rádio marítima e os outros serviços.'
    ],
    citiesHelp:[
        'Hauptstädte sind goldfarben. Beim Hineinzoomen erscheinen weitere Städte ab 500.000, dann ab 250.000 Einwohnern. ● unter 500.000 · ■ ab 500.000 · ◆ ab 1 Million',
        'Capitals are gold. Zoom in to see cities with at least 500,000, then 250,000 residents. ● under 500,000 · ■ 500,000+ · ◆ 1 million+',
        'Capitales en doré. Le zoom ajoute les villes de 500 000 habitants et plus, puis de 250 000 et plus. ● moins de 500 000 · ■ dès 500 000 · ◆ dès 1 million',
        'Capitali in oro. Con lo zoom appaiono le città da 500.000, poi da 250.000 abitanti. ● meno di 500.000 · ■ da 500.000 · ◆ da 1 milione',
        'Capitales en dorado. Al ampliar aparecen ciudades desde 500.000 y después desde 250.000 habitantes. ● menos de 500.000 · ■ desde 500.000 · ◆ desde 1 millón',
        'Hoofdsteden zijn goudkleurig. Bij inzoomen verschijnen steden vanaf 500.000 en daarna vanaf 250.000 inwoners. ● onder 500.000 · ■ vanaf 500.000 · ◆ vanaf 1 miljoen',
        'Stolice są złote. Po przybliżeniu widać miasta od 500 tys., następnie od 250 tys. mieszkańców. ● poniżej 500 tys. · ■ od 500 tys. · ◆ od 1 mln',
        'Capitais a dourado. Ao ampliar aparecem cidades a partir de 500 000 e depois de 250 000 habitantes. ● abaixo de 500 000 · ■ desde 500 000 · ◆ desde 1 milhão'
    ],
    regionsHelp:[
        'Zunächst erscheinen Bundesländer, Kantone und vergleichbare Regionen. Beim Hineinzoomen folgen je nach Land Provinzen, Kreise, Bezirke oder Arrondissements.',
        'States, cantons and equivalent regions appear first. Zoom in for provinces, counties and districts where available.',
        'Les régions, États fédérés et cantons apparaissent en premier. Le zoom révèle les départements, arrondissements ou districts selon le pays.',
        'Prima appaiono regioni, stati federati e cantoni. Ingrandendo la mappa seguono province e distretti dove disponibili.',
        'Primero aparecen estados, cantones y regiones equivalentes. Al ampliar se añaden provincias y distritos según el país.',
        'Eerst verschijnen deelstaten, kantons en vergelijkbare regio’s. Bij inzoomen volgen provincies en districten waar beschikbaar.',
        'Najpierw widać kraje związkowe, kantony i podobne regiony. Po przybliżeniu pojawiają się prowincje, powiaty lub okręgi zależnie od kraju.',
        'Primeiro aparecem estados, cantões e regiões equivalentes. Ao ampliar surgem províncias e distritos conforme o país.'
    ],
    off:['Aus','Off','Désactivé','Disattivato','Desactivado','Uit','Wyłączone','Desativado'],
    title:['Weltkarte','World map','Carte du monde','Mappa mondiale','Mapa mundial','Wereldkaart','Mapa świata','Mapa mundial'],
    maximize:['Maximieren','Maximize','Agrandir','Ingrandisci','Maximizar','Maximaliseren','Maksymalizuj','Maximizar'],
    restore:['Wiederherstellen','Restore','Restaurer','Ripristina','Restaurar','Herstellen','Przywróć','Restaurar'],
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
    ftHelp:[
        'Beim Überfahren eines Rufzeichens zeigen türkisfarbene Linien die direkten Kontakte aus den dekodierten Meldungen. Für beide Stationen muss ein Locator bekannt sein. Ein Klick filtert die Empfangsliste. Ein erneuter Klick oder Esc hebt den Filter auf.',
        'Hovering over a call sign shows direct contacts from decoded messages as turquoise lines. Both stations need a known grid locator. Click a call sign to filter the reception list. Click it again or press Esc to clear the filter.',
        'Au survol d’un indicatif, les lignes turquoise indiquent les contacts directs issus des messages décodés. Les locators des deux stations doivent être connus. Un clic sur un indicatif filtre la liste de réception. Un second clic ou la touche Échap supprime le filtre.',
        'Passando il puntatore su un nominativo, le linee turchesi mostrano i contatti diretti nei messaggi decodificati. Servono i locator di entrambe le stazioni. Un clic su un nominativo filtra i messaggi ricevuti. Un secondo clic o Esc rimuove il filtro.',
        'Al pasar el cursor sobre un indicativo, las líneas turquesas muestran los contactos directos de los mensajes decodificados. Se necesita el localizador de ambas estaciones. Un clic en un indicativo filtra la lista de recepción. Otro clic o la tecla Esc quita el filtro.',
        'Met de muis op een roepnaam tonen turquoise lijnen de directe contacten uit de gedecodeerde berichten. Van beide stations moet de locator bekend zijn. Een klik op een roepnaam filtert de ontvangstlijst. Nogmaals klikken of Esc wist het filter.',
        'Po najechaniu na znak wywoławczy turkusowe linie pokazują bezpośrednie kontakty z dekodowanych wiadomości. Wymagane są lokatory obu stacji. Kliknięcie znaku wywoławczego filtruje listę odbioru. Ponowne kliknięcie lub klawisz Esc usuwa filtr.',
        'Ao passar o cursor sobre um indicativo, as linhas turquesa mostram os contactos diretos das mensagens descodificadas. É necessário conhecer o localizador de ambas as estações. Um clique num indicativo filtra a lista de receção. Outro clique ou a tecla Esc remove o filtro.'
    ],
    model:['Modell','Model','Modèle','Modello','Modelo','Model','Model','Modelo'],
    modelHelp:['MUF(3000) aus den Modellwerten NmF2 und hmF2 von NOAA WAM-IPE.','MUF(3000) from NOAA WAM-IPE model values NmF2 and hmF2.','MUF(3000) estimée à partir de NmF2 et hmF2 du modèle NOAA WAM-IPE.','MUF(3000) da NmF2 e hmF2 del modello NOAA WAM-IPE.','MUF(3000) a partir de NmF2 y hmF2 del modelo NOAA WAM-IPE.','MUF(3000) uit NmF2 en hmF2 van het NOAA WAM-IPE-model.','MUF(3000) z NmF2 i hmF2 modelu NOAA WAM-IPE.','MUF(3000) a partir de NmF2 e hmF2 do modelo NOAA WAM-IPE.'],
    modelPlot:['Näherungswerte aus den Farbstufen der MUF-Karte von NOAA WAM-IPE.','Approximate values from the NOAA WAM-IPE MUF map color scale.','Valeurs approximatives selon les couleurs de la carte MUF NOAA WAM-IPE.','Valori approssimati dai colori della mappa MUF NOAA WAM-IPE.','Valores aproximados según los colores del mapa MUF de NOAA WAM-IPE.','Benadering op basis van de kleuren van de NOAA WAM-IPE MUF-kaart.','Przybliżone wartości z kolorów mapy MUF NOAA WAM-IPE.','Valores aproximados pelas cores do mapa MUF NOAA WAM-IPE.'],
    locators:['Locator','Locator','Locator','Locator','Localizador','Locator','Lokator','Localizador'],
    path:['Pfad','Path','Trajet','Percorso','Trayecto','Pad','Trasa','Trajeto'],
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
