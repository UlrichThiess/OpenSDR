import { language } from './i18n.js';

// EiBi B26, Abschnitt D.I. EiBi-Codes sind keine ISO-Sprachcodes.
// Deutscher und englischer Name, optional ISO-Code fuer weitere Oberflaechensprachen.
const languages = {
    "-CW": ["Morsetelegrafie","Morse telegraphy"],
    "-EC": ["Leerträger","Empty carrier"],
    "-HF": ["Flugfunk-Datenübertragung (HFDL)","Aircraft data link (HFDL)"],
    "-LSB": ["Unteres Seitenband","Lower sideband"],
    "-MX": ["Musik","Music"],
    "-TS": ["Zeitzeichen","Time signals"],
    "-TY": ["Funkfernschreiben und Datenfunk","Radioteletype and data"],
    "-USB": ["Oberes Seitenband","Upper sideband"],
    "A": ["Arabisch","Arabic","arb"],
    "AFA": ["Afar","Afar","aar"],
    "AFG": ["Paschtu und Dari","Pashto and Dari"],
    "AH": ["Amharisch","Amharic","amh"],
    "AK": ["Akha"],
    "AL": ["Albanisch","Albanian","sqi"],
    "AM": ["Amoy (Min Nan)","Amoy (Min Nan)"],
    "AMD": ["Amdo-Tibetisch","Amdo Tibetan"],
    "AR": ["Armenisch","Armenian","hye"],
    "ARO": ["Aromunisch","Aromanian","rup"],
    "ASS": ["Assamesisch","Assamese","asm"],
    "AW": ["Awadhi","Awadhi","awa"],
    "AZ": ["Aserbaidschanisch","Azerbaijani","azj"],
    "BAJ": ["Bajau"],
    "BAL": ["Balinesisch","Balinese","ban"],
    "BAO": ["Baoulé"],
    "BB": ["Braj-Bhakha","Braj","bra"],
    "BC": ["Belutschisch","Baluchi","bal"],
    "BE": ["Bengalisch","Bangla","ben"],
    "BET": ["Bété"],
    "BHN": ["Bahnar"],
    "BHT": ["Bhatri"],
    "BM": ["Bambara","Bambara","bam"],
    "BNJ": ["Banjari"],
    "BON": ["Bondo"],
    "BR": ["Birmanisch","Burmese","mya"],
    "BRB": ["Bariba"],
    "BSL": ["Bislama","Bislama","bis"],
    "BT": ["Tai Dam"],
    "BU": ["Bulgarisch","Bulgarian","bul"],
    "BUG": ["Buginesisch","Buginese","bug"],
    "BUN": ["Bundeli"],
    "BY": ["Belarussisch","Belarusian","bel"],
    "C": ["Chinesisch","Chinese","zh"],
    "C-A": ["Asho-Chin"],
    "C-D": ["Daai-Chin"],
    "CA": ["Kantonesisch","Cantonese","yue"],
    "CHA": ["Cha’palaa"],
    "CHE": ["Tschetschenisch","Chechen","che"],
    "CHG": ["Chhattisgarhi"],
    "COF": ["Cofán"],
    "CR": ["Haitianisch-Kreolisch","Haitian Creole","ht"],
    "CZ": ["Tschechisch","Czech","ces"],
    "D": ["Deutsch","German","deu"],
    "DA": ["Dänisch","Danish","dan"],
    "DEN": ["Dendi"],
    "DES": ["Desiya"],
    "DIT": ["Ditamari"],
    "DR": ["Dari","Dari","prs"],
    "DU": ["Zentral-Dusun","Central Dusun","dtp"],
    "DY": ["Dyula","Dyula","dyu"],
    "DZ": ["Dzongkha","Dzongkha","dzo"],
    "E": ["Englisch","English","eng"],
    "EO": ["Esperanto","Esperanto","epo"],
    "F": ["Französisch","French","fra"],
    "FI": ["Finnisch","Finnish","fin"],
    "FON": ["Fon","Fon","fon"],
    "FS": ["Persisch","Persian","pes"],
    "FU": ["Fulfulde","Fula","ff"],
    "FUR": ["Fur"],
    "GE": ["Georgisch","Georgian","kat"],
    "GM": ["Gamit"],
    "GON": ["Gondi","Gondi","gno"],
    "GR": ["Griechisch","Greek","ell"],
    "GU": ["Gujarati","Gujarati","guj"],
    "GUN": ["Gungbe"],
    "GUR": ["Gurage"],
    "GZ": ["Altäthiopisch (Geʽez)","Geʽez"],
    "HA": ["Hausa","Hausa","ha"],
    "HAR": ["Haryanvi","Haryanvi","bgc"],
    "HB": ["Hebräisch","Hebrew","heb"],
    "HI": ["Hindi","Hindi","hin"],
    "HIM": ["Himachali-Sprachen","Himachali languages"],
    "HK": ["Hakka","Hakka Chinese","hak"],
    "HMB": ["Blaues Hmong","Blue Hmong"],
    "HMQ": ["Nördliches Qiandong-Miao","Northern Qiandong Miao"],
    "HMW": ["Weißes Hmong","White Hmong"],
    "HO": ["Ho"],
    "HR": ["Kroatisch","Croatian","hrv"],
    "HRE": ["Hre"],
    "HU": ["Ungarisch","Hungarian","hun"],
    "HUI": ["Huizhou"],
    "HZ": ["Hazaragi"],
    "I": ["Italienisch","Italian","ita"],
    "IG": ["Igbo","Igbo","ibo"],
    "IN": ["Indonesisch","Indonesian","ind"],
    "IS": ["Isländisch","Icelandic","isl"],
    "J": ["Japanisch","Japanese","jpn"],
    "JR": ["Jarai"],
    "JU": ["Juba-Arabisch","Juba Arabic"],
    "JV": ["Javanisch","Javanese","jav"],
    "K": ["Koreanisch","Korean","kor"],
    "K-M": ["Manumanaw-Karen"],
    "K-P": ["Pa-O-Karen"],
    "K-S": ["Sgaw-Karen"],
    "KA": ["Karen"],
    "KAD": ["Kadazan"],
    "KAM": ["Kambaata"],
    "KAN": ["Kannada","Kannada","kan"],
    "KBO": ["Kokborok"],
    "KC": ["Kachin","Kachin","kac"],
    "KG": ["Kirgisisch","Kyrgyz","kir"],
    "KH": ["Khmer","Khmer","khm"],
    "KHA": ["Kham-Tibetisch","Khams Tibetan"],
    "KHM": ["Khmu"],
    "KIS": ["Kisili"],
    "KNG": ["Kangri","Kangri","xnr"],
    "KNK": ["Kinyarwanda und Kirundi","Kinyarwanda and Kirundi"],
    "KNU": ["Kanuri","Kanuri","kau"],
    "KOH": ["Koho"],
    "KOK": ["Kokang-Shan"],
    "KON": ["Konkani","Konkani","kok"],
    "KOR": ["Kurumba-Kannada"],
    "KOY": ["Koya"],
    "KPK": ["Karakalpakisch","Kara-Kalpak","kaa"],
    "KS": ["Kaschmiri","Kashmiri","kas"],
    "KT": ["Kituba"],
    "KU": ["Kurdisch","Kurdish","ku"],
    "KUI": ["Kui"],
    "KUN": ["Kunama"],
    "KUR": ["Kurukh"],
    "KWA": ["Kwanyama","Kuanyama","kua"],
    "KYH": ["Kayah"],
    "KZ": ["Kasachisch","Kazakh","kaz"],
    "L": ["Latein","Latin","lat"],
    "LAH": ["Lahu"],
    "LAO": ["Laotisch","Lao","lao"],
    "LB": ["Lun Bawang"],
    "LIN": ["Lingala","Lingala","lin"],
    "LIS": ["Lisu"],
    "LO": ["Lomwe"],
    "LOK": ["Lokpa"],
    "LTO": ["Ostkirchliche Liturgie","Eastern liturgy"],
    "M": ["Mandarin-Chinesisch","Mandarin Chinese"],
    "MAD": ["Maduresisch","Madurese","mad"],
    "MAL": ["Malayalam","Malayalam","mal"],
    "MAN": ["Mandenkan"],
    "MAR": ["Marathi","Marathi","mar"],
    "MEI": ["Meitei"],
    "MGO": ["Malango"],
    "MIE": ["Iu Mien"],
    "MKB": ["Minangkabau","Minangkabau","min"],
    "MKS": ["Makassarisch","Makasar","mak"],
    "MKU": ["Makua","Makhuwa","vmw"],
    "ML": ["Malaiisch","Malay","zsm"],
    "MNA": ["Mina"],
    "MO": ["Mongolisch","Mongolian","khk"],
    "MON": ["Mon"],
    "MSY": ["Malagasy","Malagasy","mlg"],
    "MW": ["Marwari","Marwari","mwr"],
    "MX": ["Macuxi"],
    "NE": ["Nepalesisch","Nepali","npi"],
    "NIG": ["Nigerianisches Pidgin","Nigerian Pidgin","pcm"],
    "NJ": ["Ngaju Dayak"],
    "NL": ["Niederländisch","Dutch","nld"],
    "NLA": ["Matu-Chin"],
    "NO": ["Norwegisch","Norwegian","nor"],
    "NU": ["Nuer","Nuer","nus"],
    "OO": ["Oromo","Oromo","orm"],
    "OR": ["Oriya","Odia","ory"],
    "P": ["Portugiesisch","Portuguese","por"],
    "PAL": ["Pale-Palaung"],
    "PJ": ["Panjabi","Punjabi","pa"],
    "PO": ["Polnisch","Polish","pol"],
    "POR": ["Po"],
    "PS": ["Paschtu","Pashto","ps"],
    "Q": ["Quechua","Quechua","que"],
    "R": ["Russisch","Russian","rus"],
    "RAD": ["Rade"],
    "RAK": ["Arakanesisch","Rakhine"],
    "RO": ["Rumänisch","Romanian","ron"],
    "ROH": ["Rohingyalisch","Rohingya","rhg"],
    "RU": ["Russinisch","Rusyn","rue"],
    "RUM": ["Rumai-Palaung"],
    "RWG": ["Rawang"],
    "Ros": ["Rosenkranz","Rosary"],
    "S": ["Spanisch","Spanish","spa"],
    "SAS": ["Sasak","Sasak","sas"],
    "SD": ["Sindhi","Sindhi","snd"],
    "SEF": ["Judenspanisch (Ladino)","Judeo-Spanish (Ladino)"],
    "SFO": ["Sénoufo-Syenara"],
    "SGA": ["Tsonga","Tsonga","tso"],
    "SHA": ["Schan","Shan","shn"],
    "SHC": ["Sharchogpa"],
    "SHO": ["Shona","Shona","sna"],
    "SHT": ["Khamti-Shan"],
    "SI": ["Singhalesisch","Sinhala","sin"],
    "SID": ["Sidamo","Sidamo","sid"],
    "SIR": ["Saraiki"],
    "SK": ["Slowakisch","Slovak","slk"],
    "SLT": ["Silte"],
    "SNT": ["Santali","Santali","sat"],
    "SO": ["Somali","Somali","som"],
    "SR": ["Serbisch","Serbian","srp"],
    "SRA": ["Sora"],
    "SUA": ["Shuar"],
    "SUD": ["Sudanesisches Arabisch","Sudanese Arabic"],
    "SUN": ["Sundanesisch","Sundanese","sun"],
    "SV": ["Slowenisch","Slovenian","slv"],
    "SWA": ["Suaheli","Swahili","sw"],
    "SWE": ["Schwedisch","Swedish","swe"],
    "T": ["Thailändisch","Thai","tha"],
    "TAG": ["Tagalog"],
    "TAL": ["Talisch","Talysh","tly"],
    "TAM": ["Tamil","Tamil","tam"],
    "TB": ["Tibetisch","Tibetan","bod"],
    "TEL": ["Telugu","Telugu","tel"],
    "TGR": ["Tigre","Tigre","tig"],
    "TIG": ["Tigrinya","Tigrinya","tir"],
    "TJ": ["Tadschikisch","Tajik","tgk"],
    "TK": ["Turkmenisch","Turkmen","tuk"],
    "TL": ["Tai Lü"],
    "TMJ": ["Tamajeq"],
    "TN": ["Tai Nüa"],
    "TT": ["Tatarisch","Tatar","tat"],
    "TU": ["Türkisch","Turkish","tur"],
    "TUL": ["Tulu","Tulu","tcy"],
    "TUR": ["Turkana"],
    "TWI": ["Twi"],
    "Tig": ["Tigre"],
    "UD": ["Udmurtisch","Udmurt","udm"],
    "UI": ["Uigurisch","Uyghur","uig"],
    "UK": ["Ukrainisch","Ukrainian","ukr"],
    "UM": ["Umbundu","Umbundu","umb"],
    "UR": ["Urdu","Urdu","urd"],
    "UZ": ["Usbekisch","Uzbek","uzn"],
    "VN": ["Vietnamesisch","Vietnamese","vie"],
    "WA": ["Wa"],
    "WAO": ["Waorani"],
    "YAO": ["Yao","Yao","yao"],
    "YI": ["Yi","Sichuan Yi","iii"],
    "YO": ["Yoruba","Yoruba","yor"],
    "YUN": ["Sprachen Yunnans","Languages of Yunnan"],
    "Z": ["Zulu","Zulu","zul"],
    "ZA": ["Zarma","Zarma","dje"]
};

