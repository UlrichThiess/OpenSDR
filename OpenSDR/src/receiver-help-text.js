// Erklaerungen fuer alle sichtbaren Einstellungen beider USB-Empfaenger.
import { extraLanguages, helpTexts } from './translations-eu.js';
export const receiverHelp = [
    {
        "id": "usb-select-device",
        "label": "Gerät wechseln",
        "text": {
            "de": "Öffnet die USB-Geräteauswahl. Beim Wechsel werden die gespeicherten Einstellungen des gewählten Empfängers geladen.",
            "en": "Opens USB device selection. Switching loads the saved settings for the selected receiver.",
            "fr": "Ouvre le choix du périphérique USB. Le changement charge les réglages enregistrés du récepteur choisi.",
            "it": "Apre la selezione del dispositivo USB. Il cambio carica le impostazioni salvate del ricevitore scelto."
        }
    },
    {
        "id": "rsp-tuner",
        "label": "Tuner",
        "text": {
            "de": "Wählt Tuner 1 oder Tuner 2 des RSPduo. OpenSDR nutzt jeweils einen Tuner. Die Antenne muss am Eingang des gewählten Tuners angeschlossen sein.",
            "en": "Selects RSPduo tuner 1 or 2. OpenSDR uses one tuner at a time. The antenna must be connected to the selected tuner.",
            "fr": "Choisit le tuner 1 ou 2 du RSPduo. OpenSDR utilise un seul tuner à la fois. L’antenne doit être raccordée à l’entrée du tuner sélectionné.",
            "it": "Seleziona il tuner 1 o 2 del RSPduo. OpenSDR usa un tuner alla volta. L’antenna deve essere collegata all’ingresso del tuner selezionato."
        }
    },
    {
        "id": "rsp-antenna",
        "label": "Antenneneingang",
        "text": {
            "de": "SMA ist der 50-Ohm-Antenneneingang. Hi-Z ist der hochohmige Eingang an Tuner 1 für Frequenzen bis 30 MHz. Tuner 2 verwendet SMA.",
            "en": "SMA is the 50-ohm antenna input. Hi-Z is the high-impedance input on tuner 1 for frequencies up to 30 MHz. Tuner 2 uses SMA.",
            "fr": "SMA est l’entrée d’antenne de 50 ohms. Hi-Z est l’entrée à haute impédance du tuner 1 jusqu’à 30 MHz. Le tuner 2 utilise SMA.",
            "it": "SMA è l’ingresso d’antenna da 50 ohm. Hi-Z è l’ingresso ad alta impedenza del tuner 1 fino a 30 MHz. Il tuner 2 usa SMA."
        }
    },
    {
        "id": "rsp-lna",
        "label": "LNA-Stufe",
        "text": {
            "de": "Regelt die HF-Vorverstärkung. Eine höhere Stufe bedeutet weniger Verstärkung und mehr Reserve bei starken Signalen. Die verfügbaren Stufen hängen von der Frequenz ab.",
            "en": "Controls RF preamplification. A higher setting means less gain and more headroom for strong signals. Available settings depend on frequency.",
            "fr": "Règle la préamplification HF. Un niveau plus élevé réduit le gain et augmente la marge pour les signaux forts. Les niveaux disponibles dépendent de la fréquence.",
            "it": "Regola la preamplificazione RF. Un valore maggiore riduce il guadagno e aumenta il margine per segnali forti. I livelli disponibili dipendono dalla frequenza."
        }
    },
    {
        "id": "rsp-agc",
        "label": "Automatische ZF-Verstärkung",
        "text": {
            "de": "Regelt die Verstärkung der Zwischenfrequenz automatisch. Bei Nein lässt sich die ZF-Verstärkungsreduktion manuell einstellen.",
            "en": "Automatically controls intermediate-frequency gain. When off, IF gain reduction can be set manually.",
            "fr": "Règle automatiquement le gain de fréquence intermédiaire. Si désactivé, la réduction du gain FI peut être réglée manuellement.",
            "it": "Regola automaticamente il guadagno a frequenza intermedia. Se disattivato, la riduzione del guadagno FI è regolabile manualmente."
        }
    },
    {
        "id": "rsp-gr",
        "label": "ZF-Verstärkungsreduktion (dB)",
        "text": {
            "de": "Manuelle Verringerung der ZF-Verstärkung in dB. Ein höherer Wert bedeutet weniger Verstärkung. Der Wert ist nur bei ausgeschalteter automatischer ZF-Verstärkung einstellbar.",
            "en": "Manual IF gain reduction in dB. A higher value means less gain. Available only when automatic IF gain is off.",
            "fr": "Réduction manuelle du gain FI en dB. Une valeur plus élevée réduit le gain. Disponible uniquement si le gain FI automatique est désactivé.",
            "it": "Riduzione manuale del guadagno FI in dB. Un valore maggiore riduce il guadagno. Disponibile solo con il guadagno FI automatico disattivato."
        }
    },
    {
        "id": "rsp-fm-notch",
        "label": "UKW-Sperrfilter",
        "text": {
            "de": "Dämpft starke UKW-Rundfunksignale vor der Verarbeitung. Das kann Übersteuerung beim Empfang anderer Bänder verringern. Zum Hören von UKW-Radio ausgeschaltet lassen.",
            "en": "Attenuates strong FM broadcast signals before processing. This can reduce overload when receiving other bands. Leave it off when listening to FM radio.",
            "fr": "Atténue les signaux forts de radiodiffusion FM avant le traitement. Peut réduire la saturation sur d’autres bandes. Laisser désactivé pour écouter la radio FM.",
            "it": "Attenua i segnali forti della radio FM prima dell’elaborazione. Può ridurre la saturazione sulle altre bande. Lasciare disattivato per ascoltare la radio FM."
        }
    },
    {
        "id": "rsp-dab-notch",
        "label": "DAB-Sperrfilter",
        "text": {
            "de": "Dämpft starke DAB-Signale, die den Empfang anderer Bänder stören können. Zum DAB-Empfang ausgeschaltet lassen.",
            "en": "Attenuates strong DAB signals that may interfere with other bands. Leave it off for DAB reception.",
            "fr": "Atténue les signaux DAB forts pouvant perturber les autres bandes. Laisser désactivé pour recevoir le DAB.",
            "it": "Attenua i segnali DAB forti che possono disturbare le altre bande. Lasciare disattivato per ricevere il DAB."
        }
    },
    {
        "id": "rsp-am-notch",
        "label": "MW-Sperrfilter · Tuner 1",
        "text": {
            "de": "Dämpft starke Mittelwellensender beim Empfang anderer Frequenzbereiche. In OpenSDR für Tuner 1 verfügbar. Für gewünschten Mittelwellenempfang ausgeschaltet lassen.",
            "en": "Attenuates strong medium-wave stations when receiving other frequency ranges. Available for tuner 1 in OpenSDR. Leave it off to receive medium wave.",
            "fr": "Atténue les stations fortes en ondes moyennes lors de la réception d’autres plages. Disponible pour le tuner 1 dans OpenSDR. Désactiver pour recevoir les ondes moyennes.",
            "it": "Attenua le stazioni forti in onde medie durante la ricezione di altre gamme. Disponibile per il tuner 1 in OpenSDR. Disattivare per ricevere le onde medie."
        }
    },
    {
        "id": "rsp-bias",
        "label": "Bias-Tee · Tuner 2",
        "text": {
            "de": "Speist Gleichspannung über den Antennenanschluss von Tuner 2 ein, etwa für eine aktive Antenne oder einen Vorverstärker. Nur einschalten, wenn das angeschlossene Gerät dafür geeignet ist.",
            "en": "Supplies DC through the tuner 2 antenna connector, for an active antenna or preamplifier. Enable only if the connected equipment supports this supply.",
            "fr": "Fournit une tension continue par l’entrée d’antenne du tuner 2, pour une antenne active ou un préamplificateur. Activer uniquement si le matériel raccordé accepte cette alimentation.",
            "it": "Fornisce corrente continua tramite il connettore d’antenna del tuner 2, per un’antenna attiva o un preamplificatore. Attivare solo se il dispositivo collegato supporta questa alimentazione."
        }
    },
    {
        "id": "agc",
        "label": "Automatische HF-Verstärkung",
        "text": {
            "de": "Lässt den Empfänger seine HF-Verstärkung automatisch regeln. Bei Nein lässt sich die Verstärkung manuell einstellen.",
            "en": "Lets the receiver control RF gain automatically. When off, gain can be set manually.",
            "fr": "Laisse le récepteur régler automatiquement le gain HF. Si désactivé, le gain peut être réglé manuellement.",
            "it": "Lascia che il ricevitore regoli automaticamente il guadagno RF. Se disattivato, il guadagno è regolabile manualmente."
        }
    },
    {
        "id": "gain",
        "label": "Manuelle Verstärkung",
        "text": {
            "de": "Verstärkt das Eingangssignal bei ausgeschalteter Automatik. Zu viel Verstärkung kann Übersteuerung und zusätzliche Störsignale verursachen; bei starken Sendern den Wert reduzieren.",
            "en": "Amplifies the input signal when automatic gain is off. Excessive gain can cause overload and spurious signals; reduce it for strong stations.",
            "fr": "Amplifie le signal d’entrée lorsque le gain automatique est désactivé. Un gain excessif peut provoquer saturation et signaux parasites ; le réduire pour les stations fortes.",
            "it": "Amplifica il segnale in ingresso con il guadagno automatico disattivato. Un guadagno eccessivo può causare saturazione e segnali spuri; ridurre il guadagno per stazioni forti."
        }
    },
    {
        "id": "bandwidth",
        "label": "Filterbreite",
        "text": {
            "de": "Bestimmt die Breite des Empfangsfilters um den abgestimmten Sender. Schmaler unterdrückt mehr Nachbarkanäle und Rauschen, kann aber Nutzsignal abschneiden. Bei WFM und DAB ist die Breite fest vorgegeben.",
            "en": "Sets the receive filter width around the tuned station. Narrower filters reject more adjacent signals and noise but may cut the wanted signal. WFM and DAB use a fixed width.",
            "fr": "Définit la largeur du filtre autour de la station reçue. Un filtre étroit réduit le bruit et les canaux voisins, mais peut couper le signal utile. Largeur fixe en WFM et DAB.",
            "it": "Imposta la larghezza del filtro attorno alla stazione sintonizzata. Filtri stretti riducono rumore e canali adiacenti, ma possono tagliare il segnale utile. WFM e DAB usano una larghezza fissa."
        }
    },
    {
        "id": "sample-rate",
        "label": "Abtastrate",
        "text": {
            "de": "Bestimmt, wie viel HF-Spektrum der Empfänger gleichzeitig liefert. Höhere Werte zeigen einen breiteren Frequenzbereich und benötigen mehr USB-Daten und Rechenleistung. DAB verwendet 2,048 MS/s. Der RSPduo unterstützt bis 10 MS/s und Hardwarefilter bis 8 MHz.",
            "en": "Determines how much RF spectrum the receiver supplies at once. Higher values show a wider range and require more USB data and processing. DAB uses 2.048 MS/s. The RSPduo supports up to 10 MS/s and hardware filters up to 8 MHz.",
            "fr": "Détermine la largeur du spectre HF fourni simultanément. Une valeur plus élevée élargit la plage et demande plus de données USB et de calcul. Le DAB utilise 2,048 Méch/s. Le RSPduo prend en charge jusqu’à 10 Méch/s et des filtres matériels jusqu’à 8 MHz.",
            "it": "Determina quanto spettro RF fornisce il ricevitore contemporaneamente. Valori maggiori mostrano una gamma più ampia e richiedono più dati USB e calcoli. Il DAB usa 2,048 MS/s. Il RSPduo supporta fino a 10 MS/s e filtri hardware fino a 8 MHz."
        }
    },
    {
        "id": "direct-sampling",
        "label": "Kurzwelle / Direct Sampling",
        "text": {
            "de": "Für RTL-SDR-Geräte mit direkter Kurzwellenabtastung. I oder Q muss zur Beschaltung des Sticks passen. Bei Geräten mit normalem Tunerempfang, etwa einem RTL-SDR mit Aufwärtsmischer, ausgeschaltet lassen.",
            "en": "For RTL-SDR devices with direct shortwave sampling. I or Q must match the hardware wiring. Leave off for normal tuner reception, including an RTL-SDR with an upconverter.",
            "fr": "Pour les RTL-SDR avec échantillonnage direct des ondes courtes. I ou Q doit correspondre au câblage. Laisser désactivé avec une réception par tuner, notamment avec un convertisseur élévateur.",
            "it": "Per RTL-SDR con campionamento diretto delle onde corte. I o Q deve corrispondere al cablaggio. Lasciare disattivato per la ricezione con tuner, incluso un RTL-SDR con convertitore verso l’alto."
        }
    },
    {
        "id": "ppm",
        "label": "Frequenzkorrektur",
        "text": {
            "de": "Gleicht den Frequenzfehler des Empfängeroszillators aus. An einem Sender mit bekannter Frequenz so einstellen, dass seine tatsächliche Frequenz und die Anzeige übereinstimmen.",
            "en": "Compensates receiver oscillator frequency error. Adjust using a station of known frequency until its actual frequency matches the display.",
            "fr": "Compense l’erreur de fréquence de l’oscillateur du récepteur. Régler sur une station de fréquence connue jusqu’à ce que sa fréquence réelle corresponde à l’affichage.",
            "it": "Compensa l’errore di frequenza dell’oscillatore del ricevitore. Regolare su una stazione di frequenza nota finché la frequenza reale coincide con quella visualizzata."
        }
    },
    {
        "id": "stereo",
        "label": "UKW-Stereo",
        "text": {
            "de": "Aktiviert die Stereoauswertung bei WFM. Schwache UKW-Signale können in Mono ruhiger klingen. In anderen Betriebsarten ist diese Einstellung ohne Wirkung.",
            "en": "Enables stereo decoding in WFM. Weak FM signals may sound quieter in mono. This setting has no effect in other modes.",
            "fr": "Active le décodage stéréo en WFM. Les signaux FM faibles peuvent être moins bruyants en mono. Aucun effet dans les autres modes.",
            "it": "Attiva la decodifica stereo in WFM. I segnali FM deboli possono avere meno rumore in mono. Nessun effet negli altri modi."
        }
    },
    {
        "id": "bias-tee",
        "label": "Bias-Tee",
        "text": {
            "de": "Speist Gleichspannung über den Antennenanschluss ein, sofern der Stick das unterstützt. Nur für dafür geeignete aktive Antennen oder Vorverstärker einschalten.",
            "en": "Supplies DC through the antenna connector if the stick supports it. Enable only for compatible active antennas or preamplifiers.",
            "fr": "Fournit une tension continue par l’entrée d’antenne si la clé le permet. Activer uniquement pour des antennes actives ou préamplificateurs compatibles.",
            "it": "Fornisce corrente continua tramite il connettore d’antenna se la chiavetta lo supporta. Attivare solo per antenne attive o preamplificatori compatibili."
        }
    },
    {
        "id": "squelch",
        "label": "Rauschsperre",
        "text": {
            "de": "Blendet Audio bei zu schwachem Signal aus. 0 schaltet die Rauschsperre ab; höhere Werte verlangen ein stärkeres Signal. Nur in den dafür unterstützten Betriebsarten aktiv.",
            "en": "Mutes audio when the signal is too weak. 0 disables squelch; higher values require a stronger signal. Active only in supported modes.",
            "fr": "Coupe le son lorsque le signal est trop faible. 0 désactive le silencieux ; une valeur plus élevée exige un signal plus fort. Actif uniquement dans les modes compatibles.",
            "it": "Silenzia l’audio se il segnale è troppo debole. 0 disattiva lo squelch; valori maggiori richiedono un segnale più forte. Attivo solo nei modi supportati."
        }
    },
    {
        "id": "deemphasis",
        "label": "UKW-Deemphasis",
        "text": {
            "de": "Gleicht die senderseitige Höhenanhebung beim UKW-Rundfunk aus. Üblich sind 50 µs in Europa und 75 µs in Nordamerika. Ein falscher Wert verändert die Höhenwiedergabe.",
            "en": "Compensates FM broadcast pre-emphasis. Typical values are 50 µs in Europe and 75 µs in North America. An incorrect value changes treble reproduction.",
            "fr": "Compense la préaccentuation des aigus en radiodiffusion FM. Valeurs usuelles : 50 µs en Europe et 75 µs en Amérique du Nord. Une valeur incorrecte modifie les aigus.",
            "it": "Compensa la preenfasi degli acuti nella radio FM. Valori usuali: 50 µs in Europa e 75 µs in Nord America. Un valore errato modifica la resa degli acuti."
        }
    },
    {
        "id": "cw-tone",
        "label": "CW-Tonhöhe",
        "text": {
            "de": "Bestimmt die hörbare Tonhöhe eines auf die Empfangsfrequenz abgestimmten CW-Signals. Wirkt nur im CW-Modus.",
            "en": "Sets the audible pitch of a CW signal tuned to the receive frequency. Applies only in CW mode.",
            "fr": "Définit la hauteur audible d’un signal CW accordé sur la fréquence de réception. Uniquement en mode CW.",
            "it": "Imposta l’altezza udibile di un segnale CW sintonizzato sulla frequenza di ricezione. Solo nel modo CW."
        }
    },
    {
        "id": "buffers-per-second",
        "label": "Puffer / Latenz",
        "text": {
            "de": "Bestimmt die Länge der eingelesenen Datenblöcke. Kleine Blöcke können schneller verarbeitet werden, erzeugen aber mehr Aufrufe. Die angegebene Blockdauer ist nicht die gesamte Audioverzögerung.",
            "en": "Sets the duration of input data blocks. Small blocks can be processed sooner but require more calls. The stated block duration is not the total audio delay.",
            "fr": "Définit la durée des blocs de données reçus. Les petits blocs peuvent être traités plus tôt, mais demandent davantage d’appels. Cette durée n’est pas le retard audio total.",
            "it": "Imposta la durata dei blocchi di dati ricevuti. Blocchi piccoli possono essere elaborati prima ma richiedono più chiamate. La durata del blocco non è il ritardo audio totale."
        }
    },
    {
        "id": "volume",
        "label": "Lautstärke",
        "text": {
            "de": "Regelt die Audioausgabe. Die Verstärkung des Empfängers und die gemessenen Signalpegel ändern sich dadurch nicht. M schaltet den Ton stumm oder wieder ein.",
            "en": "Controls audio output volume without changing receiver gain or measured signal levels. M toggles mute.",
            "fr": "Règle le volume audio sans modifier le gain du récepteur ni les niveaux mesurés. M active ou désactive le mode muet.",
            "it": "Regola il volume audio senza modificare il guadagno del ricevitore o i livelli misurati. M attiva o disattiva l’audio."
        }
    }
];

