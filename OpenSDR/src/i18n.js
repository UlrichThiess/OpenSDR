import { french, italian } from './translations.js';
// Die erste unterstuetzte Browsersprache gilt. Andere Sprachen fallen auf Englisch zurueck.
export function browserLanguage(languages = []) {
    for (const language of languages) {
        const base = String(language).toLowerCase().split(/[-_]/)[0];
        if (['de', 'en', 'fr', 'it'].includes(base)) return base;
    }
    return 'en';
}
export const language = browserLanguage(typeof window === 'undefined' ? ['de'] : navigator.languages?.length ? navigator.languages : [navigator.language]);
export const locale = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', it: 'it-IT' }[language];
export const groupSeparator = new Intl.NumberFormat(locale).formatToParts(1000000).find(part => part.type === 'group')?.value || ',';
export const english = {
    "Diagrammeinstellungen": "Chart settings",
    "HF-Zoom": "RF zoom",
    "Audio-Zoom": "Audio zoom",
    "Zoom": "Zoom",
    "Eigener Ausschnitt": "Custom range",
    "Rechtsklick oder Umschalt+F10: Diagrammeinstellungen": "Right-click or Shift+F10: chart settings",
    "Geschwindigkeit, Glättung und Spitzenwerte gelten für HF und Audio.": "Speed, smoothing and peak hold apply to RF and audio.",
    "Der RDS-Verlauf kann in diesem Browser nicht dauerhaft gespeichert werden.": "RDS history cannot be saved permanently in this browser.",
    "Aktueller Radiotext": "Current radio text",
    "Titel / Interpret": "Title / Artist",
    "Wetter": "Weather",
    "Verkehrsmeldungen": "Traffic reports",
    "RT+-Bereiche füllen sich, wenn der Sender passende Kennungen mitsendet.": "RT+ sections fill when the station broadcasts the corresponding tags.",

    "Unendlich": "Infinite",
    "Abklingzeit der Spitzenwerte": "Peak decay time",
    "Zeitraum, in dem die Spitzenlinie zur aktuellen Kurve zurücksinkt": "Time for the peak trace to fall back to the current trace",
    "10 Sek.": "10 sec",
    "20 Sek.": "20 sec",
    "30 Sek.": "30 sec",
    "Radiotext-Verlauf": "Radio text history",
    "Version prüfen": "Check for updates",
    "Nach veröffentlichten Versionen suchen": "Check published releases",
    "Version prüfen: {0}": "Check for updates: {0}",
    "Prüfe …": "Checking …",
    "Aktuell": "Up to date",
    "Erneut prüfen": "Check again",
    "Neuer als Release": "Ahead of release",
    "Noch kein Release": "No release yet",
    "Prüfung nicht möglich": "Check unavailable",
    "Version {0} verfügbar": "Version {0} available",
    "Suchen": "Search",
    "Frequenz": "Frequency",
    "Programm-ID": "Service ID",
    "Meldung schließen": "Dismiss message",
    "Keine Kanäle gefunden": "No channels found",
    "Gefundene Kanäle: {0}": "Channels found: {0}",
    "Suche {0} · {1}/{2} · {3} gefunden": "Scanning {0} · {1}/{2} · {3} found",
    "DAB-Suche fehlgeschlagen: {0}": "DAB scan failed: {0}",
    "DAB-Suche abgeschlossen. Gefundene Kanäle: {0}.": "DAB scan complete. Channels found: {0}.",
    "DAB-Suche abgebrochen. Die bisherige Kanalliste bleibt erhalten.": "DAB scan cancelled. The previous channel list is retained.",

    "Kanal": "Channel",
    "DAB und DAB+": "DAB and DAB+",
    "LIVE · DAB / DAB+": "LIVE · DAB / DAB+",
    "Programme des empfangenen Senderpakets": "Programmes in the received ensemble",
    "{0} DAB-Programme": "{0} DAB programmes",
    "Warte auf DAB-Senderpaket …": "Waiting for DAB ensemble …",
    "Kanal wählen und DAB-Empfang starten.": "Select a channel and start DAB reception.",

    "DAB-Kanal": "DAB channel",
    "DAB-Programme": "DAB programmes",
    "Betriebsart DAB/DAB+ wählen.": "Select DAB/DAB+ mode.",
    "Empfang starten und DAB-Kanal wählen.": "Start reception and select a DAB channel.",
    "Suche DAB-Signal …": "Searching for DAB signal …",
    "DAB-Fehler: {0}": "DAB error: {0}",
    "{0} / {1} gültige FIC-Blöcke · {2} Audioframes": "{0} / {1} valid FIC blocks · {2} audio frames",
    "Digitalempfang aktiv": "Digital reception active",
    "Synchronisiert · warte auf Audio …": "Synchronized · waiting for audio …",
    "Simuliertes DAB-Senderpaket auf Kanal 5C. Es wird kein Funksignal empfangen.": "Simulated DAB ensemble on channel 5C. No radio signal is being received.",
    "Lizenzen · GPLv3+": "Licenses · GPLv3+",
    "Quellcode": "Source code",

    "1,25 m · Sonderbereich": "1.25 m · Special allocation",
    "11 m · Sonderbereich": "11 m · Special allocation",
    "Besondere Nutzungsbedingungen": "Special operating conditions",

    "Alles zurücksetzen": "Reset everything",
    "Alle Einstellungen, das Layout, die Favoriten und die RDS-Verläufe zurücksetzen?": "Reset all settings, the layout, favourites and RDS histories?",
    "Zurücksetzen konnte nicht gespeichert werden. Die bisherigen Einstellungen bleiben erhalten.": "The reset could not be saved. Your previous settings are preserved.",

    'Audio-Frequenzskala': 'Audio frequency scale', 'Untere Audiofrequenz': 'Lower audio frequency', 'Obere Audiofrequenz': 'Upper audio frequency',
    'Audio-Frequenzbereich verschieben': 'Move the audio frequency range', '{0} bis {1} Hz': '{0} to {1} Hz',
    'Links: untere Frequenz ziehen · rechts: obere Frequenz · Mitte: beide · Doppelklick: 50 Hz–20 kHz': 'Left: drag lower frequency · right: upper frequency · middle: both · Double-click: 50 Hz–20 kHz',
    'Spektrum-Pegelskala': 'Spectrum level scale', 'Audio-Pegelskala': 'Audio level scale',
    'Oberer Pegelgrenzwert': 'Upper level limit', 'Unterer Pegelgrenzwert': 'Lower level limit',
    'Pegelskala gemeinsam verschieben': 'Move the whole level scale', '{0} bis {1} dB': '{0} to {1} dB',
    'Oben: oberen Grenzwert ziehen · unten: unteren Grenzwert · Mitte: beide · Doppelklick: zurücksetzen': 'Top: drag upper limit · bottom: lower limit · middle: both · Double-click: reset',
    'Höhenverhältnis Spektrum und Wasserfall': 'Spectrum and waterfall height ratio',
    'Verhältnis ziehen · ↑/↓: ändern · Doppelklick: 50:50': 'Drag to resize · ↑/↓: adjust · Double-click: 50:50',
    '{0} % Spektrum · {1} % Wasserfall': '{0} % spectrum · {1} % waterfall',
    'Spitzenwerte': 'Peak hold', 'Audio-Pegelversatz in dB': 'Audio level offset in dB',
    'Audiowasserfall': 'Audio waterfall', 'Audiowasserfallkontrast am Farbband': 'Audio waterfall contrast on the colour scale',
    'Name': 'Name', 'Band': 'Band', 'Region 1/3': 'Region 1/3',
    'Audiopegel': 'Audio level', 'Audiospektrum': 'Audio spectrum',
    'Pegelanzeige: Zeiger. Klicken für Balken.': 'Level meter: needle. Click for bar.',
    'Pegelanzeige: Balken. Klicken für Zeiger.': 'Level meter: bar. Click for needle.',
    'Audiospektrum: Maximum bei {0} Hz': 'Audio spectrum: peak at {0} Hz',
    'Einstellungen': 'Settings', 'Sichern…': 'Save…', 'Laden…': 'Load…',
    'Einstellungsdatei laden': 'Load settings file',
    'Die Sicherungsdatei ist zu groß (maximal 1 MB).': 'The backup file is too large (maximum 1 MB).',
    'Die Datei enthält kein gültiges JSON.': 'The file does not contain valid JSON.',
    'Diese Datei ist keine OpenSDR-Einstellungssicherung.': 'This file is not a OpenSDR settings backup.',
    'Diese Version der Sicherungsdatei wird nicht unterstützt.': 'This backup file version is not supported.',
    'Die Sicherungsdatei enthält ungültige Parameter.': 'The backup file contains invalid parameters.',
    'Keine Änderungen: Fehlende oder unbekannte Parameter bleiben unverändert.': 'No changes: missing or unknown parameters are left unchanged.',
    'Die Einstellungen konnten nicht lokal gespeichert werden. Laden wurde abgebrochen.': 'Settings could not be saved locally. Loading was cancelled.',
    'Die Sicherung wurde zum Herunterladen bereitgestellt.': 'The backup is ready to download.',
    'Die Einstellungen konnten nicht als Datei gesichert werden.': 'Settings could not be saved to a file.',
    'Die Sicherungsdatei konnte nicht gelesen werden.': 'The backup file could not be read.',
    ' · Teil {0}': ' · Segment {0}', 'Landesabhängige Teilbereiche': 'Country-specific subranges', 'Kanalmitten 1–40 · auch AM/SSB': 'Channel centres 1–40 · also AM/SSB',
    '1,25 m · Daten': '1.25 m · Data', '1,25 m': '1.25 m', '60 m · USB-Kanal': '60 m · USB channel', '1,2 cm': '1.2 cm', '2,5 mm': '2.5 mm', '1,2 mm': '1.2 mm',
    '8 m · BOS': '8 m · Emergency services', '4 m · BOS': '4 m · Emergency services', '70 cm · BOS': '70 cm · Emergency services',
    'OpenSDR – ein lokaler RTL-SDR-Empfänger im Browser mit Spektrum und Wasserfall.': 'OpenSDR – a local RTL-SDR receiver in your browser with spectrum and waterfall.',
    'OpenSDR · RTL-Empfänger': 'OpenSDR · RTL receiver', 'OpenSDR – Radioempfänger': 'OpenSDR – Radio receiver', 'OpenSDR Startseite': 'OpenSDR home',
    'RTL-SDR · lokal im Browser': 'RTL-SDR · locally in your browser', 'Signalquelle': 'Signal source', 'USB-Stick': 'USB receiver', 'Testsignal (ohne Stick)': 'Test signal (no receiver)',
    'Uhrzeiten': 'Clocks', '00:00:00 Lokal': '00:00:00 Local', 'Lokal': 'Local', 'Nicht verbunden': 'Disconnected', 'Empfang starten': 'Start reception', 'Empfang stoppen': 'Stop reception',
    'Abstimmung': 'Tuning', 'EMPFANGSFREQUENZ · Hz': 'RECEIVE FREQUENCY · Hz', 'Frequenzziffern': 'Frequency digits',
    'Rechtsklick oder F2: Frequenz direkt eingeben': 'Right-click or F2: enter frequency directly', 'Frequenz in MHz': 'Frequency in MHz',
    'MHz eingeben · Enter: übernehmen · Escape: abbrechen': 'Enter MHz · Enter: apply · Escape: cancel',
    'BETRIEBSART': 'MODE', 'Betriebsart': 'Mode', 'Spektrum': 'Spectrum', 'Wasserfall': 'Waterfall',
    'Mausrad oder +/− im Diagramm: Zoom · Pos1: 1×': 'Mouse wheel or +/− in chart: zoom · Home: 1×',
    'WARTET AUF EMPFANG': 'WAITING FOR RECEPTION', 'TESTSIGNAL · SIMULIERT': 'TEST SIGNAL · SIMULATED', 'LIVE-SIGNAL': 'LIVE SIGNAL', 'VERBINDET …': 'CONNECTING …',
    'Relativer FFT-Pegel; keine kalibrierte dBm-Messung': 'Relative FFT level; not a calibrated dBm measurement', 'Pegel dB': 'Level dB', 'Pegel': 'Level',
    'Pegelversatz in dB': 'Level offset in dB', 'Pegel verschieben: nach oben/unten ziehen · Doppelklick: zurücksetzen': 'Level offset: drag up/down · Double-click: reset',
    'Frequenzspektrum mit Signalstärke rechts': 'Frequency spectrum with signal level on the right', 'Frequenzskala in MHz': 'Frequency scale in MHz',
    'Glättung': 'Smoothing', 'Spektrumglättung': 'Spectrum smoothing', 'Schnell': 'Fast', 'Normal': 'Normal', 'Langsam': 'Slow', 'Sehr langsam': 'Very slow',
    'stark': 'strong', 'schwach': 'weak', 'Wasserfallkontrast am Farbband': 'Waterfall contrast on the colour scale',
    'Kontrast: Farbband nach oben/unten ziehen · ↑/↓: fein einstellen · Doppelklick: 100 %': 'Contrast: drag colour scale up/down · ↑/↓: fine adjustment · Double-click: 100 %',
    'Kontrast': 'Contrast', 'Wasserfalldiagramm': 'Waterfall chart', 'Geschwindigkeit': 'Speed', 'Wasserfallgeschwindigkeit': 'Waterfall speed',
    'Empfangseinstellungen': 'Receiver settings', 'Empfänger': 'Receiver', 'HF-Verstärkung': 'RF gain', 'Automatisch': 'Automatic', 'Automatische HF-Verstärkung': 'Automatic RF gain',
    'Manuelle Verstärkung': 'Manual gain', 'Filterbreite': 'Filter bandwidth', 'Abtastrate': 'Sample rate', 'Kurzwelle / Direct Sampling': 'Shortwave / Direct sampling',
    'Aus': 'Off', 'Q-Kanal': 'Q channel', 'I-Kanal': 'I channel', 'Frequenzkorrektur': 'Frequency correction', 'UKW-Stereo': 'FM stereo', 'Nur im WFM-Modus': 'WFM mode only',
    'Antennenspeisung, falls vom Stick unterstützt': 'Antenna power, if supported by the receiver', 'Rauschsperre': 'Squelch', 'NFM, AM und SSB · 0: aus': 'NFM, AM and SSB · 0: off',
    'UKW-Deemphasis': 'FM deemphasis', 'CW-Tonhöhe': 'CW pitch', 'Puffer / Latenz': 'Buffer / Latency',
    'Groß · ca. 100 ms / Block': 'Large · approx. 100 ms / block', 'Normal · ca. 50 ms / Block': 'Normal · approx. 50 ms / block', 'Klein · ca. 25 ms / Block': 'Small · approx. 25 ms / block',
    'Lautstärke': 'Volume', 'Starte WFM-Empfang für eine RDS-Analyse.': 'Start WFM reception to analyse RDS.',
    'SENDERNAME (PS)': 'STATION NAME (PS)', 'PROGRAMM-ID (PI)': 'PROGRAMME ID (PI)', 'RADIOTEXT': 'RADIO TEXT', 'Noch keine IQ-Daten.': 'No IQ data yet.',
    'Bandwahl': 'Bands', 'Bandgruppe': 'Band group', 'Alle Bänder': 'All bands', 'HAM · Amateurfunk': 'HAM · Amateur radio', 'KW-Rundfunk': 'Shortwave broadcast',
    'Rundfunk · LW/MW/UKW/Digital': 'Broadcast · LW/MW/FM/Digital', 'Rundfunk': 'Broadcast', 'BOS': 'Emergency services', 'Flugfunk': 'Airband',
    'See- und Binnenfunk': 'Marine and inland waterways', 'CB · Freenet · PMR': 'Personal radio · CB/PMR', 'Daten · Satelliten · SRD': 'Data · Satellites · SRD',
    'Band suchen …': 'Search bands …', 'Band suchen': 'Search bands', 'ITU-Region': 'ITU region', 'Land': 'Country', 'Regionaler Bandplan': 'Regional band plan',
    'Region 1 · Europa/Afrika': 'Region 1 · Europe/Africa', 'Region 2 · Amerika': 'Region 2 · Americas', 'Region 3 · Asien/Pazifik': 'Region 3 · Asia/Pacific',
    'Favoriten': 'Favourites', 'Aktuelle Frequenz als Favorit speichern': 'Save current frequency as a favourite', 'Favorit speichern': 'Save favourite', 'Favorit bearbeiten': 'Edit favourite',
    'Frequenz (MHz)': 'Frequency (MHz)', 'Speichern': 'Save', 'Abbrechen': 'Cancel', 'Senderverzeichnis': 'Station directory', 'Senderliste': 'Stations',
    'ÖFFENTLICHE DATENBANKEN · EIBI / ONAIR': 'PUBLIC DATABASES · EIBI / ONAIR', 'Sender finden': 'Find stations',
    'Kurzwellen-Sendepläne und deutsche UKW-Beobachtungen': 'Shortwave schedules and German FM observations', 'Sender oder Frequenz suchen': 'Search station or frequency',
    'Sender, Ort, MHz / kHz suchen': 'Search station, location, MHz / kHz', 'Filter · Band und UTC': 'Filters · Band and UTC', 'Alle': 'All', 'EiBi · KW': 'EiBi · SW', 'UKW · DE': 'FM · DE',
    'EiBi-Zeitplan beachten': 'Use EiBi schedule', 'Tag (UTC)': 'Date (UTC)', 'Zeit (UTC)': 'Time (UTC)', 'Empfangsfrequenz suchen': 'Search tuned frequency',
    'Aktuelle UTC-Zeit verwenden': 'Use current UTC time', 'Jetzt': 'Now', 'Lade Senderliste …': 'Loading stations …', 'Die EiBi-Datenbank wird geladen.': 'Loading the EiBi database.',
    'Quelle:': 'Source:', 'UKW-Daten sind örtliche Beobachtungen ohne Zeitplan; Empfang abhängig vom Standort.': 'FM data consists of local observations without schedules; reception depends on location.',
    'OpenSDR · Eigenständige Oberfläche mit': 'OpenSDR · Independent interface using', 'und': 'and', 'Empfang erfolgt lokal im Browser · Kein SDR-Server': 'Reception runs locally in the browser · No SDR server',
    '1,024 MS/s': '1.024 MS/s', '2,048 MS/s': '2.048 MS/s', '2,4 MS/s': '2.4 MS/s',
    'RDS-Synchronisation gefunden · warte auf Sendername.': 'RDS synchronised · waiting for station name.',
    'Bitte eine Frequenz zwischen 0,1 und 1766 MHz eingeben.': 'Enter a frequency between 0.1 and 1766 MHz.', 'Suche RDS-Signal bei 57 kHz …': 'Searching for the 57 kHz RDS signal …',
    'RDS steht nur im WFM-Modus zur Verfügung.': 'RDS is only available in WFM mode.', 'Noch keine gültigen RDS-Gruppen.': 'No valid RDS groups yet.',
    'Warte auf IQ-Daten vom Empfänger.': 'Waiting for IQ data from the receiver.',
    'Noch kein gültiges RDS. Sender exakt abstimmen und Signal/Verstärkung prüfen; nicht jeder Sender sendet RDS.': 'No valid RDS yet. Tune the station accurately and check signal/gain; not every station broadcasts RDS.',
    'Verbindet …': 'Connecting …', 'Empfang gestoppt.': 'Reception stopped.', 'WebUSB benötigt Chrome oder Edge über HTTPS beziehungsweise localhost.': 'WebUSB requires Chrome or Edge over HTTPS or localhost.',
    'Der RTL-SDR-Stick konnte nicht gestartet werden.': 'Could not start the RTL-SDR receiver.', 'Testsignal aktiv': 'Test signal active', 'Empfang aktiv': 'Receiving',
    'Simulierter UKW-Sender auf 99,5 MHz · Testton 440 Hz · RDS TESTFM. Es wird kein Funksignal empfangen.': 'Simulated FM station on 99.5 MHz · 440 Hz tone · RDS TESTFM. No radio signal is being received.',
    'RTL-SDR verbunden. Empfang und Verarbeitung laufen lokal in deinem Browser.': 'RTL-SDR connected. Reception and processing run locally in your browser.',
    'Zeitplan unbekannt': 'Schedule unknown', 'Für Kurzwelle Direct Sampling (Q/I) aktivieren, sofern dein Stick einen HF-Eingang hat.': 'For shortwave, enable Direct Sampling (Q/I) if your receiver has an HF input.',
    'UKW-Beobachtungen ohne Zeitplan': 'FM observations without schedules', 'Alle Sendezeiten': 'All broadcast times', 'Keine passenden Sendungen gefunden.': 'No matching broadcasts found.',
    'Senderliste nicht verfügbar.': 'Station list unavailable.', 'EiBi-Daten konnten nicht geladen werden.': 'Could not load EiBi data.',
    'Kein passendes Band im Empfangsbereich.': 'No matching band within the receiver range.', 'Bitte einen Namen eingeben.': 'Enter a name.',
    'USB-Verbindung unterbrochen': 'USB connection interrupted', 'Verbindung verloren': 'Connection lost', 'Die Einstellungen können in diesem Browser nicht lokal gespeichert werden.': 'Settings cannot be saved locally in this browser.',
    'Für USB-Empfang Chrome/Edge über HTTPS oder localhost öffnen.': 'For USB reception, open Chrome/Edge over HTTPS or localhost.',
    'Oben · volle Breite': 'Top · full width', 'Links · Spalte 1': 'Left · column 1', 'Mitte · Spalten 2–4': 'Centre · columns 2–4', 'Rechts · Spalte 5': 'Right · column 5', 'Unten · volle Breite': 'Bottom · full width',
    'Verschieben abgebrochen.': 'Move cancelled.', 'Layout zurücksetzen': 'Reset layout',
    'Fensterhöhe ziehen · Pfeiltasten: Höhe ändern · Pos1: Standard': 'Drag to resize height · Arrow keys: change height · Home: default',
    'Rechtsklick / F2: bearbeiten · Ziehen: sortieren · außerhalb ablegen: entfernen · Alt + Pfeiltasten: sortieren · Entf: entfernen': 'Right-click / F2: edit · Drag: reorder · Drop outside: remove · Alt + arrow keys: reorder · Delete: remove',
    'Reihenfolge gespeichert.': 'Order saved.', 'Testsignal beendet': 'Test signal stopped',
    'Regional unterschiedlich · FreqV NB 12': 'Varies by country · FreqV footnote 12', 'Tropenzone': 'Tropical zone', '120 m · Tropenband': '120 m · Tropical band', '90 m · Tropenband': '90 m · Tropical band',
    '60 m · unterer Bereich': '60 m · Lower segment', '60 m · oberer Bereich': '60 m · Upper segment', 'Langwelle': 'Longwave', 'Mittelwelle': 'Mediumwave', 'UKW · FM / RDS': 'FM / RDS',
    'Digital · kein DAB-Decoder': 'Digital · no DAB decoder', 'Digital · kein DVB-T2-Decoder': 'Digital · no DVB-T2 decoder',
    'Nur Teilbereiche': 'Partial ranges only', 'Nur Teilbereiche · POCSAG nicht dekodiert': 'Partial ranges only · POCSAG is not decoded',
    'Digitalfunk · Unterband': 'Digital radio · Lower band', 'Digitalfunk · Oberband': 'Digital radio · Upper band', 'Digitalfunk · DMO': 'Digital radio · DMO',
    'TETRA · kein Decoder / keine Entschlüsselung': 'TETRA · no decoder / no decryption', '2 m · BOS / Alarmierung': '2 m · Emergency services / Paging',
    'VOR / ILS · Navigation': 'VOR / ILS · Navigation', 'Kein Navigationsdecoder': 'No navigation decoder', 'VHF-Sprechfunk': 'VHF voice', 'UHF-Flugfunk': 'UHF airband',
    'Frequenzen, keine 8,33-kHz-Kanalnummern': 'Frequencies, not 8.33 kHz channel numbers', 'Militärisch · gemeinsam genutzter Bereich': 'Military · Shared range', 'Digital · kein ADS-B-Decoder': 'Digital · no ADS-B decoder',
    'UKW-See- und Binnenfunk': 'VHF marine and inland waterways', 'Sprechfunk und Datenkanäle': 'Voice and data channels', '161,975 / 162,025 MHz · kein AIS-Decoder': '161.975 / 162.025 MHz · no AIS decoder',
    'Digital · kein NAVTEX-Decoder': 'Digital · no NAVTEX decoder', 'DE: Kanalmitten 1–80 · auch AM/SSB': 'DE: channel centres 1–80 · also AM/SSB', 'Deutschland': 'Germany',
    'Analoge und digitale Kanäle': 'Analogue and digital channels', 'Gemeinsam mit SRD/Amateurfunk': 'Shared with SRD/amateur radio',
    'Wettersatelliten · VHF': 'Weather satellites · VHF', 'Kein Bilddecoder': 'No image decoder', 'Wettersonden': 'Weather sondes', 'Digital · kein Sondendecoder': 'Digital · no sonde decoder',
    'Sensoren / Fernbedienungen · kein Datendecoder': 'Sensors / Remote controls · no data decoder', 'Teilbereiche für verschiedene Anwendungen': 'Subranges for different applications',
    'GNSS · L1/E1-Bereich': 'GNSS · L1/E1 range', 'Satellitennavigation · kein GNSS-Decoder': 'Satellite navigation · no GNSS decoder', 'Wettersatelliten · L-Band': 'Weather satellites · L band', 'Digital · kein Bilddecoder': 'Digital · no image decoder',
    '{0} entfernt.': '{0} removed.', 'Abstimmen fehlgeschlagen: {0}': 'Tuning failed: {0}', '{0} gültige Gruppen · {1} s Empfangsdaten': '{0} valid groups · {1} s of reception data',
    'RDS unterbrochen · letzte gültige Gruppe vor {0} s.': 'RDS interrupted · last valid group {0} s ago.', 'Verbindung fehlgeschlagen: {0}': 'Connection failed: {0}',
    'Ausgewählt: {0}{1}': 'Selected: {0}{1}', ' · {0} (UKW-Beobachtung)': ' · {0} (FM observation)', '{0} auf {1} abstimmen': 'Tune {0} on {1}',
    'EiBi zur gewählten UTC-Zeit{0}': 'EiBi at selected UTC time{0}', ' · UKW ohne Zeitplan': ' · FM without schedules', '{0} Einträge · {1}{2}': '{0} entries · {1}{2}', ' · erste 80 angezeigt': ' · showing first 80',
    'EiBi {0} · OnAir UKW · lokale Kopien': 'EiBi {0} · OnAir FM · local copies', 'Senderliste: {0}': 'Stations: {0}', '{0} dB Pegelversatz': '{0} dB level offset',
    ' · Band breiter als Empfangsausschnitt: zum Erkunden ziehen.': ' · Band exceeds the displayed range: drag to explore.', ' · Nur Spektrum; kein passender Decoder eingebaut.': ' · Spectrum only; no suitable decoder installed.',
    '{0} Prozent Kontrast': '{0} percent contrast', 'Empfangsfehler: {0}': 'Reception error: {0}', 'Einstellungen konnten nicht angewendet werden: {0}': 'Could not apply settings: {0}',
    '{0} einklappen': 'Collapse {0}', '{0} ausklappen': 'Expand {0}', 'Breite des linken Bereichs': 'Left column width', 'Breite des rechten Bereichs': 'Right column width',
    '{0}: Platzhalter': '{0}: placeholder', '{0} hier ablegen': 'Drop {0} here', '{0} wird verschoben. Escape bricht ab.': 'Moving {0}. Escape cancels.',
    'Vorschau: {0}, {1}, Position {2}.': 'Preview: {0}, {1}, position {2}.', '{0} ziehen · Alt + Pfeiltasten: verschieben · Alt + Pos1/Ende: oben/unten': 'Drag {0} · Alt + arrow keys: move · Alt + Home/End: top/bottom',
    '{0} verschieben': 'Move {0}', '{0}: Fensterhöhe': '{0}: panel height', '{0}: zuerst wählen; danach oben +1, unten −1; Pfeiltasten zum Abstimmen': '{0}: select first; then top +1, bottom −1; arrow keys to tune',
    '{0}-Ziffer: {1}': '{0} digit: {1}', 'Empfangsfrequenz {0} Hz': 'Receive frequency {0} Hz'
};
export const dictionaries = { en: english, fr: french, it: italian };
export function translate(key, values = [], selectedLanguage = language) {
    const text = selectedLanguage === 'de' ? key : (dictionaries[selectedLanguage]?.[key] ?? english[key] ?? key);
    return text.replace(/\{(\d+)\}/g, (match, index) => String(values[index] ?? match));
}
export const t = (key) => translate(key);
export function tr(parts, ...values) { return translate(parts.reduce((key, part, index) => key + (index ? `{${index - 1}}` : '') + part, ''), values); }
export function translateDocument(root = document) {
    root.documentElement.lang = language;
    if (language === 'de') return;
    const walker = root.createTreeWalker(root.documentElement, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest('script,style')) continue;
        const key = node.textContent.trim();
        if (Object.hasOwn(english, key)) node.textContent = node.textContent.replace(key, t(key));
    }
    for (const element of root.querySelectorAll('[title],[aria-label],[placeholder],[alt],meta[name=description]')) {
        for (const attribute of ['title', 'aria-label', 'placeholder', 'alt', 'content']) {
            const value = element.getAttribute(attribute);
            if (value && Object.hasOwn(english, value)) element.setAttribute(attribute, t(value));
        }
    }
}