// Ziele aus D.II und D.III. Ein Land im Zielfeld kann einen anderen Code
// als die gleichlautende Sprachkennung haben (z.B. E = Spanien bzw. Englisch).
const regions = {
    AFG:'AF', AGL:'AO', ARG:'AR', AUS:'AU', B:'BR', BER:'BM', BGD:'BD', BLR:'BY', BOL:'BO', BTN:'BT', BUL:'BG',
    CHL:'CL', CHN:'CN', CLM:'CO', CLN:'LK', COD:'CD', CUB:'CU', E:'ES', EGY:'EG', ETH:'ET', FIN:'FI', HNG:'HU',
    HOL:'NL', IND:'IN', INS:'ID', IRL:'IE', IRN:'IR', J:'JP', KOR:'KR', KRE:'KP', MDG:'MG', MLA:'MY', MNG:'MN',
    MOZ:'MZ', MYA:'MM', NIG:'NG', NPL:'NP', NZL:'NZ', PAK:'PK', PHL:'PH', PRU:'PE', ROU:'RO', RUS:'RU', SDN:'SD',
    SEY:'SC', SLM:'SB', SSD:'SS', TUN:'TN', TWN:'TW', UKR:'UA', USA:'US', VEN:'VE', VUT:'VU',
    D:'DE', G:'GB', F:'FR', I:'IT', AUT:'AT', SUI:'CH', POR:'PT', CAN:'CA', POL:'PL',
    AFS:'ZA', ALG:'DZ', BEL:'BE', BHR:'BH', CNR:'IC', COG:'CG', CTI:'CI', CVA:'VA', CYM:'KY', CZE:'CZ',
    DNK:'DK', EQA:'EC', FJI:'FJ', GRC:'GR', GUM:'GU', HKG:'HK', ISL:'IS', ISR:'IL', KEN:'KE', KGZ:'KG',
    KWT:'KW', LBR:'LR', MEX:'MX', MLI:'ML', MRT:'MQ', NCG:'NI', NOR:'NO', OCE:'PF', PNR:'PA', PTR:'PR',
    S:'SE', SEN:'SN', SNG:'SG', SOM:'SO', SVK:'SK', SWZ:'SZ', TCD:'TD', THA:'TH', TRD:'TT', TUR:'TR',
    UZB:'UZ', VTN:'VN', UAE:'AE', OMA:'OM', ARM:'AM', LUX:'LU', TJK:'TJ', BOT:'BW',
    Glo:'001', Af:'002', Am:'019', As:'142', Eu:'150', Oc:'009', CAm:'013', NAm:'003', SAm:'005', LAm:'419',
    EAf:'014', NAf:'015', SAf:'018', CAf:'017', WAf:'011', Car:'029', CAs:'143', SAs:'034', SEA:'035',
    EEu:'151', WEu:'155', NEu:'154', SEu:'039'
};
const areas = {
    ALS:['Alaska','Alaska'], AZR:['Azoren','Azores'], HWA:['Hawaii','Hawaii'],
    CLA:['Geheimsender','Clandestine station'], XUU:['Unbekannt','Unknown'],
    COD:['Demokratische Republik Kongo','Democratic Republic of the Congo'],
    Eu:['Europa','Europe'], Am:['Amerika','Americas'], LAm:['Lateinamerika','Latin America'], Car:['Karibik','Caribbean'],
    SAf:['Südliches Afrika','Southern Africa'], CAf:['Zentralafrika','Central Africa'], Cau:['Kaukasus','Caucasus'],
    CEu:['Mitteleuropa','Central Europe'], SEE:['Südosteuropa','Southeastern Europe'], FE:['Fernost','Far East'],
    ME:['Naher Osten','Middle East'], CIS:['Gemeinschaft Unabhängiger Staaten','Commonwealth of Independent States'],
    NAs:['Nordasien','Northern Asia'], NAO:['Nordatlantik','North Atlantic'], SAO:['Südatlantik','South Atlantic'],
    CNA:['Zentrales Nordamerika','Central North America'], ENA:['Östliches Nordamerika','Eastern North America'],
    WNA:['Westliches Nordamerika','Western North America'], WNW:['Westnordwest','West-northwest'],
    In:['Indischer Subkontinent','Indian subcontinent'], NIn:['Nördlicher indischer Subkontinent','Northern Indian subcontinent'],
    SIn:['Südlicher indischer Subkontinent','Southern Indian subcontinent'], Sib:['Sibirien','Siberia'],
    EOc:['Östliches Ozeanien','Eastern Oceania'], WOc:['Westliches Ozeanien','Western Oceania'],
    NOc:['Nördliches Ozeanien','Northern Oceania'], SOc:['Südliches Ozeanien','Southern Oceania'],
    Tas:['Tasmanien','Tasmania'], Tib:['Tibet','Tibet'], WIO:['Westlicher Indischer Ozean','Western Indian Ocean']
};