export const settingsHelp = [
    {
        id: 'help-enabled',
        text: {
            de: 'Schaltet die Erklärungsfenster ein oder aus. Bei Ja erscheint nach kurzem Verweilen eine Erklärung. Sie folgt dem Mauszeiger innerhalb der Einstellung und verschwindet beim Verlassen.',
            en: 'Enables or disables explanation popups. When enabled, an explanation appears after a short hover, follows the pointer within the setting and closes when the pointer leaves the setting.',
            fr: 'Active ou désactive les explications. Après un court survol, le texte suit le pointeur dans le réglage et disparaît lorsque le pointeur quitte le réglage.',
            it: 'Attiva o disattiva le spiegazioni. Dopo una breve sosta, il testo segue il puntatore nell’impostazione e scompare quando il puntatore lascia l’impostazione.'
        }
    },
    {
        id: 'source-button',
        text: {
            de: 'USB verwendet einen angeschlossenen RTL-SDR oder SDRplay-Empfänger. Testsignal erzeugt Empfangsdaten ohne Gerät. KiwiSDR öffnet eine Liste öffentlicher Fernempfänger. Plus speichert eine geprüfte Verbindung und startet den Empfang. Gespeicherte Verbindungen stehen unter Quelle. Minus entfernt die jeweilige Verbindung. Ein Quellenwechsel beendet den bisherigen Empfang.',
            en: 'USB uses a connected RTL-SDR or SDRplay receiver. Test signal generates reception data without a device. KiwiSDR opens a list of public remote receivers. Plus saves a checked connection and starts reception; saved connections appear below Source, each with a remove button. Changing source stops the previous reception.',
            fr: 'USB utilise un récepteur RTL-SDR ou SDRplay connecté. Le signal de test génère des données sans appareil. KiwiSDR ouvre une liste de récepteurs distants publics. Plus enregistre une connexion vérifiée et démarre la réception ; les connexions enregistrées apparaissent sous Source avec un bouton de suppression. Le changement de source arrête la réception précédente.',
            it: 'USB usa un ricevitore RTL-SDR o SDRplay collegato. Il segnale di prova genera dati senza un dispositivo. KiwiSDR apre un elenco di ricevitori remoti pubblici. Più salva una connessione verificata e avvia la ricezione; le connessioni salvate appaiono sotto Sorgente con un pulsante di rimozione. Il cambio di sorgente arresta la ricezione precedente.'
        }
    },
    {
        id: 'radio-dial-enabled',
        text: {
            de: 'Zeigt mögliche Sender, Betriebsarten und Bänder im Signal-Wasserfall. Ein Klick auf Rahmen oder Namen stellt Frequenz und Betriebsart ein. Ziehen verschiebt den Ausschnitt. Bei Platzmangel stehen die Namen in mehreren Zeilen. Das Erklärungsfenster zeigt darunter Zielfrequenz und Betriebsart. Die Senderliste enthält auch die örtlichen Einträge. TV-Kanäle aktivieren DVB-T / T2. Unter Bandwahl lassen sich Land und Ort wählen.',
            en: 'Shows possible stations, modes and bands on the RF waterfall. Click a frame or name to tune the frequency and mode. Drag to pan. Labels stack when space is limited. The tooltip shows the target frequency and mode below the names. The station list includes local entries. TV channels select DVB-T / T2. Country and location filters are under Bands.',
            fr: 'Affiche les stations possibles, les modes et les bandes sur la cascade RF. Un clic sur le cadre ou le nom règle la fréquence et le mode. Le glissement déplace la vue. Les noms occupent plusieurs lignes si nécessaire. L’infobulle indique la fréquence cible et le mode sous les noms. La liste inclut les stations locales. Les canaux TV activent le DVB-T / T2. Le pays et le lieu se règlent dans Bandes.',
            it: 'Mostra stazioni possibili, modi e bande nella cascata RF. Un clic sulla cornice o sul nome imposta frequenza e modo. Il trascinamento sposta la vista. Se necessario i nomi occupano più righe. Sotto i nomi sono indicati la frequenza di destinazione e il modo. L’elenco include le stazioni locali. I canali TV attivano DVB-T / T2. Paese e località si scelgono in Bande.'
        }
    },
    {
        id: 'news-ticker-enabled',
        text: {
            de: 'Zeigt neue RDS-/DLS- und TMC-/TPEG-Meldungen als Lauftext im Kopf an. Bei Ja bleibt der grüne Rahmen auch ohne Meldung sichtbar; bei Nein werden Rahmen und Lauftext ausgeblendet.',
            en: 'Shows new RDS/DLS and TMC/TPEG messages as scrolling text in the header. When enabled, the green frame remains visible without a message. Disabling hides both frame and text.',
            fr: 'Affiche les nouveaux messages RDS/DLS et TMC/TPEG en texte défilant dans l’en-tête. Le cadre vert reste visible même sans message. Désactiver masque le cadre et le texte.',
            it: 'Mostra i nuovi messaggi RDS/DLS e TMC/TPEG come testo scorrevole nell’intestazione. Il bordo verde resta visibile anche senza messaggi. Disattivando, bordo e testo scompaiono.'
        }
    },
    {
        id: 'ad-mute',
        text: {
            de: 'Schaltet den Ton stumm, sobald eine RDS-/DLS-Meldung das Wort „Werbung“ enthält. Der Ton kehrt zur nächsten vollen oder halben Stunde zurück. Mit M oder Stumm lässt sich der Ton vorzeitig wieder einschalten.',
            en: 'Mutes audio when an RDS/DLS message contains the German word “Werbung”. Audio returns at the next full or half hour. M or Mute restores audio sooner.',
            fr: 'Coupe le son lorsqu’un message RDS/DLS contient le mot allemand « Werbung ». Le son revient à la prochaine heure ou demi-heure. M ou Muet permet de rétablir le son plus tôt.',
            it: 'Disattiva l’audio quando un messaggio RDS/DLS contiene la parola tedesca «Werbung». L’audio torna alla prossima ora o mezz’ora. M o Muto consente di riattivare l’audio prima.'
        }
    },
    {
        id: 'band-locator',
        text: {
            de: 'Maidenhead-Locator mit 4, 6 oder 8 Zeichen, zum Beispiel JN37SV. Die Radioskala und die Senderliste zeigen alle Länder im Feld. Ohne Locator gilt die Browsersprache. Ein manuell gewähltes Land hat Vorrang. Die Auswertung erfolgt lokal.',
            en: 'A Maidenhead locator has 4, 6 or 8 characters, e.g. JN37SV. The dial and station list include all countries in the square. A blank field uses the browser language. A manual country selection takes priority. Processing is local.',
            fr: 'Le locator Maidenhead comprend 4, 6 ou 8 caractères, par exemple JN37SV. Le cadran et la liste incluent tous les pays de la case. Un champ vide utilise la langue du navigateur. Le pays choisi manuellement est prioritaire. Le calcul est local.',
            it: 'Il locator Maidenhead ha 4, 6 o 8 caratteri, ad esempio JN37SV. Scala ed elenco includono tutti i paesi del riquadro. Con il campo vuoto vale la lingua del browser. La scelta manuale del paese ha la precedenza. Il calcolo è locale.'
        }
    },
    {
        id: 'band-radius',
        text: {
            de: 'Luftlinie ab der Mitte des Locatorfelds. Bei aktivem Umkreis zeigen Radioskala und Senderliste nur UKW-Sender und Flugplätze mit bekannten Koordinaten innerhalb des Umkreises. Bei automatischer Länderwahl gilt der Umkreis auch über Landesgrenzen hinweg. Ein leeres Feld oder 0 schaltet den Filter aus.',
            en: 'Distance from the centre of the locator square. A positive radius limits the dial and list to FM transmitters and airfields with known coordinates within range. Automatic country selection includes sites across borders. Zero or an empty field disables the filter.',
            fr: 'Distance à vol d’oiseau depuis le centre du locator. Un rayon positif limite le cadran et la liste aux émetteurs FM et aérodromes dont les coordonnées sont connues dans ce rayon. La sélection automatique inclut les pays voisins. Zéro ou un champ vide désactive le filtre.',
            it: 'Distanza in linea d’aria dal centro del locator. Con un raggio positivo, scala ed elenco mostrano solo trasmettitori FM e aeroporti con coordinate note entro il raggio. La scelta automatica include i paesi vicini. Zero o il campo vuoto disattiva il filtro.'
        }
    },
    {
        id: 'settings-load',
        text: {
            de: 'Lädt eine gespeicherte OpenSDR-Sicherung aus einer JSON-Datei. Die enthaltenen Einstellungen, das Layout, Favoriten und RDS-Verläufe ersetzen die entsprechenden aktuellen Daten.',
            en: 'Loads an OpenSDR backup from a JSON file. Included settings, layout, favorites and RDS histories replace the corresponding current data.',
            fr: 'Charge une sauvegarde OpenSDR depuis un fichier JSON. Les réglages, la disposition, les favoris et les historiques RDS inclus remplacent les données actuelles correspondantes.',
            it: 'Carica un backup OpenSDR da un file JSON. Le impostazioni, la disposizione, i preferiti e le cronologie RDS inclusi sostituiscono i dati attuali corrispondenti.'
        }
    },
    {
        id: 'settings-save',
        text: {
            de: 'Speichert die aktuellen Einstellungen einschließlich Empfängerprofilen, Layout, Favoriten und RDS-Verläufen als JSON-Datei zum Herunterladen. Die Sicherung lässt sich später mit Laden wiederherstellen.',
            en: 'Downloads current settings, including receiver profiles, layout, favorites and RDS histories, as a JSON file. Load restores the backup later.',
            fr: 'Télécharge un fichier JSON contenant les réglages actuels, les profils de récepteur, la disposition, les favoris et les historiques RDS. Charger permet de les restaurer.',
            it: 'Scarica un file JSON con le impostazioni attuali, i profili dei ricevitori, la disposizione, i preferiti e le cronologie RDS. Carica consente di ripristinarli.'
        }
    },
    {
        id: 'settings-reset-layout',
        text: {
            de: 'Setzt Anordnung, Größen und Klappzustände der Fenster auf die Standardansicht zurück. Empfangseinstellungen, Favoriten und gespeicherte Meldungen bleiben erhalten.',
            en: 'Restores the default window arrangement, sizes and collapsed states. Receiver settings, favorites and saved messages are retained.',
            fr: 'Rétablit la disposition, les tailles et les états repliés des fenêtres par défaut. Les réglages de réception, les favoris et les messages enregistrés sont conservés.',
            it: 'Ripristina disposizione, dimensioni e stati di apertura predefiniti delle finestre. Le impostazioni di ricezione, i preferiti e i messaggi salvati vengono conservati.'
        }
    },
    {
        id: 'settings-reset-all',
        text: {
            de: 'Setzt nach Bestätigung alle Einstellungen und das Layout auf Standardwerte zurück und löscht Favoriten sowie RDS-Verläufe. Eine vorher erstellte Sicherung ermöglicht die spätere Wiederherstellung dieser Daten.',
            en: 'After confirmation, resets all settings and layout to defaults and deletes favorites and RDS histories. A backup saved beforehand allows this data to be restored later.',
            fr: 'Après confirmation, rétablit tous les réglages et la disposition par défaut et supprime les favoris et les historiques RDS. Une sauvegarde préalable permet de restaurer ces données ultérieurement.',
            it: 'Dopo la conferma, ripristina tutte le impostazioni e la disposizione predefinite ed elimina i preferiti e le cronologie RDS. Un backup creato in precedenza consente di ripristinare questi dati in seguito.'
        }
    }
];

