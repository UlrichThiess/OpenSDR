// Erklaerungen fuer alle sichtbaren Einstellungen der USB- und KiwiSDR-Empfaenger.
import { extraLanguages, helpTexts } from './translations-eu.js';
export const receiverHelp = [
    { id: "kiwi-agc", label: "AGC", text: {
        de: "Die automatische Verstärkung gleicht Pegelschwankungen aus. Bei ausgeschalteter AGC gilt die manuelle Verstärkung.",
        en: "Automatic gain control levels out signal changes. Turning AGC off selects manual gain.",
        fr: "La CAG compense les variations de niveau. Sa désactivation permet de régler le gain manuellement.",
        it: "Il controllo automatico compensa le variazioni di livello. Con AGC disattivato si usa il guadagno manuale."
    } },
    { id: "kiwi-gain", label: "Manuelle Verstärkung", text: {
        de: "Feste Verstärkung am KiwiSDR bei ausgeschalteter AGC. Ein zu hoher Wert kann den Ton verzerren.",
        en: "Fixed KiwiSDR gain with AGC off. Excessive gain may distort the audio.",
        fr: "Gain fixe du KiwiSDR lorsque la CAG est coupée. Un gain excessif peut déformer le son.",
        it: "Guadagno fisso del KiwiSDR con AGC disattivato. Un valore elevato può distorcere il suono."
    } },
    { id: "kiwi-threshold", label: "AGC-Schwellwert", text: {
        de: "Oberhalb dieses Signalpegels regelt die AGC die Verstärkung zurück.",
        en: "Above this signal level, AGC starts reducing the gain.",
        fr: "Au-dessus de ce niveau de signal, la CAG réduit le gain.",
        it: "Al di sopra di questo livello del segnale, l’AGC riduce il guadagno."
    } },
    { id: "kiwi-slope", label: "AGC-Steigung", text: {
        de: "Bestimmt, wie stark die Lautstärke oberhalb des AGC-Schwellwerts noch mit dem Signalpegel zunimmt.",
        en: "Controls how much the audio level rises with signal strength above the AGC threshold.",
        fr: "Détermine la hausse du volume avec le niveau du signal au-dessus du seuil de CAG.",
        it: "Determina quanto cresce il volume con la forza del segnale oltre la soglia AGC."
    } },
    { id: "kiwi-decay", label: "AGC-Abklingzeit", text: {
        de: "Zeit für die Erholung der Verstärkung nach einem starken Signal. Größere Werte glätten kurze Pegelschwankungen.",
        en: "Gain recovery time after a strong signal. Longer times smooth out brief fluctuations.",
        fr: "Temps de retour du gain après un signal fort. Une durée longue lisse les fluctuations brèves.",
        it: "Tempo di recupero del guadagno dopo un segnale forte. Valori più alti attenuano le variazioni brevi."
    } },
    { id: "kiwi-hang", label: "AGC-Haltefunktion", text: {
        de: "Hält die Verstärkung in kurzen Sprachpausen konstant. Das vermindert das Aufrauschen zwischen Wörtern.",
        en: "Holds gain during short speech pauses to reduce noise between words.",
        fr: "Maintient le gain pendant les brèves pauses pour réduire le bruit entre les mots.",
        it: "Mantiene il guadagno nelle brevi pause del parlato per ridurre il rumore tra le parole."
    } },
    { id: "kiwi-blanker", label: "Impulsfilter (NB)", text: {
        de: "Der Noise Blanker unterdrückt kurze Störimpulse am KiwiSDR. Bei digitalen Signalen kann er die Dekodierung stören.",
        en: "The KiwiSDR noise blanker removes short interference pulses. It may interfere with digital decoding.",
        fr: "Le filtre du KiwiSDR supprime les parasites impulsionnels. Il peut gêner le décodage numérique.",
        it: "Il filtro del KiwiSDR elimina i disturbi impulsivi. Può interferire con la decodifica digitale."
    } },
    { id: "kiwi-reduction", label: "Rauschminderung (NR)", text: {
        de: "Das adaptive LMS-Filter mindert gleichmäßiges Rauschen. Schwache Digitalsignale können dabei verloren gehen.",
        en: "The adaptive LMS filter reduces steady noise. Weak digital signals may be lost.",
        fr: "Le filtre adaptatif LMS réduit le bruit continu. Les signaux numériques faibles peuvent disparaître.",
        it: "Il filtro adattivo LMS riduce il rumore costante. I segnali digitali deboli possono andare persi."
    } },
    { id: "kiwi-notch", label: "Automatischer Notchfilter", text: {
        de: "Entfernt anhaltende Pfeiftöne automatisch. Auch Nutzsignale wie CW und RTTY können abgeschwächt werden.",
        en: "Automatically removes steady tones. This can also attenuate CW and RTTY signals.",
        fr: "Supprime les sifflements continus. Les signaux CW et RTTY peuvent aussi être atténués.",
        it: "Elimina i fischi continui. Può attenuare anche i segnali CW e RTTY."
    } },
    { id: "kiwi-squelch", label: "Rauschsperre", text: {
        de: "Schaltet leise Signale stumm. Der Wert gibt den Abstand zum Rauschpegel in dB an, bei NFM die Stufe von 0 bis 99. Null schaltet die Rauschsperre aus.",
        en: "Mutes weak signals. The setting is in dB above the noise floor, or 0 to 99 for NFM. Zero disables squelch.",
        fr: "Coupe les signaux faibles. Le seuil est en dB au-dessus du bruit, ou de 0 à 99 en NFM. Zéro désactive le silencieux.",
        it: "Silenzia i segnali deboli. La soglia è in dB sopra il rumore, o da 0 a 99 in NFM. Zero disattiva lo squelch."
    } },
    { id: "kiwi-compression", label: "Audiokompression", text: {
        de: "ADPCM reduziert die Audiodaten auf etwa ein Viertel. Für schwache Digitalsignale ist unkomprimiertes PCM vorzuziehen.",
        en: "ADPCM reduces audio data to about one quarter. Uncompressed PCM is preferable for weak digital signals.",
        fr: "ADPCM réduit les données audio à environ un quart. Le PCM non compressé est préférable pour les signaux numériques faibles.",
        it: "ADPCM riduce i dati audio a circa un quarto. Per segnali digitali deboli è preferibile il PCM non compresso."
    } },
    { id:'hardware-bandwidth', label:'Bandbreite', text:{
        de:'Auto wählt die kleinste Hardwarestufe für den sichtbaren Frequenzbereich und den Empfangsfilter. Der Wert in Klammern zeigt die Auswahl. Schmale Filter dämpfen auch die Ränder der Anzeige. Bei Direct Sampling, KiwiSDR und Testsignal ist das Tunerfilter inaktiv.',
        en:'Auto covers the displayed frequency range and the receiver filter with the narrowest available hardware filter. The selected width appears in parentheses. Narrow filters attenuate the edges of the display. Direct sampling, KiwiSDR and test signals bypass the tuner.',
        fr:'Auto couvre la plage affichée et le signal avec le filtre matériel le plus étroit possible. La largeur apparaît entre parenthèses. Les bords de l’affichage peuvent être atténués. Filtre inactif en échantillonnage direct, avec KiwiSDR et le signal de test.',
        it:'Auto sceglie il filtro hardware più stretto che copre la banda visualizzata e il segnale. La larghezza è indicata tra parentesi. I bordi dello spettro possono risultare attenuati. Filtro inattivo con campionamento diretto, KiwiSDR e segnale di prova.'
    } },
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
        "id": "sample-rate-choice",
        "label": "Abtastrate",
        "text": {
            "de": "Auto wählt beim Start die passende Abtastrate. Während des Empfangs erhöht sich die Rate bei Bedarf. Beim Hineinzoomen bleibt sie erhalten, um Unterbrechungen zu vermeiden. In Klammern steht die aktive Rate. Eine niedrigere Rate lässt sich von Hand einstellen. Der sichtbare Frequenzbereich bleibt beim Wechsel erhalten, soweit die neue Abtastrate es zulässt. Höhere Werte benötigen mehr USB-Daten und Rechenleistung. DAB verwendet 2,048 MS/s. Der RSPduo unterstützt bis 10 MS/s und Hardwarefilter bis 8 MHz.",
            "en": "Auto selects a suitable rate at startup and only increases it during reception. Zooming in keeps the current rate to avoid interruptions. The active rate appears in parentheses. A lower rate can be selected manually. The visible frequency range stays the same whenever the new rate permits. Higher rates require more USB data and processing. DAB uses 2.048 MS/s. The RSPduo supports up to 10 MS/s and hardware filters up to 8 MHz.",
            "fr": "Auto choisit la fréquence adaptée au démarrage et ne fait que l’augmenter en cours de réception. Un zoom avant conserve la fréquence indiquée entre parenthèses pour éviter les interruptions. Une valeur inférieure peut être choisie manuellement. La plage de fréquences affichée est conservée si le nouveau taux le permet. Un taux plus élevé demande plus de données USB et de calcul. Le DAB utilise 2,048 Méch/s. Le RSPduo prend en charge jusqu’à 10 Méch/s et des filtres matériels jusqu’à 8 MHz.",
            "it": "Auto sceglie la frequenza adatta all’avvio e durante la ricezione può solo aumentarla. Lo zoom in avanti mantiene la frequenza indicata tra parentesi per evitare interruzioni. Una frequenza inferiore può essere impostata manualmente. La gamma di frequenze visualizzata resta invariata se la nuova frequenza di campionamento lo consente. Valori maggiori richiedono più dati USB e calcoli. Il DAB usa 2,048 MS/s. Il RSPduo supporta fino a 10 MS/s e filtri hardware fino a 8 MHz."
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
            de: 'Zeigt mögliche Sender, Betriebsarten und Bänder im Signal-Wasserfall. Ein Klick auf Rahmen oder Namen stellt Frequenz und Betriebsart ein. Ziehen verschiebt den Ausschnitt. Bei Platzmangel stehen die Namen in mehreren Zeilen. Das Erklärungsfenster zeigt darunter Zielfrequenz und Betriebsart. Die Senderliste enthält auch die örtlichen Einträge. TV-Kanäle aktivieren DVB-T / T2. Auf Amateurfunkbändern erscheinen DX-Meldungen aus den letzten 15 Minuten. Der Abruf erfolgt alle 30 Sekunden.',
            en: 'Shows possible stations, modes and bands on the RF waterfall. Click a frame or name to tune the frequency and mode. Drag to pan. Labels stack when space is limited. The tooltip shows the target frequency and mode below the names. The station list includes local entries. TV channels select DVB-T / T2. On amateur bands the dial shows the last 15 minutes of DX spots, refreshed every 30 seconds.',
            fr: 'Affiche les stations possibles, les modes et les bandes sur la cascade RF. Un clic sur le cadre ou le nom règle la fréquence et le mode. Le glissement déplace la vue. Les noms occupent plusieurs lignes si nécessaire. L’infobulle indique la fréquence cible et le mode sous les noms. La liste inclut les stations locales. Les canaux TV activent le DVB-T / T2. Sur les bandes amateurs, les spots DX des 15 dernières minutes sont actualisés toutes les 30 secondes.',
            it: 'Mostra stazioni possibili, modi e bande nella cascata RF. Un clic sulla cornice o sul nome imposta frequenza e modo. Il trascinamento sposta la vista. Se necessario i nomi occupano più righe. Sotto i nomi sono indicati la frequenza di destinazione e il modo. L’elenco include le stazioni locali. I canali TV attivano DVB-T / T2. Sulle bande amatoriali gli spot DX degli ultimi 15 minuti si aggiornano ogni 30 secondi.'
        }
    },
    {
        id: 'all-panels',
        text: {
            de: 'Ja zeigt alle Fenster, auch bei gestopptem Empfang. Bei Nein erscheinen das Empfängerfenster und die zur Betriebsart passenden Decoder nur während des Empfangs. Position und Größe bleiben erhalten.',
            en: 'Yes shows all panels even when reception is stopped. With No, the receiver and decoders for the current mode appear only during reception. Panel positions and sizes are preserved.',
            fr: 'Oui affiche tous les panneaux, même à l’arrêt. Avec Non, le récepteur et les décodeurs du mode sélectionné ne sont visibles que pendant la réception. Les positions et les tailles sont conservées.',
            it: 'Sì mostra tutti i pannelli anche a ricezione ferma. Con No, il ricevitore e i decodificatori del modo selezionato appaiono solo durante la ricezione. Posizioni e dimensioni restano invariate.'
        }
    },
    {
        id: 'news-ticker-enabled',
        text: {
            de: 'Zeigt neue RDS-, DLS-, TMC- und TPEG-Meldungen sowie decodierte RTTY-Zeilen in der Kopfzeile. Bei Ja bleibt der grüne Rahmen auch ohne Meldung sichtbar. Bei Nein werden Rahmen und Lauftext ausgeblendet.',
            en: 'Shows new RDS/DLS, RTTY and TMC/TPEG messages as scrolling text in the header. When enabled, the green frame remains visible without a message. Disabling hides both frame and text.',
            fr: 'Affiche les nouveaux messages RDS/DLS, RTTY et TMC/TPEG en texte défilant dans l’en-tête. Le cadre vert reste visible même sans message. Désactiver masque le cadre et le texte.',
            it: 'Mostra i nuovi messaggi RDS/DLS, RTTY e TMC/TPEG come testo scorrevole nell’intestazione. Il bordo verde resta visibile anche senza messaggi. Disattivando, bordo e testo scompaiono.'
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
            de: 'Maidenhead-Locator mit 4, 6 oder 8 Zeichen, zum Beispiel JN37SV. Die Radioskala und die Senderliste zeigen alle Länder im Feld. Ohne Locator gilt die Browsersprache. Für KiwiSDR hat ein bekannter Empfängerstandort Vorrang. Die Auswertung erfolgt lokal.',
            en: 'A Maidenhead locator has 4, 6 or 8 characters, e.g. JN37SV. The dial and station list include all countries in the square. A blank field uses the browser language. A known KiwiSDR receiver location takes priority. Processing is local.',
            fr: 'Le locator Maidenhead comprend 4, 6 ou 8 caractères, par exemple JN37SV. Le cadran et la liste incluent tous les pays de la case. Un champ vide utilise la langue du navigateur. La position connue du récepteur KiwiSDR est prioritaire. Le calcul est local.',
            it: 'Il locator Maidenhead ha 4, 6 o 8 caratteri, ad esempio JN37SV. Scala ed elenco includono tutti i paesi del riquadro. Con il campo vuoto vale la lingua del browser. La posizione nota del ricevitore KiwiSDR ha la precedenza. Il calcolo è locale.'
        }
    },
    {
        id: 'band-radius',
        text: {
            de: 'Entfernung ab der Mitte des Locatorfelds für den Umkreisfilter in der Senderliste und Radioskala. Der Filter gilt auf VHF und UHF auch über Landesgrenzen hinweg. Ein leeres Feld oder 0 schaltet ihn aus.',
            en: 'Distance from the centre of the locator square for the radius filter in the station list and dial. The filter applies across borders on VHF and UHF. Zero or an empty field disables it.',
            fr: 'Distance depuis le centre du locator pour le filtre de la liste et du cadran en VHF et UHF, y compris au-delà des frontières. Zéro ou un champ vide désactive le filtre.',
            it: 'Distanza dal centro del locator per il filtro VHF e UHF della lista e della scala, anche oltre confine. Zero o il campo vuoto disattiva il filtro.'
        }
    },
    {
        id: 'settings-muf', shortcut: 'W',
        text: {
            de: 'Öffnet die Weltkarte mit MUF(3000) und foF2. Ist ein Locator eingetragen, richtet sich die Karte danach aus.',
            en: 'Opens the world map with MUF(3000) and foF2. The map centres on the locator if one is set.',
            fr: 'Ouvre la carte mondiale de la MUF(3000) et de la foF2. La carte se centre sur le locator si celui-ci est renseigné.',
            it: 'Apre la mappa mondiale di MUF(3000) e foF2. Se è impostato un locator, la mappa si centra su di esso.'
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
    { mode: 'AIS', selector: '.mode[data-mode="AIS"]', text: {
        de: 'Gleichzeitiger Empfang auf 161,975 und 162,025 MHz mit 162 MHz Mittenfrequenz. Ein Klick auf eine markierte Schiffskennung öffnet die Weltkarte. Filterbreite {bandwidth}.',
        en: 'Receive both channels at 161.975 and 162.025 MHz, centred on 162 MHz. Click a highlighted vessel to open the map. Filter width {bandwidth}.',
        fr: 'Réception simultanée à 161,975 et 162,025 MHz, centrée sur 162 MHz. Un clic sur un navire en couleur ouvre la carte. Largeur du filtre {bandwidth}.',
        it: 'Ricezione simultanea a 161,975 e 162,025 MHz, centrata su 162 MHz. Un clic sulla nave evidenziata apre la mappa. Larghezza filtro {bandwidth}.'
    } },
    { mode: 'ADS-B', selector: '.mode[data-mode="ADS-B"]', text: {
        de: 'Flugzeuge auf 1090 MHz (1090ES) oder 978 MHz (UAT) mit 2,4 MS/s empfangen. Ein Klick auf eine markierte Flugkennung öffnet die Weltkarte. Filterbreite {bandwidth}.',
        en: 'Receive aircraft on 1090 MHz (1090ES) or 978 MHz (UAT) at 2.4 MS/s. Click a highlighted flight ID to open the world map. Filter width {bandwidth}.',
        fr: 'Réception des avions à 1090 MHz (1090ES) ou 978 MHz (UAT). Un clic sur un vol en couleur ouvre la carte. Largeur du filtre {bandwidth}.',
        it: 'Ricezione a 1090 MHz (1090ES) o 978 MHz (UAT). Un clic sul volo evidenziato apre la mappa. Larghezza filtro {bandwidth}.'
    } },
    { mode: 'DVB', selector: '.mode[data-mode="DVB"]', text: {"de": "DVB-T und DVB-T2 werden automatisch erkannt. Kanal und Programm im DVB-Fenster wählen. RSPduo mit 8 MS/s, Filterbreite {bandwidth} (Standard 8 MHz). Für DVB-T2 HD ist HEVC-Unterstützung im Browser erforderlich. Zwei Testprogramme auf Kanal 21.", "en": "Automatic DVB-T and DVB-T2 detection. Channel and programme selection in the DVB panel. RSPduo at 8 MS/s, bandwidth {bandwidth}. DVB-T2 HD requires HEVC support in the browser. Two test programmes on channel 21.", "fr": "Détection automatique DVB-T et DVB-T2. Canal et programme dans le panneau DVB. RSPduo à 8 Méch/s, largeur {bandwidth}. Le DVB-T2 HD nécessite un navigateur compatible HEVC. Deux programmes de test sur le canal 21.", "it": "Rilevamento automatico DVB-T e DVB-T2. Canale e programma nel pannello DVB. RSPduo a 8 MS/s, banda {bandwidth}. DVB-T2 HD richiede il supporto HEVC nel browser. Due programmi di prova sul canale 21."} },
    {
        mode: 'WBFM', selector: '.mode[data-mode="WBFM"]',
        text: {
            de: 'Breitband-FM für UKW-Rundfunk, wahlweise in Stereo und mit RDS. Einstellbare Filterbreite {bandwidth}. Standard sind 150 kHz. Bei schmalen Filtern können Stereo und RDS ausfallen.',
            en: 'Wideband FM for broadcast radio, with optional stereo and RDS. Adjustable filter width of {bandwidth}, with 150 kHz as the default. Narrow settings can affect stereo and RDS.',
            fr: 'FM large bande pour la radiodiffusion, avec stéréo et RDS en option. Largeur de filtre réglable de {bandwidth}, avec 150 kHz par défaut. Un filtre étroit peut perturber la stéréo et le RDS.',
            it: 'FM a banda larga per la radiodiffusione, con stereo e RDS opzionali. Larghezza del filtro regolabile di {bandwidth}, con 150 kHz predefiniti. Un filtro stretto può compromettere stereo e RDS.'
        }
    },
    {
        mode: 'DRM', selector: '.mode[data-mode="DRM"]',
        text: {
            de: 'Digital Radio Mondiale auf Lang-, Mittel- und Kurzwelle. Auswahl der Programme im DRM-Fenster. Filter {bandwidth}.',
            en: 'Digital Radio Mondiale on long, medium and short waves. Programme selection in the DRM panel. Filter {bandwidth}.',
            fr: 'Digital Radio Mondiale en grandes, moyennes et courtes ondes. Choix du programme dans le panneau DRM. Filtre {bandwidth}.',
            it: 'Digital Radio Mondiale su onde lunghe, medie e corte. Scelta del programma nel pannello DRM. Filtro {bandwidth}.'
        }
    },
    {
        mode: 'DMR', selector: '.mode[data-mode="DMR"]',
        text: {
            de: 'Digital Mobile Radio mit zwei Zeitschlitzen. 12,5 kHz Kanalbreite. Auto gibt den ersten offenen Sprachruf wieder. Filter {bandwidth}.',
            en: 'Digital Mobile Radio with two time slots. 12.5 kHz channel. Auto plays the first clear voice call. Filter {bandwidth}.',
            fr: 'Digital Mobile Radio à deux créneaux. Canal de 12,5 kHz. Auto diffuse le premier appel vocal en clair. Filtre {bandwidth}.',
            it: 'Digital Mobile Radio con due slot. Canale da 12,5 kHz. Auto riproduce la prima chiamata in chiaro. Filtro {bandwidth}.'
        }
    },
    {
        mode: 'NBFM', selector: '.mode[data-mode="NBFM"]',
        text: {
            de: 'Schmalband-FM für analogen Sprechfunk. Empfangsfilterbandbreite: {bandwidth}, per Rechtsklick im Spektrum oder Wasserfall wählbar. Ein schmalerer Filter verringert Rauschen und Nachbarkanäle, kann aber die Sprache verzerren.',
            en: 'Narrowband FM for analogue voice radio. Receive filter bandwidth: {bandwidth}, selectable by right-clicking the spectrum or waterfall. A narrower filter reduces noise and adjacent channels but may distort speech.',
            fr: 'FM étroite pour les communications vocales analogiques. Largeur du filtre de réception : {bandwidth}, réglable par clic droit sur le spectre ou la cascade. Un filtre étroit réduit le bruit mais peut déformer la voix.',
            it: 'FM stretta per comunicazioni vocali analogiche. Larghezza del filtro di ricezione: {bandwidth}, selezionabile con il tasto destro sullo spettro o sulla cascata. Un filtro stretto riduce il rumore ma può distorcere la voce.'
        }
    },
    {
        mode: 'AM', selector: '.mode[data-mode="AM"]',
        text: {
            de: 'Amplitudenmodulation für Lang-, Mittel- und Kurzwellenrundfunk sowie Flugfunk. Der Standardwert beträgt 6 kHz. Die Filterbreite ist im Bereich {bandwidth} frei wählbar. Rechtsklick im Spektrum oder Wasserfall → Filterbreite → Hz …',
            en: 'Amplitude modulation for longwave, mediumwave and shortwave broadcasts and airband voice. The default width is 6 kHz. The available range is {bandwidth}. Right-click in the spectrum or waterfall → Filter width → Hz …',
            fr: 'Modulation d’amplitude pour la radiodiffusion GO, PO et OC et la voix aéronautique. La largeur par défaut est de 6 kHz. La plage disponible est de {bandwidth}. Clic droit sur le spectre ou la cascade → Largeur du filtre → Hz …',
            it: 'Modulazione di ampiezza per onde lunghe, medie e corte e voce aeronautica. La larghezza predefinita è di 6 kHz. L’intervallo disponibile è {bandwidth}. Clic destro sullo spettro o sulla cascata → Larghezza filtro → Hz …'
        }
    },
    {
        mode: 'USB', selector: '.mode[data-mode="USB"]',
        text: {
            de: 'Oberes Seitenband für SSB-Sprechfunk und passende Datensignale. Gemeint ist die Modulationsart, nicht der USB-Anschluss. Empfangsfilterbandbreite: {bandwidth}, per Rechtsklick im Spektrum oder Wasserfall wählbar.',
            en: 'Upper sideband for SSB voice and compatible data signals. This means the modulation mode, not a USB port. Receive filter bandwidth: {bandwidth}, selectable by right-clicking the spectrum or waterfall.',
            fr: 'Bande latérale supérieure pour la voix BLU et les signaux de données compatibles. Il s’agit du mode de modulation, pas du port USB. Largeur du filtre de réception : {bandwidth}, réglable par clic droit sur le spectre ou la cascade.',
            it: 'Banda laterale superiore per voce SSB e segnali dati compatibili. Indica il modo di modulazione, non la porta USB. Larghezza del filtro di ricezione: {bandwidth}, selezionabile con il tasto destro sullo spettro o sulla cascata.'
        }
    },
    {
        mode: 'LSB', selector: '.mode[data-mode="LSB"]',
        text: {
            de: 'Unteres Seitenband für SSB-Sprechfunk und passende Datensignale. Die Gegenstation muss dieselbe Seitenbandlage verwenden. Empfangsfilterbandbreite: {bandwidth}, per Rechtsklick im Spektrum oder Wasserfall wählbar.',
            en: 'Lower sideband for SSB voice and compatible data signals. The sideband must match the transmitting station. Receive filter bandwidth: {bandwidth}, selectable by right-clicking the spectrum or waterfall.',
            fr: 'Bande latérale inférieure pour la voix BLU et les données compatibles. La bande latérale doit correspondre à celle de la station émettrice. Largeur du filtre de réception : {bandwidth}, réglable par clic droit sur le spectre ou la cascade.',
            it: 'Banda laterale inferiore per voce SSB e segnali dati compatibili. La banda laterale deve corrispondere a quella della stazione trasmittente. Larghezza del filtro di ricezione: {bandwidth}, selezionabile con il tasto destro sullo spettro o sulla cascata.'
        }
    },
    {
        mode: 'CW', selector: '.mode[data-mode="CW"]',
        text: {
            de: 'Das CW-Fenster zeigt Morsetext, Tempo und Tonhöhe. Schmale Empfangsfilter ({bandwidth}) helfen bei benachbarten Signalen. Die CW-Tonhöhe ist einstellbar. Bei NDB-Funkfeuern erkennt OpenSDR die Morsekennung auch in AM.',
            en: 'The CW panel shows Morse text, speed and pitch. Narrow receive filters ({bandwidth}) help separate nearby signals. CW pitch is adjustable. NDB identifiers are also decoded in AM.',
            fr: 'Le panneau CW affiche le texte Morse, la vitesse et la tonalité. Un filtre étroit ({bandwidth}) sépare les signaux proches. La tonalité CW est réglable. Les indicatifs NDB sont aussi décodés en AM.',
            it: 'Il pannello CW mostra il testo Morse, la velocità e il tono. I filtri stretti ({bandwidth}) separano i segnali vicini. Il tono CW è regolabile. Gli identificativi NDB vengono decodificati anche in AM.'
        }
    },
    {
        mode: 'RTTY', selector: '.mode[data-mode="RTTY"]',
        text: {
            de: 'Funkfernschreiben mit ITA2. Auf die Mitte zwischen beiden Trägern abstimmen. Für DWD 2 Pinneberg auf 147,3 kHz werden 50 Baud und 85 Hz Tonabstand eingestellt. Empfangsbandbreite {bandwidth}.',
            en: 'ITA2 radioteletype. Tune halfway between the two carriers. DWD 2 Pinneberg on 147.3 kHz uses 50 baud and an 85 Hz shift. Receiver bandwidth {bandwidth}.',
            fr: 'Radiotélétype ITA2. Régler la fréquence au milieu des deux porteuses. DWD 2 Pinneberg sur 147,3 kHz utilise 50 bauds et un écart de 85 Hz. Bande passante {bandwidth}.',
            it: 'Radiotelescrivente ITA2. Sintonizzare al centro delle due portanti. DWD 2 Pinneberg su 147,3 kHz usa 50 baud e uno scarto di 85 Hz. Banda {bandwidth}.'
        }
    },
    {
        mode: 'STANAG', selector: '.mode[data-mode="STANAG"]',
        text: {
            de: 'STANAG 4285 auf Kurzwelle mit 2.400 Baud. USB/LSB mit 1.800 Hz Tonmitte. Empfangsfilter {bandwidth}.',
            en: 'STANAG 4285 on HF at 2,400 baud. USB/LSB with an audio centre of 1,800 Hz. Filter {bandwidth}.',
            fr: 'STANAG 4285 en ondes courtes à 2 400 bauds. USB/LSB centré à 1 800 Hz audio. Filtre {bandwidth}.',
            it: 'STANAG 4285 in onde corte a 2.400 baud. USB/LSB con centro audio a 1.800 Hz. Filtro {bandwidth}.'
        }
    },
    {
        mode: 'HFDL', selector: '.mode[data-mode="HFDL"]',
        text: {
            de: 'Flugfunkdaten auf Kurzwelle mit 300 bis 1800 bit/s. USB-Filter {bandwidth}. Empfangene Flugzeugpositionen erscheinen auf der Weltkarte.',
            en: 'Aircraft data on HF at 300 to 1800 bit/s. USB filter {bandwidth}. Received positions appear on the world map.',
            fr: 'Données aéronautiques sur ondes courtes de 300 à 1800 bit/s. Filtre USB {bandwidth}. Les positions reçues apparaissent sur la carte.',
            it: 'Dati aeronautici in onde corte da 300 a 1800 bit/s. Filtro USB {bandwidth}. Le posizioni ricevute appaiono sulla mappa.'
        }
    },
    {
        mode: 'APRS', selector: '.mode[data-mode="APRS"]',
        text: {
            de: 'APRS-Paketfunk mit Positionen und Nachrichten. In Europa 144,800 MHz FM mit 1200 Baud, auf Kurzwelle auch 300 Baud in SSB. Empfangsfilter {bandwidth}.',
            en: 'APRS packet radio positions and messages. In Europe 144.800 MHz FM at 1200 baud, also 300 baud on HF SSB. Filter {bandwidth}.',
            fr: 'Positions et messages APRS. En Europe 144,800 MHz FM à 1200 bauds, aussi 300 bauds en BLU sur ondes courtes. Filtre {bandwidth}.',
            it: 'Posizioni e messaggi APRS. In Europa 144,800 MHz FM a 1200 baud, anche 300 baud in SSB su onde corte. Filtro {bandwidth}.'
        }
    },
    {
        mode: 'NAVTEX', selector: '.mode[data-mode="NAVTEX"]',
        text: {
            de: 'Seewetterberichte und nautische Warnungen in SITOR-B (100 Baud, 170 Hz). Direkt auf die Kanalmitte abstimmen, etwa 490 oder 518 kHz. Empfangsfilter {bandwidth}.',
            en: 'Marine forecasts and navigation warnings in SITOR-B (100 baud, 170 Hz). Tune to the channel centre, e.g. 490 or 518 kHz. Filter {bandwidth}.',
            fr: 'Prévisions maritimes et avis aux navigateurs en SITOR-B (100 bauds, 170 Hz). Régler sur le centre du canal, par exemple 490 ou 518 kHz. Filtre {bandwidth}.',
            it: 'Bollettini meteo marini e avvisi ai naviganti in SITOR-B (100 baud, 170 Hz). Sintonizzare il centro del canale, per esempio 490 o 518 kHz. Filtro {bandwidth}.'
        }
    },
    {
        mode: 'DGNSS', selector: '.mode[data-mode="DGNSS"]',
        text: {
            de: 'Öffentliche RTCM-2-Korrekturdaten auf Langwelle. Die Bitrate wird automatisch erkannt (MSK, 100 oder 200 bit/s). Empfangsfilter {bandwidth}.',
            en: 'Public RTCM 2 corrections on longwave. Automatic MSK detection at 100 or 200 bit/s. Receive filter {bandwidth}.',
            fr: 'Corrections RTCM 2 publiques en ondes longues. Détection MSK à 100 ou 200 bit/s. Filtre {bandwidth}.',
            it: 'Correzioni pubbliche RTCM 2 in onde lunghe. Rilevamento MSK a 100 o 200 bit/s. Filtro {bandwidth}.'
        }
    },
    {
        mode: 'DCF77', selector: '.mode[data-mode="DCF77"]',
        text: {
            de: 'Zeitzeichen aus Mainflingen auf 77,5 kHz. Die Trägerabsenkungen von 100 und 200 ms liefern Uhrzeit und Datum. Nach einer vollständigen, geprüften Minute erscheinen MEZ oder MESZ und UTC. Empfangsfilter {bandwidth}.',
            en: 'Time signal from Mainflingen on 77.5 kHz. The 100 and 200 ms carrier dips encode the date and time. CET or CEST and UTC appear after a verified minute. Receive filter {bandwidth}.',
            fr: 'Signal horaire de Mainflingen sur 77,5 kHz. La date, l’heure locale et UTC apparaissent après une minute validée. Filtre de réception {bandwidth}.',
            it: 'Segnale orario di Mainflingen a 77,5 kHz. Data, ora locale e UTC compaiono dopo un minuto convalidato. Filtro di ricezione {bandwidth}.'
        }
    },
    {
        mode: 'WFAX', selector: '.mode[data-mode="WFAX"]',
        text: {
            de: 'Wetterfax über USB ({bandwidth}). Die Senderliste stimmt automatisch 1,9 kHz unter der Bildmitte ab. Der Decoder erkennt Bildanfang, Zeilentakt und Bildende.',
            en: 'Weather fax via USB ({bandwidth}). The station list tunes 1.9 kHz below the centre frequency. Image start, line rate and end are detected automatically.',
            fr: 'Radiofax météo en USB ({bandwidth}). La liste règle la fréquence 1,9 kHz sous la fréquence centrale. Détection automatique du début, de la cadence des lignes et de la fin.',
            it: 'Radiofax meteo in USB ({bandwidth}). La lista sintonizza 1,9 kHz sotto la frequenza centrale. Rilevamento automatico di inizio, velocità delle righe e fine.'
        }
    },
    {
        mode: 'SSTV', selector: '.mode[data-mode="SSTV"]',
        text: {
            de: 'Analoger Bildempfang mit automatischer Formaterkennung. Die Senderliste wählt USB, LSB oder FM passend zur Frequenz ({bandwidth}). Das Bild entsteht Zeile für Zeile, etwa auf 14,230 MHz in USB.',
            en: 'Analog slow-scan television with automatic format detection. The dial frequency selects USB, LSB or FM ({bandwidth}). Images appear line by line, for example on 14.230 MHz USB.',
            fr: 'Réception SSTV analogique avec détection automatique du format. La fréquence détermine le mode USB, LSB ou FM ({bandwidth}). L’image apparaît ligne par ligne, par exemple sur 14,230 MHz USB.',
            it: 'Ricezione SSTV analogica con riconoscimento automatico del formato. La frequenza determina USB, LSB o FM ({bandwidth}). Le immagini appaiono riga per riga, ad esempio su 14,230 MHz USB.'
        }
    },
    {
        mode: 'FT4/FT8', selector: '.mode[data-mode="FT4/FT8"]',
        text: {
            de: 'FT4 und FT8 werden im selben USB-Fenster ({bandwidth}) gleichzeitig dekodiert. Die Abstimmfrequenz ist die Untergrenze. Jede Zeile zeigt die Betriebsart, UTC und Tonfrequenz. FT4 erscheint violett (7,5 s), FT8 gelb (15 s).',
            en: 'Decodes FT4 and FT8 together in one USB passband ({bandwidth}). The dial frequency is the lower edge. Each row shows the mode, UTC and audio frequency. FT4 appears in violet (7.5 s), FT8 in yellow (15 s).',
            fr: 'Décodage simultané de FT4 et FT8 dans la même bande USB ({bandwidth}). La fréquence affichée est la limite basse. Chaque ligne indique le mode, l’heure UTC et la fréquence audio. FT4 apparaît en violet (7,5 s), FT8 en jaune (15 s).',
            it: 'Decodifica simultanea di FT4 e FT8 nella stessa banda USB ({bandwidth}). La frequenza indicata è il limite inferiore. Ogni riga mostra il modo, l’ora UTC e la frequenza audio. FT4 appare in viola (7,5 s), FT8 in giallo (15 s).'
        }
    },
    {
        mode: 'DAB', selector: '.mode[data-mode="DAB"]',
        text: {
            de: 'Digitalradio DAB und DAB+. Ein Kanal enthält mehrere Programme; Kanal und Sender sind im DAB-Fenster wählbar. Einstellbare Filterbreite {bandwidth} bei 2,048 MS/s. Standard sind 1,536 MHz. DLS und verfügbare TPEG-Verkehrsmeldungen werden mit ausgewertet.',
            en: 'DAB and DAB+ digital radio. A channel carries several programmes; channel and station selection is available in the DAB panel. Adjustable filter width of {bandwidth} at 2.048 MS/s. The default is 1.536 MHz. DLS and available TPEG traffic messages are also decoded.',
            fr: 'Radio numérique DAB et DAB+. Un canal contient plusieurs programmes ; le canal et la station sont sélectionnables dans le panneau DAB. Filtre réglable de {bandwidth} à 2,048 Méch/s. La valeur par défaut est de 1,536 MHz. Les textes DLS et les informations trafic TPEG disponibles sont aussi décodés.',
            it: 'Radio digitale DAB e DAB+. Un canale contiene più programmi; canale e stazione sono selezionabili nel pannello DAB. Filtro regolabile di {bandwidth} a 2,048 MS/s. Il valore predefinito è 1,536 MHz. Vengono decodificati anche DLS e i messaggi di traffico TPEG disponibili.'
        }
    }
];

export const interfaceHelp = [
    {
        "id": "bandwidth",
        "label": "Filterbreite",
        "text": {
            "de": "Im 2D-Spektrum und Wasserfall lassen sich die hellblauen Filtergrenzen stufenlos ziehen. „Auto“ zeigt die wirksame Breite für den gewählten Sender oder die Betriebsart. Die beschrifteten Richtwerte ändern nur die Filterbreite. Die Auswahl „Hz …“ erlaubt eine genaue Eingabe in Hertz. Im 3D-Spektrum ist die Markierung ausgeblendet. Esc bricht das Ziehen ab. Schmalere Filter verringern Störungen, können aber Teile des Signals abschneiden.",
            "en": "Drag the filter edges continuously in the 2D spectrum or waterfall. Auto shows the effective width for the selected station or mode. The labeled presets change only the filter width. The Hz option accepts an exact width. The passband is hidden in the 3D spectrum. Esc cancels the drag. Narrower filters reduce interference but may cut off part of the signal.",
            "fr": "Le filtre de réception apparaît en bleu clair dans le spectre 2D et la cascade. Les bords se déplacent en continu. Auto affiche la largeur effective pour la station ou le mode choisi. Les préréglages modifient uniquement la largeur du filtre. Échap annule le déplacement. Un filtre plus étroit réduit les interférences mais peut couper une partie du signal.",
            "it": "Il filtro di ricezione è evidenziato in azzurro nello spettro 2D e nella cascata. I bordi si regolano in modo continuo. Auto mostra la larghezza effettiva per la stazione o il modo selezionato. I valori predefiniti modificano solo la larghezza del filtro. Esc annulla il trascinamento. Un filtro più stretto riduce le interferenze ma può tagliare parte del segnale."
        }
    },
    { id: 'kiwi-receiver-info', text: {
        de: 'KiwiSDR liefert Audio, Spektrum und Wasserfall aus dem Internet. Die Auflösung stammt vom entfernten Gerät. Der Betreiber erhält Frequenz, Betriebsart und die öffentliche IP-Adresse des Anschlusses. Stoppen gibt den Empfangsplatz frei.',
        en: 'KiwiSDR delivers audio, spectrum and waterfall over the internet. Resolution depends on the remote device. The operator receives frequency, mode and the public IP address of the connection. Stopping releases the reception slot.',
        fr: 'KiwiSDR fournit audio, spectre et cascade via Internet. La résolution dépend du récepteur distant. L’opérateur reçoit fréquence, mode et adresse IP publique de la connexion. L’arrêt libère la place.',
        it: 'KiwiSDR fornisce audio, spettro e cascata tramite Internet. La risoluzione dipende dal dispositivo remoto. Il gestore riceve frequenza, modalità e IP pubblico della connessione. L’arresto libera il posto.'
    } },

    {
        id: 'news-ticker',
        text: {
            de: 'Hier laufen decodierte RTTY-Zeilen und neue RDS-, DLS-, TMC- und TPEG-Meldungen von rechts nach links. Rundfunkmeldungen erscheinen nur einmal. Bei RTTY werden mehrere Leerzeichen zu vier. Ein oder mehrere Zeilenwechsel ergeben 8 Leerzeichen. In den Einstellungen kann das Laufband deaktiviert werden. Dabei wird auch der Rahmen ausgeblendet.',
            en: 'New RDS/DLS, RTTY and TMC/TPEG messages scroll here from right to left. Broadcast messages appear once. In RTTY, runs of two or more spaces appear as four spaces and one or more line breaks as 8 spaces. The ticker can be disabled in Settings. This also hides its frame.',
            fr: 'Les nouveaux messages RDS/DLS, RTTY et TMC/TPEG défilent ici de droite à gauche. Les messages radio ne sont affichés qu’une fois. En RTTY, plusieurs espaces consécutives deviennent quatre espaces. Un ou plusieurs sauts de ligne donnent 8 espaces. Le bandeau peut être désactivé dans les réglages. Son cadre est également masqué.',
            it: 'Qui i nuovi messaggi RDS/DLS, RTTY e TMC/TPEG scorrono da destra a sinistra. I messaggi radio appaiono una volta. In RTTY, due o più spazi consecutivi diventano quattro e uno o più ritorni a capo equivalgono a 8 spazi. Il notiziario può essere disattivato nelle impostazioni. Anche il bordo viene nascosto.'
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
        id: 'band-search',
        text: {
            de: 'Durchsucht die Bandliste nach Namen und Beschreibungen. Die Auswahl unter „Bereich“ bleibt aktiv. Ein leeres Suchfeld zeigt wieder alle passenden Bänder.',
            en: 'Searches the band list by name and description. The selected category remains active. An empty search field shows all matching bands again.',
            fr: 'Recherche les noms et descriptions dans la liste des bandes. La catégorie sélectionnée reste active. Un champ de recherche vide affiche à nouveau toutes les bandes correspondantes.',
            it: 'Cerca nomi e descrizioni nell’elenco delle bande. La categoria scelta rimane attiva. Un campo di ricerca vuoto mostra di nuovo tutte le bande corrispondenti.'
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
    de: 'Einzeldruck führt die gewählte Funktion aus. F1 und F2 zusammen schalten den Signalzoom um. Rechts vergrößert, links zeigt mehr Bandbreite. Eine Mausbewegung beendet den Zoommodus. Keine Sendefunktion.',
    en: 'A single press runs the selected action. F1 and F2 together toggle signal zoom. Turn right to zoom in or left to see more bandwidth. Mouse movement exits zoom mode. No transmit function.',
    fr: 'Un appui exécute la fonction choisie. F1 et F2 ensemble activent ou désactivent le zoom du signal. Tourner à droite pour agrandir, à gauche pour élargir la bande visible. Bouger la souris quitte ce mode. Aucune émission.',
    it: 'Una pressione esegue la funzione scelta. F1 e F2 insieme attivano o disattivano lo zoom del segnale. A destra si ingrandisce, a sinistra si vede più banda. Il movimento del mouse chiude la modalità zoom. Nessuna trasmissione.',
    es: 'Una pulsación ejecuta la función elegida. F1 y F2 juntas activan o desactivan el zoom de señal. A la derecha se amplía la imagen y a la izquierda se ve más banda. Mover el ratón desactiva el modo. Sin transmisión.',
    nl: 'Eén druk voert de gekozen functie uit. F1 en F2 samen schakelen de zoommodus in of uit. Rechtsom vergroot het signaal, linksom toont meer bandbreedte. De muis bewegen beëindigt de zoommodus. Geen zendfunctie.',
    pl: 'Jedno naciśnięcie uruchamia wybraną funkcję. F1 i F2 razem przełączają tryb powiększenia. Obrót w prawo powiększa widok, w lewo pokazuje szersze pasmo. Ruch myszy wyłącza ten tryb. Bez nadawania.',
    pt: 'Um toque executa a função escolhida. F1 e F2 em conjunto alternam o modo de zoom. Rodar à direita amplia o sinal e à esquerda mostra mais banda. Mover o rato desativa o modo. Sem transmissão.'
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
    { id: 'station-search', text: {
        de: 'Enter stimmt eine Frequenz mit passender Betriebsart ab. Zahlen unter 1000 gelten als MHz, ab 1000 als kHz. 7,074 und 7074 stimmen auf dieselbe Frequenz ab. Für Mittelwelle unter 1000 kHz die Einheit ergänzen, etwa 648 kHz.\n\nAlle Suchwörter müssen zutreffen, etwa „BBC English“. Die Suche schaltet Spektrum, Umkreis und Zeitplan aus. Spektrum lässt sich während der Suche wieder einschalten und bleibt beim Weitertippen aktiv. Beim Wechsel zwischen Treffern bleibt die Suche aktiv. Ein Frequenzwechsel im Spektrum oder Wasserfall beendet die Suche und stellt Bereich und Band passend ein. Esc oder × leert das Suchfeld und stellt Spektrum und Umkreis wieder her. Nach Auswahl eines Treffers passen sich Bereich und Band dem eingestellten Sender an. Ohne Auswahl gilt die vorige Bandwahl. Bei „Alternativen…“ beendet die Auswahl die Suche und behält das vorige Band, wenn es zur Frequenz passt.',
        en: 'Enter tunes a frequency and selects the mode. Without a unit, values below 1000 use MHz and others use kHz. Examples include 7.074, 7074 and 648 kHz.\n\nAll words must match, such as “BBC English”. Searching turns off Spectrum, Radius and Schedule. Spectrum can be turned back on and stays on as the search is refined. Selecting another result keeps the search active. Changing frequency in the spectrum or waterfall ends the search and selects the matching category and band. Esc or × clears the search and restores Spectrum and Radius. The category and band follow the selected station. If no result was selected, the previous category and band return. Selecting an alternative ends the search and keeps the previous band if the frequency fits.',
        fr: 'Entrée règle la fréquence et le mode. Sans unité, les valeurs inférieures à 1000 sont en MHz, les autres en kHz.\n\nTous les mots doivent correspondre, par exemple « BBC English ». La recherche désactive le spectre, le rayon et les horaires. Le spectre peut être réactivé et reste actif pendant la saisie. La recherche reste active lors du passage à un autre résultat. Un changement de fréquence dans le spectre ou la cascade termine la recherche et sélectionne la catégorie et la bande adaptées. Échap ou × efface la recherche et rétablit le spectre et le rayon. La catégorie et la bande suivent la station choisie. Sans sélection, les valeurs précédentes sont rétablies. Le choix d’une alternative termine la recherche et conserve la bande précédente si la fréquence convient.',
        it: 'Invio imposta la frequenza e il modo. Senza unità, i valori inferiori a 1000 sono in MHz, gli altri in kHz.\n\nTutte le parole devono corrispondere, ad esempio “BBC English”. La ricerca disattiva spettro, raggio e orario. Lo spettro può essere riattivato e resta attivo mentre si continua a digitare. La ricerca resta attiva passando da un risultato a un altro. Cambiare frequenza nello spettro o nel waterfall termina la ricerca e seleziona la categoria e la banda corrispondenti. Esc o × cancella la ricerca e ripristina spettro e raggio. Categoria e banda seguono la stazione scelta. Senza selezione tornano i valori precedenti. La scelta di un’alternativa termina la ricerca e mantiene la banda precedente se la frequenza è compatibile.',
        es: 'Intro ajusta la frecuencia y el modo. Sin unidad, las cifras inferiores a 1000 se leen en MHz y las demás en kHz.\n\nDeben coincidir todas las palabras, por ejemplo «BBC English». La búsqueda desactiva el espectro, el radio y el horario. El espectro se puede volver a activar y permanece activo al seguir escribiendo. La búsqueda sigue activa al cambiar de resultado. Cambiar la frecuencia en el espectro o la cascada finaliza la búsqueda y selecciona la categoría y la banda correspondientes. Esc o × borra la búsqueda y restablece el espectro y el radio. La categoría y la banda se ajustan a la emisora elegida. Sin selección, se recuperan los valores anteriores. La selección de una alternativa finaliza la búsqueda y conserva la banda anterior si la frecuencia es compatible.',
        nl: 'Enter stemt af op de frequentie en kiest de modus. Zonder eenheid geldt MHz onder 1000 en kHz vanaf 1000.\n\nAlle woorden moeten overeenkomen, bijvoorbeeld “BBC English”. Zoeken schakelt het spectrum, de straal en het tijdschema uit. Het spectrum kan weer worden ingeschakeld en blijft actief bij verder typen. Bij het kiezen van een ander resultaat blijft de zoekopdracht actief. Een frequentiewijziging in het spectrum of de waterval beëindigt de zoekopdracht en kiest de bijbehorende categorie en band. Esc of × wist de zoekopdracht en herstelt het spectrum en de straal. Categorie en band volgen de gekozen zender. Zonder selectie gelden de vorige waarden. Een alternatief kiezen beëindigt de zoekopdracht en behoudt de vorige band als de frequentie daarin past.',
        pl: 'Enter ustawia częstotliwość i tryb. Bez jednostki wartości poniżej 1000 oznaczają MHz, a pozostałe kHz.\n\nWszystkie słowa muszą pasować, np. „BBC English”. Wyszukiwanie wyłącza widmo, promień i harmonogram. Widmo można ponownie włączyć i pozostanie aktywne podczas dalszego wpisywania. Wybór innego wyniku nie kończy wyszukiwania. Zmiana częstotliwości na widmie lub wodospadzie kończy wyszukiwanie i wybiera odpowiednią kategorię oraz pasmo. Esc lub × czyści wyszukiwanie i przywraca widmo oraz promień. Kategoria i pasmo odpowiadają wybranej stacji. Bez wyboru stacji wracają poprzednie wartości. Wybór alternatywy kończy wyszukiwanie i zachowuje poprzednie pasmo, jeśli częstotliwość do niego pasuje.',
        pt: 'Enter sintoniza a frequência e escolhe o modo. Sem unidade, os valores abaixo de 1000 são em MHz e os restantes em kHz.\n\nTodos os termos têm de coincidir, por exemplo «BBC English». A pesquisa desativa o espetro, o raio e o horário. O espetro pode ser reativado e permanece ativo ao continuar a escrever. A pesquisa continua ativa ao selecionar outro resultado. Mudar a frequência no espetro ou na cascata termina a pesquisa e seleciona a categoria e a banda correspondentes. Esc ou × limpa a pesquisa e repõe o espetro e o raio. A categoria e a banda correspondem à estação selecionada. Sem seleção, regressam os valores anteriores. A escolha de uma alternativa termina a pesquisa e mantém a banda anterior se a frequência for compatível.'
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
    { id: 'station-radius', text: {
        de: 'Auf VHF und UHF werden Sender mit bekanntem Standort außerhalb des Umkreises in Liste und Radioskala ausgeblendet. Sender ohne Position bleiben sichtbar. Locator und Umkreis (km) stehen in den Einstellungen.',
        en: 'On VHF and UHF the list and dial hide stations with known positions outside the radius. Stations without coordinates remain visible. Locator and radius (km) are in Settings.',
        fr: 'En VHF et UHF, la liste et le cadran masquent les stations situées hors du rayon. Celles sans coordonnées restent visibles. Le locator et le rayon (km) se règlent dans les paramètres.',
        it: 'In VHF e UHF la lista e la scala nascondono le stazioni fuori dal raggio. Quelle senza coordinate restano visibili. Locator e raggio (km) sono nelle impostazioni.',
        es: 'En VHF y UHF se ocultan las estaciones fuera del radio en la lista y el dial. Las que no tienen coordenadas siguen visibles. El locator y el radio (km) están en los ajustes.',
        nl: 'Op VHF en UHF verbergen de lijst en de schaal stations buiten de straal. Stations zonder coördinaten blijven zichtbaar. Locator en straal (km) staan bij de instellingen.',
        pl: 'Na VHF i UHF lista i skala ukrywają stacje poza promieniem. Stacje bez współrzędnych pozostają widoczne. Lokator i promień (km) są w ustawieniach.',
        pt: 'Em VHF e UHF, a lista e a escala ocultam estações fora do raio. As estações sem coordenadas continuam visíveis. O locator e o raio (km) estão nas definições.'
    } },
    { id: 'station-now', text: {
        de: 'Zeigt in Senderliste und Radioskala nur die zur gewählten UTC-Zeit sendenden Stationen. Die Erklärungsfenster enthalten weiterhin alle Sendezeiten und Sprachen.',
        en: 'Shows only stations on air at the selected UTC time in the list and dial. Station details still include all broadcast times and languages.',
        fr: 'Seules les stations qui émettent à l’heure UTC choisie figurent dans la liste et sur le cadran. Les détails conservent tous les horaires et toutes les langues.',
        it: 'Mostra nella lista e sulla scala solo le stazioni in onda all’ora UTC scelta. I dettagli includono tutti gli orari e le lingue.',
        es: 'Solo aparecen en la lista y el dial las emisoras que transmiten a la hora UTC elegida. Los detalles conservan todos los horarios e idiomas.',
        nl: 'De lijst en de schaal tonen alleen zenders die op de gekozen UTC-tijd uitzenden. Alle uitzendtijden en talen blijven zichtbaar in de details.',
        pl: 'Na liście i skali widać tylko stacje nadające o wybranej godzinie UTC. Szczegóły nadal zawierają wszystkie godziny i języki audycji.',
        pt: 'A lista e a escala mostram apenas as estações que emitem à hora UTC escolhida. Os detalhes mantêm todos os horários e idiomas.'
    } }
);