// Ergaenzungen fuer Bezeichnungen ohne eigenes Gebiet oder Sprache in Intl.DisplayNames.
const extraIndex = ['fr', 'it', 'es', 'nl', 'pl', 'pt'].indexOf(language);
const extraAreas = {
    ALS:['Alaska','Alaska','Alaska','Alaska','Alaska','Alasca'],
    AZR:['Açores','Azzorre','Azores','Azoren','Azory','Açores'],
    HWA:['Hawaï','Hawaii','Hawái','Hawaï','Hawaje','Havai'],
    CLA:['Station clandestine','Emittente clandestina','Emisora clandestina','Clandestiene zender','Radiostacja tajna','Estação clandestina'],
    XUU:['Inconnu','Sconosciuto','Desconocido','Onbekend','Nieznany','Desconhecido'],
    Cau:['Caucase','Caucaso','Cáucaso','Kaukasus','Kaukaz','Cáucaso'],
    CEu:['Europe centrale','Europa centrale','Europa central','Centraal-Europa','Europa Środkowa','Europa Central'],
    SEE:['Europe du Sud-Est','Europa sudorientale','Europa sudoriental','Zuidoost-Europa','Europa Południowo-Wschodnia','Sudeste Europeu'],
    FE:['Extrême-Orient','Estremo Oriente','Extremo Oriente','Verre Oosten','Daleki Wschód','Extremo Oriente'],
    ME:['Moyen-Orient','Medio Oriente','Oriente Medio','Midden-Oosten','Bliski Wschód','Médio Oriente'],
    CIS:['Communauté des États indépendants','Comunità degli Stati Indipendenti','Comunidad de Estados Independientes','Gemenebest van Onafhankelijke Staten','Wspólnota Niepodległych Państw','Comunidade de Estados Independentes'],
    NAs:['Asie du Nord','Asia settentrionale','Asia del Norte','Noord-Azië','Azja Północna','Norte da Ásia'],
    NAO:['Atlantique Nord','Atlantico settentrionale','Atlántico Norte','Noord-Atlantische Oceaan','Północny Atlantyk','Atlântico Norte'],
    SAO:['Atlantique Sud','Atlantico meridionale','Atlántico Sur','Zuid-Atlantische Oceaan','Południowy Atlantyk','Atlântico Sul'],
    CNA:['Centre de l’Amérique du Nord','Centro del Nordamerica','Centro de Norteamérica','Centraal Noord-Amerika','Środkowa część Ameryki Północnej','Centro da América do Norte'],
    ENA:['Est de l’Amérique du Nord','Nordamerica orientale','Este de Norteamérica','Oostelijk Noord-Amerika','Wschodnia część Ameryki Północnej','Leste da América do Norte'],
    WNA:['Ouest de l’Amérique du Nord','Nordamerica occidentale','Oeste de Norteamérica','Westelijk Noord-Amerika','Zachodnia część Ameryki Północnej','Oeste da América do Norte'],
    WNW:['Ouest-nord-ouest','Ovest-nord-ovest','Oeste-noroeste','Westnoordwest','Zachód-północny zachód','Oeste-noroeste'],
    NIn:['Nord du sous-continent indien','Nord del subcontinente indiano','Norte del subcontinente indio','Noordelijk Indisch subcontinent','Północ subkontynentu indyjskiego','Norte do subcontinente indiano'],
    SIn:['Sud du sous-continent indien','Sud del subcontinente indiano','Sur del subcontinente indio','Zuidelijk Indisch subcontinent','Południe subkontynentu indyjskiego','Sul do subcontinente indiano'],
    Sib:['Sibérie','Siberia','Siberia','Siberië','Syberia','Sibéria'],
    EOc:['Océanie orientale','Oceania orientale','Oceanía oriental','Oostelijk Oceanië','Oceania Wschodnia','Oceânia Oriental'],
    WOc:['Océanie occidentale','Oceania occidentale','Oceanía occidental','Westelijk Oceanië','Oceania Zachodnia','Oceânia Ocidental'],
    NOc:['Océanie du Nord','Oceania settentrionale','Norte de Oceanía','Noordelijk Oceanië','Oceania Północna','Norte da Oceânia'],
    SOc:['Océanie du Sud','Oceania meridionale','Sur de Oceanía','Zuidelijk Oceanië','Oceania Południowa','Sul da Oceânia'],
    Tas:['Tasmanie','Tasmania','Tasmania','Tasmanië','Tasmania','Tasmânia'],
    Tib:['Tibet','Tibet','Tíbet','Tibet','Tybet','Tibete']
};
const extraLanguages = {
    M:['chinois mandarin','cinese mandarino','chino mandarín','Mandarijn-Chinees','chiński mandaryński','chinês mandarim'],
    '-CW':['Télégraphie Morse','Telegrafia Morse','Telegrafía Morse','Morsetelegrafie','Telegrafia Morse’a','Telegrafia Morse'],
    '-HF':['Liaison de données aéronautiques (HFDL)','Dati aeronautici (HFDL)','Datos aeronáuticos (HFDL)','Luchtvaartdata (HFDL)','Dane lotnicze (HFDL)','Dados aeronáuticos (HFDL)'],
    '-MX':['Musique','Musica','Música','Muziek','Muzyka','Música'],
    '-TS':['Signaux horaires','Segnali orari','Señales horarias','Tijdsignalen','Sygnały czasu','Sinais horários'],
    '-TY':['Radiotélétype et données','Radiotelescrivente e dati','Radioteletipo y datos','Radiotelex en data','Dalekopis radiowy i dane','Radioteletipo e dados']
};