export const modeHelp = [
    { mode: 'DVB', selector: '.mode[data-mode="DVB"]', text: {"de": "DVB-T und DVB-T2 werden automatisch erkannt. Kanal und Programm im DVB-Fenster wählen. RSPduo mit 8 MS/s, Kanalbreite {bandwidth}. Für DVB-T2 HD ist HEVC-Unterstützung im Browser erforderlich. Zwei Testprogramme auf Kanal 21.", "en": "Automatic DVB-T and DVB-T2 detection. Channel and programme selection in the DVB panel. RSPduo at 8 MS/s, bandwidth {bandwidth}. DVB-T2 HD requires HEVC support in the browser. Two test programmes on channel 21.", "fr": "Détection automatique DVB-T et DVB-T2. Canal et programme dans le panneau DVB. RSPduo à 8 Méch/s, largeur {bandwidth}. Le DVB-T2 HD nécessite un navigateur compatible HEVC. Deux programmes de test sur le canal 21.", "it": "Rilevamento automatico DVB-T e DVB-T2. Canale e programma nel pannello DVB. RSPduo a 8 MS/s, banda {bandwidth}. DVB-T2 HD richiede il supporto HEVC nel browser. Due programmi di prova sul canale 21."} },
    {
        mode: 'WBFM', selector: '.mode[data-mode="WBFM"]',
        text: {
            de: 'Breitband-FM für UKW-Rundfunk, wahlweise in Stereo und mit RDS. Die Empfangsfilterbandbreite ist fest auf {bandwidth} eingestellt.',
            en: 'Wideband FM for broadcast radio, with optional stereo and RDS. The receive filter bandwidth is fixed at {bandwidth}.',
            fr: 'FM large bande pour la radiodiffusion, avec stéréo et RDS en option. La largeur du filtre de réception est fixée à {bandwidth}.',
            it: 'FM a banda larga per la radiodiffusione, con stereo e RDS opzionali. La larghezza del filtro di ricezione è fissa a {bandwidth}.'
        }
    },
    {
        mode: 'NBFM', selector: '.mode[data-mode="NBFM"]',
        text: {
            de: 'Schmalband-FM für analogen Sprechfunk. Empfangsfilterbandbreite: {bandwidth}, im Empfängerfenster wählbar. Ein schmalerer Filter verringert Rauschen und Nachbarkanäle, kann aber die Sprache verzerren.',
            en: 'Narrowband FM for analogue voice radio. Receive filter bandwidth: {bandwidth}, selectable in the receiver panel. A narrower filter reduces noise and adjacent channels but may distort speech.',
            fr: 'FM étroite pour les communications vocales analogiques. Largeur du filtre de réception : {bandwidth}, réglable dans le panneau Récepteur. Un filtre étroit réduit le bruit mais peut déformer la voix.',
            it: 'FM stretta per comunicazioni vocali analogiche. Larghezza del filtro di ricezione: {bandwidth}, selezionabile nel pannello Ricevitore. Un filtro stretto riduce il rumore ma può distorcere la voce.'
        }
    },
    {
        mode: 'AM', selector: '.mode[data-mode="AM"]',
        text: {
            de: 'Amplitudenmodulation für Lang-, Mittel- und Kurzwellenrundfunk sowie analogen Flugfunk. Empfangsfilterbandbreite: {bandwidth}, im Empfängerfenster wählbar. Schmaler hilft bei Störungen, breiter erhält mehr Höhen im Ton.',
            en: 'Amplitude modulation for longwave, mediumwave and shortwave broadcasts and analogue airband voice. Receive filter bandwidth: {bandwidth}, selectable in the receiver panel. Narrower reduces interference; wider preserves more treble.',
            fr: 'Modulation d’amplitude pour la radiodiffusion GO, PO et OC et la voix aéronautique analogique. Largeur du filtre de réception : {bandwidth}, réglable dans le panneau Récepteur. Étroit réduit les interférences ; large conserve davantage d’aigus.',
            it: 'Modulazione di ampiezza per onde lunghe, medie e corte e voce aeronautica analogica. Larghezza del filtro di ricezione: {bandwidth}, selezionabile nel pannello Ricevitore. Un filtro stretto riduce le interferenze; uno largo conserva più acuti.'
        }
    },
    {
        mode: 'USB', selector: '.mode[data-mode="USB"]',
        text: {
            de: 'Oberes Seitenband für SSB-Sprechfunk und passende Datensignale. Gemeint ist die Modulationsart, nicht der USB-Anschluss. Empfangsfilterbandbreite: {bandwidth}, im Empfängerfenster wählbar.',
            en: 'Upper sideband for SSB voice and compatible data signals. This means the modulation mode, not a USB port. Receive filter bandwidth: {bandwidth}, selectable in the receiver panel.',
            fr: 'Bande latérale supérieure pour la voix BLU et les signaux de données compatibles. Il s’agit du mode de modulation, pas du port USB. Largeur du filtre de réception : {bandwidth}, réglable dans le panneau Récepteur.',
            it: 'Banda laterale superiore per voce SSB e segnali dati compatibili. Indica il modo di modulazione, non la porta USB. Larghezza del filtro di ricezione: {bandwidth}, selezionabile nel pannello Ricevitore.'
        }
    },
    {
        mode: 'LSB', selector: '.mode[data-mode="LSB"]',
        text: {
            de: 'Unteres Seitenband für SSB-Sprechfunk und passende Datensignale. Die Gegenstation muss dieselbe Seitenbandlage verwenden. Empfangsfilterbandbreite: {bandwidth}, im Empfängerfenster wählbar.',
            en: 'Lower sideband for SSB voice and compatible data signals. The sideband must match the transmitting station. Receive filter bandwidth: {bandwidth}, selectable in the receiver panel.',
            fr: 'Bande latérale inférieure pour la voix BLU et les données compatibles. La bande latérale doit correspondre à celle de la station émettrice. Largeur du filtre de réception : {bandwidth}, réglable dans le panneau Récepteur.',
            it: 'Banda laterale inferiore per voce SSB e segnali dati compatibili. La banda laterale deve corrispondere a quella della stazione trasmittente. Larghezza del filtro di ricezione: {bandwidth}, selezionabile nel pannello Ricevitore.'
        }
    },
    {
        mode: 'CW', selector: '.mode[data-mode="CW"]',
        text: {
            de: 'Morseempfang: Ein getasteter Träger wird als Ton hörbar. Empfangsfilterbandbreite: {bandwidth}, im Empfängerfenster wählbar. Schmale Filter helfen bei schwachen Signalen; die gewünschte Tonlage lässt sich unter CW-Tonhöhe einstellen.',
            en: 'Morse reception: a keyed carrier becomes an audible tone. Receive filter bandwidth: {bandwidth}, selectable in the receiver panel. Narrow filters help with weak signals; the tone pitch is adjustable with CW pitch.',
            fr: 'Réception Morse : une porteuse manipulée devient un son audible. Largeur du filtre de réception : {bandwidth}, réglable dans le panneau Récepteur. Les filtres étroits aident avec les signaux faibles ; la hauteur est réglable avec Tonalité CW.',
            it: 'Ricezione Morse: una portante manipolata diventa un tono udibile. Larghezza del filtro di ricezione: {bandwidth}, selezionabile nel pannello Ricevitore. I filtri stretti aiutano con segnali deboli; il tono è regolabile con Frequenza CW.'
        }
    },
    {
        mode: 'DAB', selector: '.mode[data-mode="DAB"]',
        text: {
            de: 'Digitalradio DAB und DAB+. Ein Kanal enthält mehrere Programme; Kanal und Sender sind im DAB-Fenster wählbar. Feste Kanalbandbreite: {bandwidth}, Abtastrate: 2,048 MS/s. DLS und verfügbare TPEG-Verkehrsmeldungen werden mit ausgewertet.',
            en: 'DAB and DAB+ digital radio. A channel carries several programmes; channel and station selection is available in the DAB panel. Fixed channel bandwidth: {bandwidth}, sample rate: 2.048 MS/s. DLS and available TPEG traffic messages are also decoded.',
            fr: 'Radio numérique DAB et DAB+. Un canal contient plusieurs programmes ; le canal et la station sont sélectionnables dans le panneau DAB. Largeur de canal fixe : {bandwidth}, échantillonnage : 2,048 Méch/s. Les textes DLS et les informations trafic TPEG disponibles sont aussi décodés.',
            it: 'Radio digitale DAB e DAB+. Un canale contiene più programmi; canale e stazione sono selezionabili nel pannello DAB. Larghezza del canale fissa: {bandwidth}, campionamento: 2,048 MS/s. Vengono decodificati anche DLS e i messaggi di traffico TPEG disponibili.'
        }
    }
];

export const interfaceHelp = [
    { id: 'kiwi-analysis', text: {
        de: 'Speichert die letzten 60 Sekunden der KiwiSDR-Verbindung als lokale JSON-Datei. Enthalten sind Paketabstände, Audiopuffer und Verzögerungen im Browser. Ton, Frequenz und Empfängeradresse bleiben privat.',
        en: 'Saves the last 60 seconds of KiwiSDR packet timing, audio buffering and browser delays in a local JSON file. Audio, frequency and receiver address are excluded.',
        fr: 'Enregistre les 60 dernières secondes de réception KiwiSDR dans un fichier JSON local avec les intervalles des paquets, la mémoire tampon et les retards du navigateur. Sans son, fréquence ni adresse.',
        it: 'Salva in un file JSON locale gli ultimi 60 secondi di intervalli dei pacchetti KiwiSDR, buffer audio e ritardi del browser. Audio, frequenza e indirizzo sono esclusi.'
    } },
    { id: 'kiwi-receiver-info', text: {
        de: 'KiwiSDR liefert Audio, Spektrum und Wasserfall aus dem Internet. Die Auflösung stammt vom entfernten Gerät. Der Betreiber erhält Frequenz, Betriebsart und die öffentliche IP-Adresse des Anschlusses. Stoppen gibt den Empfangsplatz frei.',
        en: 'KiwiSDR delivers audio, spectrum and waterfall over the internet. Resolution depends on the remote device. The operator receives frequency, mode and the public IP address of the connection. Stopping releases the reception slot.',
        fr: 'KiwiSDR fournit audio, spectre et cascade via Internet. La résolution dépend du récepteur distant. L’opérateur reçoit fréquence, mode et adresse IP publique de la connexion. L’arrêt libère la place.',
        it: 'KiwiSDR fornisce audio, spettro e cascata tramite Internet. La risoluzione dipende dal dispositivo remoto. Il gestore riceve frequenza, modalità e IP pubblico della connessione. L’arresto libera il posto.'
    } },

    {
        id: 'news-ticker',
        text: {
            de: 'Hier laufen neue RDS-/DLS- und TMC-/TPEG-Meldungen von rechts nach links. Bereits angezeigte Meldungen werden nicht wiederholt. In den Einstellungen kann das Laufband deaktiviert werden. Dabei wird auch der Rahmen ausgeblendet.',
            en: 'New RDS/DLS and TMC/TPEG messages scroll here from right to left. Messages already shown are not repeated. The ticker can be disabled in Settings. This also hides its frame.',
            fr: 'Les nouveaux messages RDS/DLS et TMC/TPEG défilent ici de droite à gauche. Les messages déjà affichés ne sont pas répétés. Le bandeau peut être désactivé dans les réglages. Son cadre est également masqué.',
            it: 'Qui i nuovi messaggi RDS/DLS e TMC/TPEG scorrono da destra a sinistra. I messaggi già mostrati non vengono ripetuti. Il notiziario può essere disattivato nelle impostazioni. Anche il bordo viene nascosto.'
        }
    },
    {
        id: 'traffic-region',
        text: {
            de: 'Filtert Verkehrsmeldungen nach einer Region im erkannten Empfangsland. Alle Regionen zeigt sämtliche Meldungen. Ausländische Meldungen und Meldungen ohne zuordenbare Region bleiben sichtbar. Die Auswahl wird je Land gespeichert.',
            en: 'Filters traffic messages by region in the detected reception country. All regions shows every message. Foreign messages and messages without a known region remain visible. The selection is saved per country.',
            fr: 'Filtre les informations trafic par région du pays de réception reconnu. Toutes les régions affiche tous les messages. Les messages étrangers ou sans région identifiable restent visibles. Le choix est mémorisé par pays.',
            it: 'Filtra i messaggi di traffico per regione del paese di ricezione rilevato. Tutte le regioni mostra ogni messaggio. Quelli esteri o senza regione identificabile restano visibili. La scelta viene salvata per paese.'
        }
    },
    {
        id: 'itu-region',
        text: {
            de: 'Legt die Bandgrenzen für die Empfangsregion fest. Im 40-m-Amateurfunkband zeigt OpenSDR für Region 1 beispielsweise 7000 bis 7200 kHz, für Region 2 bis 7300 kHz. Die Wahl eines Landes stellt die passende Region automatisch ein.',
            en: 'Selects the regional band plan: Region 1 for Europe and Africa, Region 2 for the Americas, Region 3 for much of Asia and the Pacific. This controls the displayed frequency bands; country selection adds national details.',
            fr: 'Choisit le plan de bandes régional : région 1 pour l’Europe et l’Afrique, région 2 pour les Amériques, région 3 pour une grande partie de l’Asie et le Pacifique. Le pays ajoute les particularités nationales aux bandes affichées.',
            it: 'Seleziona il piano di banda regionale: regione 1 per Europa e Africa, regione 2 per le Americhe, regione 3 per gran parte dell’Asia e il Pacifico. La scelta del paese aggiunge le particolarità nazionali alle bande mostrate.'
        }
    },
    {
        id: 'band-country',
        text: {
            de: 'Land des Empfängers. Bestimmt nationale Bandgrenzen, Kanäle und örtliche Sender in Radioskala und Senderliste. Automatisch verwendet den Locator oder bei leerem Feld die Browsersprache. Bei einem entfernten KiwiSDR lässt sich dessen Standortland wählen.',
            en: 'Automatic uses the locator or, if blank, the browser language region. Selecting another country changes the dial, station list and ITU region.',
            fr: 'Le mode automatique utilise le locator ou, à défaut, la région de la langue du navigateur. Le pays choisi détermine le cadran, la liste des stations et la région UIT.',
            it: 'La modalità automatica usa il locator o, se vuoto, la regione della lingua del browser. Il paese scelto determina la scala, l’elenco delle stazioni e la regione ITU.'
        }
    },
    {
        id: 'band-search',
        text: {
            de: 'Durchsucht die Bandliste nach Namen und Beschreibungen. Region, Land und Bereich begrenzen die Ergebnisse weiterhin. Ein leeres Suchfeld zeigt wieder alle passenden Bänder.',
            en: 'Searches the band list by name and description. Region, country and category still limit the results. An empty search field shows all matching bands again.',
            fr: 'Recherche les noms et descriptions dans la liste des bandes. Région, pays et catégorie limitent toujours les résultats. Un champ de recherche vide affiche à nouveau toutes les bandes correspondantes.',
            it: 'Cerca nomi e descrizioni nell’elenco delle bande. Regione, paese e categoria continuano a limitare i risultati. Un campo di ricerca vuoto mostra di nuovo tutte le bande corrispondenti.'
        }
    },
    {
        id: 'audio-mute',
        text: {
            de: 'Schaltet die Tonwiedergabe aus oder wieder ein. Empfang, Spektrum und Meldungsdekodierung laufen weiter; die eingestellte Lautstärke bleibt erhalten. Tastenkürzel: M. Hebt auch eine laufende Werbestummschaltung auf.',
            en: 'Mutes or restores audio playback. Reception, spectrum and message decoding continue; the volume setting is retained. Shortcut: M. Also releases an active advertising mute.',
            fr: 'Coupe ou rétablit le son. Réception, spectre et décodage des messages continuent ; le volume réglé est conservé. Raccourci : M. Interrompt aussi une coupure publicitaire en cours.',
            it: 'Disattiva o riattiva l’audio. Ricezione, spettro e decodifica dei messaggi continuano; il volume impostato resta invariato. Scorciatoia: M. Annulla anche una pausa audio pubblicitaria attiva.'
        }
    },
    {
        id: 'settings-button',
        text: {
            de: 'Öffnet das Einstellungsmenü für Quelle, Erklärungsfenster, Laufband und Werbung Stumm. Hier lassen sich Einstellungen sichern oder laden sowie das Layout oder alle Einstellungen zurücksetzen.',
            en: 'Opens settings for the source, explanations, news ticker and advertising mute. Settings can also be saved or loaded, and the layout or all settings can be reset.',
            fr: 'Ouvre les réglages de source, explications, bandeau et coupure publicitaire. Les réglages peuvent aussi être sauvegardés ou chargés, et la disposition ou tous les réglages peuvent être réinitialisés.',
            it: 'Apre le impostazioni di sorgente, spiegazioni, notiziario e audio pubblicitario. Le impostazioni possono anche essere salvate o caricate, e la disposizione o tutte le impostazioni possono essere ripristinate.'
        }
    }
];