const names = new Intl.DisplayNames(language, { type: 'language', fallback: 'none' });
const regionNames = new Intl.DisplayNames(language, { type: 'region', fallback: 'none' });
const englishRegions = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const languageCache = new Map(), targetCache = new Map();
const empty = { label: '', aliases: '' };

function decode(raw, cache, dictionary, resolve) {
    if (!raw) return empty;
    if (!cache.has(raw)) {
        const labels = new Set(), aliases = new Set();
        for (const code of raw.split(',').map(s => s.trim()).filter(Boolean)) {
            const entry = Object.hasOwn(dictionary, code) ? dictionary[code] : [];
            const [label, ...other] = resolve(code, ...entry);
            labels.add(label || code);
            for (const name of other) if (name && name !== label) aliases.add(name);
        }
        cache.set(raw, { label: [...labels].join(', '), aliases: [...aliases].join(' ') });
    }
    return cache.get(raw);
}

export function eibiLanguage(raw) {
    return decode(raw, languageCache, languages, (code, de, en, iso) => {
        const other = extraLanguages[code]?.[extraIndex] || (iso && extraIndex >= 0 && names.of(iso));
        return [other || (language === 'de' ? de : en || de), de, en];
    });
}

// Zusammengesetzte Zielregionen in der deutschen Anzeige gliedern.
// Die bisherige Schreibweise bleibt als Suchbegriff erhalten.
const germanTargets = {
    NEu:'Nord-Europa', SEu:'Süd-Europa', WEu:'West-Europa', EEu:'Ost-Europa', CEu:'Mittel-Europa', SEE:'Südost-Europa',
    NAm:'Nord-Amerika', SAm:'Süd-Amerika', CAm:'Mittel-Amerika', LAm:'Latein-Amerika',
    WNA:'Westliches Nord-Amerika', ENA:'Östliches Nord-Amerika', CNA:'Zentrales Nord-Amerika',
    NAf:'Nord-Afrika', SAf:'Süd-Afrika', EAf:'Ost-Afrika', WAf:'West-Afrika', CAf:'Zentral-Afrika',
    NAs:'Nord-Asien', SAs:'Süd-Asien', CAs:'Zentral-Asien', SEA:'Südost-Asien',
    NOc:'Nord-Ozeanien', SOc:'Süd-Ozeanien', EOc:'Ost-Ozeanien', WOc:'West-Ozeanien',
    NAO:'Nord-Atlantik', SAO:'Süd-Atlantik'
};

// ITU-Kuerzel der Sender aufloesen, ohne Zielgebiete als Laender zu behandeln.
export function stationCountry(code) {
    if (code==='ATA') return 'AQ';
    if (/^[A-Z]{2}$/.test(code)) return code;
    const iso = Object.hasOwn(regions,code) && regions[code];
    return typeof iso === 'string' && iso.length === 2 ? iso : null;
}

export function eibiTarget(raw) {
    return decode(raw, targetCache, areas, (code, de, en) => {
        const id = Object.hasOwn(regions, code) && regions[code];
        const local = extraAreas[code]?.[extraIndex] || (id && regionNames.of(id));
        const english = en || (id && englishRegions.of(id));
        if (language === 'de' && Object.hasOwn(germanTargets, code)) {
            const label = germanTargets[code];
            return [label, de || local, label.replaceAll('-', ''), english];
        }
        return [(language === 'de' && de) || (language === 'en' && en) || local || english, english];
    });
}

// Auch bereits zusammengesetzte Zielgebiete aus geladenen Listen aufloesen.
export function targetLabel(value) {
    return typeof value === 'string' ? value.replace(/\bEu\b/g, () => eibiTarget('Eu').label) : value;
}