for (const entry of [...receiverHelp, ...settingsHelp, ...modeHelp, ...interfaceHelp]) {
    const row = helpTexts[entry.id || entry.selector];
    for (const [index, code] of extraLanguages.entries()) entry.text[code] = row[index];
}

const rc28KeyHelp = {
    de: 'Einzeldruck führt die gewählte Funktion aus. F1 und F2 zusammen schalten den Signalzoom um. Rechts vergrößert, links zeigt mehr Bandbreite. Eine Mausbewegung beendet den Zoommodus. PTT doppelt startet oder stoppt den Empfang. Keine Sendefunktion.',
    en: 'A single press runs the selected action. F1 and F2 together toggle signal zoom. Turn right to zoom in or left to see more bandwidth. Mouse movement exits zoom mode. A double press on PTT starts or stops reception. No transmit function.',
    fr: 'Un appui exécute la fonction choisie. F1 et F2 ensemble activent ou désactivent le zoom du signal. Tourner à droite pour agrandir, à gauche pour élargir la bande visible. Bouger la souris quitte ce mode. Deux appuis sur PTT démarrent ou arrêtent la réception. Aucune émission.',
    it: 'Una pressione esegue la funzione scelta. F1 e F2 insieme attivano o disattivano lo zoom del segnale. A destra si ingrandisce, a sinistra si vede più banda. Il movimento del mouse chiude la modalità zoom. Due pressioni di PTT avviano o arrestano la ricezione. Nessuna trasmissione.',
    es: 'Una pulsación ejecuta la función elegida. F1 y F2 juntas activan o desactivan el zoom de señal. A la derecha se amplía la imagen y a la izquierda se ve más banda. Mover el ratón desactiva el modo. Dos pulsaciones de PTT inician o detienen la recepción. Sin transmisión.',
    nl: 'Eén druk voert de gekozen functie uit. F1 en F2 samen schakelen de zoommodus in of uit. Rechtsom vergroot het signaal, linksom toont meer bandbreedte. De muis bewegen beëindigt de zoommodus. Twee keer op PTT drukken start of stopt de ontvangst. Geen zendfunctie.',
    pl: 'Jedno naciśnięcie uruchamia wybraną funkcję. F1 i F2 razem przełączają tryb powiększenia. Obrót w prawo powiększa widok, w lewo pokazuje szersze pasmo. Ruch myszy wyłącza ten tryb. Podwójne naciśnięcie PTT włącza lub wyłącza odbiór. Bez nadawania.',
    pt: 'Um toque executa a função escolhida. F1 e F2 em conjunto alternam o modo de zoom. Rodar à direita amplia o sinal e à esquerda mostra mais banda. Mover o rato desativa o modo. Dois toques em PTT iniciam ou param a receção. Sem transmissão.'
};
settingsHelp.push(
    { id: 'rc28-toggle', text: {
        de: 'Das Drehrad stimmt die markierte Frequenzstelle ab. Schnelles Drehen beschleunigt die Abstimmung. Die Tasten sind frei belegbar.',
        en: 'The dial tunes the selected digit. Turning faster accelerates tuning. Button actions can be reassigned.',
        fr: 'La molette règle le chiffre sélectionné. Une rotation rapide accélère le réglage. Les touches sont configurables.',
        it: 'La manopola regola la cifra selezionata. Una rotazione rapida accelera la sintonia. I tasti sono configurabili.',
        es: 'El dial ajusta la cifra seleccionada. Un giro rápido acelera la sintonización. Los botones son configurables.',
        nl: 'De draaiknop verstelt het gekozen cijfer. Sneller draaien versnelt het afstemmen. De knoppen zijn instelbaar.',
        pl: 'Pokrętło zmienia zaznaczoną cyfrę. Szybszy obrót przyspiesza strojenie. Funkcje przycisków są konfigurowalne.',
        pt: 'O seletor ajusta o algarismo selecionado. Rodar mais depressa acelera a sintonia. Os botões são configuráveis.'
    } },
    { id: 'rc28-connect', text: {
        de: 'Verbindet den Icom RC-28 über WebHID direkt mit dem Browser. Die Verbindung bleibt beim Quellenwechsel bestehen.',
        en: 'Connects the Icom RC-28 directly to the browser via WebHID. The connection stays active when switching sources.',
        fr: 'Connecte directement le RC-28 au navigateur via WebHID. La connexion reste active lors du changement de source.',
        it: 'Collega il RC-28 direttamente al browser tramite WebHID. La connessione rimane attiva cambiando sorgente.',
        es: 'Conecta el RC-28 directamente al navegador mediante WebHID. La conexión se mantiene al cambiar de fuente.',
        nl: 'Verbindt de RC-28 rechtstreeks met de browser via WebHID. De verbinding blijft actief bij het wisselen van bron.',
        pl: 'Łączy RC-28 bezpośrednio z przeglądarką przez WebHID. Połączenie pozostaje aktywne po zmianie źródła.',
        pt: 'Liga o RC-28 diretamente ao navegador através de WebHID. A ligação mantém-se ao mudar de fonte.'
    } },
    { id: 'rc28-sensitivity', text: {
        de: 'Je niedriger die Empfindlichkeit, desto weiter muss das Rad für einen Frequenzschritt gedreht werden. Die markierte Schrittweite bleibt gleich.',
        en: 'Lower sensitivity requires more rotation for one frequency step. The selected step size stays the same.',
        fr: 'Une sensibilité plus faible demande une rotation plus ample pour avancer d’un pas. Le pas sélectionné reste inchangé.',
        it: 'Una sensibilità più bassa richiede una rotazione maggiore per ogni passo. Il passo selezionato rimane invariato.',
        es: 'Con menor sensibilidad se necesita un giro mayor para avanzar un paso. El tamaño del paso seleccionado se mantiene.',
        nl: 'Bij een lagere gevoeligheid is meer draaiing nodig voor één frequentiestap. De gekozen stapgrootte blijft gelijk.',
        pl: 'Niższa czułość wymaga większego obrotu pokrętła na każdy krok częstotliwości. Wybrany krok pozostaje bez zmian.',
        pt: 'Uma sensibilidade mais baixa exige uma rotação maior por passo de frequência. O passo selecionado mantém-se.'
    } },
    ...['rc28-f1', 'rc28-f2', 'rc28-ptt'].map(id => ({ id, text: rc28KeyHelp }))
);

interfaceHelp.push(
    { id: 'station-tune-band', text: {
        de: 'Stimmt auf die Bandmitte ab und stellt Betriebsart, Filterbreite und Zoom ein. Bei breiten Bändern ist nur der vom Empfänger erfasste Ausschnitt sichtbar.',
        en: 'Tunes to the band centre and sets mode, filter bandwidth and zoom. A wide band may exceed the receiver’s span.',
        fr: 'Règle le centre de la bande, le mode, la largeur du filtre et le zoom selon la plage du récepteur.',
        it: 'Imposta il centro della banda, il modo, la larghezza del filtro e lo zoom in base al ricevitore.',
        es: 'Ajusta el centro de la banda, el modo, el ancho de filtro y el zoom según el receptor.',
        nl: 'Stemt af op het midden van de band en stelt modus, filterbreedte en zoom in.',
        pl: 'Ustawia środek pasma, tryb, szerokość filtru i powiększenie zależnie od odbiornika.',
        pt: 'Sintoniza o centro da banda e ajusta o modo, a largura do filtro e o zoom de acordo com o recetor.'
    } },
    { id: 'station-search', text: {
        de: 'Enter stimmt eine Frequenz mit passender Betriebsart ab. Zahlen unter 1000 gelten als MHz, ab 1000 als kHz. 7,074 und 7074 stimmen auf dieselbe Frequenz ab. Für Mittelwelle unter 1000 kHz die Einheit ergänzen, etwa 648 kHz.\n\nAlle Suchwörter müssen in Senderliste und Radioskala zutreffen, etwa „BBC English“. Die Eingabe schaltet Spektrum und Zeitplan aus und setzt beide Bandfilter auf „Alle“. Löschen stellt die vorige Bandwahl wieder her.',
        en: 'Enter tunes a frequency and selects the mode. Without a unit, values below 1000 use MHz and others use kHz. Examples include 7.074, 7074 and 648 kHz.\n\nAll words must match in the list and dial, such as “BBC English”. Typing turns off Spectrum and Schedule and searches all bands. Clearing restores the previous band.',
        fr: 'Entrée règle la fréquence et le mode. Sans unité, les valeurs inférieures à 1000 sont en MHz, les autres en kHz.\n\nTous les mots doivent correspondre, par exemple « BBC English ». La saisie désactive le spectre et les horaires et recherche dans toutes les bandes. Effacer rétablit la bande précédente.',
        it: 'Invio imposta la frequenza e il modo. Senza unità, i valori inferiori a 1000 sono in MHz, gli altri in kHz.\n\nTutti i termini devono corrispondere, ad esempio “BBC English”. La ricerca disattiva spettro e orari e include tutte le bande. Cancellando il testo si ripristina la banda precedente.',
        es: 'Intro ajusta la frecuencia y el modo. Sin unidad, las cifras inferiores a 1000 se leen en MHz y las demás en kHz.\n\nDeben coincidir todos los términos, por ejemplo «BBC English». La búsqueda desactiva el espectro y el horario y abarca todas las bandas. Al borrar se recupera la banda anterior.',
        nl: 'Enter stemt af op de frequentie en kiest de modus. Zonder eenheid geldt MHz onder 1000 en kHz vanaf 1000.\n\nAlle woorden moeten overeenkomen, bijvoorbeeld “BBC English”. Zoeken schakelt spectrum en tijdschema uit en doorzoekt alle banden. Wissen herstelt de vorige band.',
        pl: 'Enter ustawia częstotliwość i tryb. Bez jednostki wartości poniżej 1000 oznaczają MHz, a pozostałe kHz.\n\nWszystkie słowa muszą pasować, np. „BBC English”. Wyszukiwanie obejmuje wszystkie pasma i wyłącza widmo oraz harmonogram. Usunięcie tekstu przywraca poprzednie pasmo.',
        pt: 'Enter sintoniza a frequência e escolhe o modo. Sem unidade, os valores abaixo de 1000 são em MHz e os restantes em kHz.\n\nTodos os termos têm de coincidir, por exemplo «BBC English». A pesquisa desativa o espetro e o horário e inclui todas as bandas. Apagar o texto repõe a banda anterior.'
    } },
    { id: 'station-area', text: {
        de: 'Die Funkbereiche haben eine feste Reihenfolge. Die Bänder sind nach ihrer unteren Frequenz sortiert. „Alle“ umfasst das gesamte Verzeichnis. Die Empfangsfrequenz bleibt unverändert.',
        en: 'Categories have a fixed order. Bands are sorted by lower frequency limit. All includes the entire directory. The receiver stays tuned.',
        fr: 'Les catégories ont un ordre fixe. Les bandes sont classées par fréquence de début. Toutes les stations sont disponibles avec « Tout ». La fréquence ne change pas.',
        it: 'Le categorie hanno un ordine fisso. Le bande sono ordinate per frequenza iniziale. Tutte le stazioni sono disponibili con “Tutte”. La frequenza non cambia.',
        es: 'Las categorías tienen un orden fijo. Las bandas se ordenan por frecuencia inicial. Todas las emisoras están disponibles con «Todas». La frecuencia no cambia.',
        nl: 'De categorieën staan in een vaste volgorde. De banden zijn gesorteerd op beginfrequentie. Alle omvat de hele lijst. De frequentie verandert niet.',
        pl: 'Kategorie mają stałą kolejność. Pasma są uporządkowane według dolnej granicy częstotliwości. Opcja Wszystkie obejmuje cały wykaz. Częstotliwość się nie zmienia.',
        pt: 'As categorias têm uma ordem fixa. As bandas são ordenadas por frequência inicial. Todas abrange a lista completa. A frequência mantém-se.'
    } },
    { id: 'station-band', text: {
        de: 'Filtert die Liste nach Band. Ein Eintrag zeigt beim Überfahren die Bandgrenzen und die Betriebsart. Das Fadenkreuz daneben stimmt den Empfänger ab.',
        en: 'Limits the list to a band in the selected category. Band limits follow the regional band plan.',
        fr: 'Limite la liste à une bande de la catégorie choisie. Les limites suivent le plan de bande régional.',
        it: 'Limita la lista a una banda della categoria scelta secondo il piano regionale delle frequenze.',
        es: 'Limita la lista a una banda de la categoría seleccionada según el plan de bandas regional.',
        nl: 'Beperkt de lijst tot een band in de gekozen categorie volgens het regionale bandplan.',
        pl: 'Ogranicza listę do pasma wybranej kategorii zgodnie z regionalnym planem pasm.',
        pt: 'Limita a lista a uma banda da categoria escolhida conforme o plano de bandas regional.'
    } },
    { id: 'station-spectrum', text: {
        de: 'Zeigt nur Frequenzen im sichtbaren Spektrum. Beim Zoomen und Verschieben folgt die Liste dem Ausschnitt. Bereich und Band bleiben wirksam.',
        en: 'Shows only frequencies in the visible spectrum. The list follows zooming and panning. Category and band filters still apply.',
        fr: 'Affiche les fréquences du spectre visible et suit le zoom et les déplacements. La catégorie et la bande restent actives.',
        it: 'Mostra solo le frequenze nello spettro visibile e segue zoom e spostamenti. Categoria e banda restano attive.',
        es: 'Muestra solo frecuencias del espectro visible y sigue el zoom y los desplazamientos. Se mantienen los filtros de categoría y banda.',
        nl: 'Toont alleen frequenties in het zichtbare spectrum en volgt zoomen en verschuiven. Categorie en band blijven van toepassing.',
        pl: 'Pokazuje tylko częstotliwości w widocznym widmie i śledzi zmiany skali oraz przesunięcia. Kategoria i pasmo nadal obowiązują.',
        pt: 'Mostra apenas frequências do espetro visível e acompanha o zoom e o deslocamento. Mantém os filtros de categoria e banda.'
    } },
    { id: 'station-now', text: {
        de: 'Filtert die Sendungen in Liste und Radioskala nach Wochentag und Uhrzeit in UTC. Ausgeschaltet fasst die Liste die Sendezeiten eines Senders zusammen.',
        en: 'Filters broadcasts in the list and dial by weekday and time in UTC. When off, the list groups broadcast times for each station.',
        fr: 'Filtre les émissions dans la liste et sur le cadran par jour et heure UTC. Sans filtre, les horaires sont regroupés par station.',
        it: 'Filtra le trasmissioni nella lista e sulla scala per giorno e ora UTC. Se disattivato, gli orari sono raggruppati per emittente.',
        es: 'Filtra las emisiones de la lista y el dial por día y hora UTC. Si se desactiva, los horarios se agrupan por emisora.',
        nl: 'Filtert uitzendingen in de lijst en op de schaal op weekdag en UTC-tijd. Uitgeschakeld worden de tijden per zender gegroepeerd.',
        pl: 'Filtruje audycje na liście i skali według dnia tygodnia i czasu UTC. Po wyłączeniu godziny są grupowane według stacji.',
        pt: 'Filtra emissões na lista e na escala por dia e hora UTC. Quando desativado, os horários são agrupados por emissora.'
    } }
);
