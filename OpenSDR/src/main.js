import { trackAppWindow } from './usage.js';
import { HfdlActivity } from './hfdl/activity.js';
import HfdlWorker from './hfdl/worker.js?worker&inline';
import { hfdlFrequencies, hfdlRows, withHfdl } from './hfdl/stations.js';
import { initDrm } from './drm/view.js';
import { initDmr } from './dmr/view.js';
import { initAprs } from './aprs/view.js';
import { aprsScheme, aprsChannels } from './aprs/channels.js';
import { stanagRows, withStanag } from './stanag/stations.js';
import { channelScheme } from './channel-span.js';
import { initStanag } from './stanag/view.js';
import { initNavtex } from './navtex/view.js';
import { withNavtex } from './navtex/stations.js';
import { byId, cancelWorkspaceFrame, workspaceFrame, workspaceOn, workspaceVisible } from './workspace.js';
import { isFtMode } from './ft8/modes.js';
import { applyHfcc } from './hfcc.js';
import { initSignalCapture } from './signal-capture.js';
import SignalWorker from './signal-worker.js?worker&inline';
import { initBandMuf } from './muf-ui.js';
import { wireBandPicker } from './band-picker.js';
import { createStationList, favoriteStationName } from './station-list.js';
import { sortStations, markHfdl, stationCells, stationBandName, stationBandHelp, stationCount } from './station-view.js';
import { initKiwiControls } from './kiwi-controls.js';
import { renderKiwiThroughput } from './kiwi-throughput.js';
import { DialPan, initRc28 } from './rc28-controls.js';
import { initKiwiNameDialog } from './kiwi-name-dialog.js';
import { KiwiClient, KiwiStart, KIWI_SPAN, KIWI_MODES } from './kiwi-client.js';
import { initSourceMenu, kiwiSourceName } from './source-menu.js';
import { initKiwiPicker } from './kiwi-picker.js';
import { normalizeKiwiReceivers, fetchKiwiStatus, kiwiStatus } from './kiwi-directory.js';
import { kt } from './kiwi-i18n.js';
import { consoleDiagnostics } from './console-diagnostics.js';
import { wireStationTyping, wireMuteShortcut, wireModeShortcuts, wireRepeaterShortcut, wireSearchEscape } from './ui-shortcuts.js';
import { initBrandLinks } from './brand-links.js';
import { initReceiverHelp } from './receiver-help.js';
import { UsbReceiverProvider } from './usb-source.js';
import { StationProfiles, stationReceiverKey } from './station-profiles.js';
import { ReceiverProfiles } from './receiver-profiles.js';
import { beginFirmwareLoading } from './firmware-overlay.js';
import { RspProvider } from './rsp-source.js';
import { RSP_RATES, RTL_RATES, rspConfig, rspLnaMax } from './rsp-usb.js';
import { t, tr, locale, language, translateDocument } from './i18n.js';
import { Radio } from '@jtarrio/webrtlsdr/radio.js';
import { DirectSampling } from '@jtarrio/webrtlsdr/rtlsdr.js';
import { initRadioDial, loadCountryData } from './radio-dial.js';
import { dialPlan, localStationRows, modeAtFrequency, stationWindow } from './radio-dial-data.js';
import { DabReceiver, DAB_RATE, nearestDabChannel, dabChannels } from './dab.js';
import { initDvb } from './dvb/view.js';
import { DVB_RATE, channels as dvbChannels } from './dvb/channels.js';
import { initDabView } from './dab-view.js';
import { DabScanner } from './dab-scan.js';
import { initNewsTicker } from './news-ticker.js';
import { initMessage } from './message.js';
import { initErrorDialog } from './error-dialog.js';
import { initGraphicsWarning } from './graphics-warning.js';
import { AnalogReceiver, AnalogProcessingSource } from './analog-receiver.js';
import { MonitoredPlayer } from './audio-analysis.js';
import { initAudioView } from './audio-view.js';
import { initAudioFilterView } from './audio-filter-view.js';
import { initAudioFilterFavorites } from './audio-filter-favorites.js';
import { initAudioFilterSplit } from './audio-filter-layout.js';
import { RfLevel, initRfMeter } from './rf-meter.js';
import { initRfSplit } from './rf-layout.js';
import { initPlotMenu, initPlotPreferences } from './plot-menu.js';
import { initSpectrumPerspective } from './spectrum-perspective.js';
import { PerformanceDiagnostics } from './performance-diagnostics.js';
import { APP_VERSION } from './version.js';
import { createRfZoom, resolutionForZoom } from './plot-zoom.js';
import { initRfControls } from './rf-controls.js';
import { initRfPassband } from './rf-passband.js';
import { defaultFilterWidth, filterWidth, selectBandwidth, setAnalogBandwidth, wireCustomWidth } from './bandwidth.js';
import { rfFrequencyBounds, wireRfFrequency } from './rf-frequency.js';
import { WaterfallTimeline, paintWaterfallTimeline } from './waterfall-time.js';
import { WaterfallRow } from './waterfall-row.js';
import { WaterfallMotion, RfWaterfall, peakAtPixel } from './rf-waterfall.js';
import { initPlotCursor } from './plot-cursor.js';
import { wirePointerDrag } from './pointer-drag.js';
import { getMode, modeParameters } from '@jtarrio/signals/demod/modes.js';
import { paintSpectrumTrace } from './spectrum-style.js';
import { SpectrumHistory3D } from './spectrum-3d.js';
import { DcCorrectedSource, CorrectedSpectrum } from './iq-correction.js';
import { CompositeReceiver } from '@jtarrio/signals/radio.js';
import AisWorker from './ais/worker.js?worker&inline';
import { initAis } from './ais/view.js';
import AdsbWorker from './adsb/worker.js?worker&inline';
import { initAdsb } from './adsb/view.js';
import SstvWorker from './sstv/worker.js?worker&inline';
import WfaxWorker from './wfax/worker.js?worker&inline';
import { initCw } from './cw/view.js';
import { initDgnss } from './dgnss/view.js';
import { initDcf77 } from './dcf77/view.js';
import { dcfFrequency } from './dcf77/decoder.js';
import { initSstv } from './sstv/view.js';
import { initWfax } from './wfax/view.js';
import { sstvScheme } from './sstv/channels.js';
import Ft8Worker from './ft8/worker.js?worker&inline';
import { initFt8 } from './ft8/view.js';
import { initRtty } from './rtty-view.js';
import { dwdSignal, rttyTone } from './rtty.js';
import { digitalSources, inStationRange, searchFrequency, stationMode, stationWidth, stationCovers, parseEibi, pirateObservations, parseFm, stationMatches, dabStationRows, matchingStations, mergeStations } from './stations.js';
import { initRdsView } from './rds-view.js';
import { DlsHistory } from './dls.js';
import { TpegTraffic, tpegStatus } from './tpeg-traffic.js';
import { AdMute } from './ad-mute.js';
import { copyText } from './clipboard.js';
import { initCopyFeedback } from './copy-feedback.js';
import { initTrafficFilter } from './traffic-filter.js';
import { DemoSource } from './demo.js';
import { initFavorites, normalizeFavorites, sortFavorites, saveStationFavorite, isFavoriteActive } from './favorites.js';
import { initStationMenu } from './station-menu.js';
import { initFavoriteSortMenu } from './favorite-sort-menu.js';
import { decodesBeforeAudioFilter, initLayout } from './layout.js';
import { initSettingsMenu, storeBackup } from './settings-backup.js';
import { settingsStateKey, hasNewLocalSettings } from './settings-storage.js';
import { initVersionCheck } from './version-view.js';
import { wheelZoomDelta, contrastFromDrag, wireVerticalScale } from './gestures.js';
import { resolveLevelBounds, wireLevelScale } from './level-scale.js';
import { DisplayClock, ScopeLevels, WaterfallClock, frequencyTicks } from './scope.js';
import { waterfallScheme, wireWaterfallPalette } from './waterfall-colors.js';
import { MIN_HZ, MAX_HZ, receiverMaximum, frequencyWarning, initDigits, LatestTuner, panFrequency, pointFrequency } from './frequency.js';
import { withLongwave } from './longwave.js';
import { worldRows, withWfaxSchedules } from './world-stations.js';
import { beaconRows, catalogBands, inAmateurBand, isCatalog } from './amateur.js';
import { createDxFeed } from './dx-cluster.js';
import { bandGroups, bandCenter, bandForStation, matchingBands, bandSettings } from './bands.js';
import { locatorCenter, locatorCountries, locatorRange, normalizeLocator } from './locator.js';
import { regionalStations, toggleRepeater } from './repeaters.js';
import { kiwiCountry } from './kiwi-countries.js';
import { countries, europe, browserCountry } from './band-plans.js';
import { controlDefaults, normalizePreferences, preferencesKey, readLocal, writeLocal } from './preferences.js';

window.OpenSDRStartup?.setDiagnostics(consoleDiagnostics);
const storedPreferences = readLocal(preferencesKey);
const preferences = normalizePreferences(storedPreferences);
let automaticCountries = [browserCountry], stationRange = null;
function dialCountries() {
    if (isKiwi()) {
        const code = kiwiCountry(selectedKiwi()?.gps);
        if (countries[code]) return [code];
    }
    return automaticCountries;
}
// Deutschland hat zusaetzliche Kanalraster. Die Ortsdaten kommen aus allen Treffern.
const bandCountry = () => dialCountries().includes('DE') ? 'DE' : dialCountries()[0];
const bandRegion = () => countries[bandCountry()] || '1';
function updateLocator() {
    const field = $('band-locator');
    const code = normalizeLocator(field.value);
    const matches = locatorCountries(code);
    // Auch ein Feld ohne Landflaeche hat einen gueltigen Mittelpunkt.
    const invalid = !!field.value.trim() && !code;
    field.setAttribute('aria-invalid', String(invalid));
    automaticCountries = matches.length ? matches : [browserCountry];
    const radius = $('band-radius');
    radius.disabled = !code;
    stationRange = locatorRange(code, radius.value);
    $('locator-countries').textContent = invalid ? '?' : matches.join(' · ');
}
const receiverProfiles = new ReceiverProfiles(preferences.receiverProfiles, preferences.controls);
const stationProfiles = new StationProfiles(preferences.stationProfiles);
let preferencesReady = false, dialSave;

const $ = byId;
const modeButtons = document.querySelectorAll('.mode');
const reportError = initErrorDialog({ dialog: $('error-dialog'), text: $('error-text'), close: $('error-close') });
const graphicsWarnings = initGraphicsWarning({ dialog: $('graphics-warning'), text: $('graphics-warning-text'), close: $('graphics-warning-close'), ok: $('graphics-warning-ok') });
const showMessage = initMessage($('message'), $('message-text'), { reportError });
const showCopyFeedback = initCopyFeedback($('copy-feedback'));
let audioFilterFavorites;
const audioPlayer = new MonitoredPlayer(undefined, preferences.audioFilter, () => performanceDiagnostics);
audioPlayer.analysis.setSize(Number(preferences.controls['audio-spectrum-resolution']));
let rc28;
let manualMuted = preferences.muted;
const adMute = new AdMute({ enabled: preferences.adMuteEnabled, onChange: renderMuteState });
const demodulator = new AnalogReceiver(preferences.controls, audioPlayer, {
    accepts: block => state.mode !== 'AIS' && state.mode !== 'ADS-B' && state.mode !== 'DVB' && state.mode !== 'DAB' && block.frequency === state.hz,
    diagnostics: () => performanceDiagnostics
});
let dabView = null, dvb = null;
const dab = new DabReceiver(audioPlayer, updateDab, undefined, undefined, () => performanceDiagnostics);
const spectrum = new CorrectedSpectrum(Number(preferences.controls['spectrum-resolution']));
const rfLevel = new RfLevel();
let trafficFilter;
const newsTicker = initNewsTicker($('news-ticker'), preferences.controls['news-ticker-enabled']);
const radioTextHistory = initRdsView({ current: $('rds-text'), music: $('rds-music'), weather: $('rds-weather'), traffic: $('rds-traffic'), tmc: $('tmc-traffic') }, {
    stationElement: $('station-name'),
    countElements: { rds: $('rds-count'), tmc: $('tmc-count') },
    onRadioText: text => adMute.receive(text),
    onReceptionReset: () => { adMute.reset(); newsTicker.reset(); },
    onNews: (source, text) => newsTicker.add(source, text),
    onMusicCopy: (text, event) => {
        // Klickposition vor dem asynchronen Zugriff sichern; bei Tastatur
        // den Hinweis neben dem fokussierten Titel anzeigen.
        const rect = event.currentTarget.getBoundingClientRect();
        const point = event.detail ? { x: event.clientX, y: event.clientY, follow: event.pointerType !== 'touch' }
            : { x: rect.left, y: rect.bottom, follow: false };
        return copyText(text).then(
            () => showCopyFeedback(t('in die Zwischenablage kopiert'), point),
            () => showCopyFeedback(t('Der Text konnte nicht kopiert werden.'), point, true)
        );
    },
    onTmcService: service => trafficFilter?.setService(service),
    onStorageError: () => showMessage(t('Der RDS-Verlauf kann in diesem Browser nicht dauerhaft gespeichert werden.'), true)
});
const tpegTraffic = new TpegTraffic((rows, service) => radioTextHistory.setTpegTraffic(rows, service));
const dlsHistory = new DlsHistory(radioTextHistory, (name, id) => {
    $('rds-ps').textContent = name || '—'; $('rds-pi').textContent = id;
});
trafficFilter = initTrafficFilter({ region: $('traffic-region') }, preferences.trafficFilter,
    (value, changed) => { radioTextHistory.setTrafficFilter(value); if (changed) persistPreferences(); });
const rds = demodulator.rds;
rds.onData = (data) => {
    $('rds-ps').textContent = data.ps || '—';
    $('rds-pi').textContent = data.pi || '—';
    radioTextHistory.update(data);
};
const currentRspConfig = hz => ({ hardwareBandwidth: state.rf.width(), ...rspConfig(Object.fromEntries(Object.keys(controlDefaults).filter(id => id.startsWith('rsp-')).map(id => [id, typeof controlDefaults[id] === 'boolean' ? $(id).checked : $(id).value])), hz) });
const rspProvider = new RspProvider(currentRspConfig, identity => {
    $('rsp-device-serial').value = identity.serialNumber;
    updateUsbDeviceLabel();
});
rspProvider.beginFirmware = beginFirmwareLoading;
rspProvider.onRecovery = event => {
    if (event.stage === 'disconnect') rspProvider.onThroughput(null);
};
const usbRateFormat = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usbRateText = value => value == null ? '—' : usbRateFormat.format(value / 1e6);
const rspEvents = {
    errors:'USB-Fehler', retries:'Wiederholungen', pauses:'Transferpausen', gaps:'Paketlücken',
    droppedBytes:'Verworfene I/Q-Daten', overflows:'USB-Überläufe', stops:'Stillstände',
    timeouts:'USB-Zeitüberschreitungen', restarts:'Automatische Neustarts'
};
function rspDetails({ counts, maxPauseMs, lastEvent, lastLoss }) {
    if (!counts) return '';
    const counter = key => t(rspEvents[key]) + ' ' + counts[key];
    const timestamp = event => t(rspEvents[event.kind]) + ' · ' + new Date(event.at).toISOString().replace('T', ' ').replace('Z', ' UTC');
    return [
        ['errors', 'retries', 'overflows'].map(counter).join(' · '),
        [counter('pauses'), maxPauseMs && t('Längste Pause') + ' ' + maxPauseMs + ' ms', counter('stops')].filter(Boolean).join(' · '),
        counter('gaps') + ' · ' + counter('droppedBytes') + ' B',
        counter('timeouts') + ' · ' + counter('restarts'),
        lastEvent && timestamp(lastEvent),
        lastLoss && lastLoss !== lastEvent && timestamp(lastLoss)
    ].filter(Boolean).join('\n');
}
rspProvider.onThroughput = measurement => {
    const output = $('rsp-throughput'), meter = $('rsp-throughput-row');
    const warning = !!measurement?.warning;
    const rates = measurement ? usbRateText(measurement.actual) + ' / ' + usbRateText(measurement.expected) + ' MB/s' : '—';
    const details = measurement && rspDetails(measurement);
    const ratio = measurement?.expected > 0 && Number.isFinite(measurement.actual) ? measurement.actual / measurement.expected : null;
    const percent = Math.max(0, Math.min(100, Math.round(100 * ratio)));
    const status = measurement?.status ?? (ratio === null ? 'measuring' : measurement.timeout || ratio < .8 ? 'dropouts'
        : ratio < .95 || warning ? 'uneven' : 'stable');
    const message = !warning ? '' : measurement.timeout || measurement.actual === 0 ? 'USB-Datenstrom unterbrochen'
        : rspEvents[measurement.event?.kind] || 'USB-Durchsatz zu niedrig';
    dvb?.usbThroughput(measurement, rates, message, details);
    if (warning && (!output.classList.contains('warning') || (status === 'dropouts' && meter.dataset.status !== status))) {
        consoleDiagnostics.warn('usb-throughput', message, {
            ...measurement, eventUtc:measurement.event && new Date(measurement.event.at).toISOString()
        });
        showMessage('⚠ RSPduo · ' + t(message));
    }
    output.classList.toggle('warning', warning);
    meter.dataset.status = status;
    meter.style.setProperty('--rate-fill', percent + '%');
    meter.setAttribute('aria-valuenow', String(percent));
    meter.setAttribute('aria-valuetext', [message && t(message), rates].filter(Boolean).join(' · '));
    meter.dataset.helpDetail = measurement ? [rates, details].filter(Boolean).join('\n') : '';
    output.textContent = (warning ? '⚠ ' : '') + (measurement ? usbRateText(measurement.actual) + ' MB/s' : '—');
};
const usbProvider = new UsbReceiverProvider(rspProvider);
let kiwi = null;
let kiwiStartAbort = null;
let kiwiReceivers = preferences.kiwiReceivers;
let kiwiPicker;
let sourceMenu;
const isKiwi = () => $('source').value.startsWith('kiwi:');
function selectedKiwi() {
    const source = $('source').value;
    return kiwiReceivers.find(row => 'kiwi:' + row.url === source);
}

function receiverSource() {
    if (isKiwi()) return 'kiwi';
    return $('source').value === 'demo' ? 'demo' : $('usb-receiver').value === 'sdrplay' ? 'sdrplay' : 'usb';
}

const performanceDiagnostics = new PerformanceDiagnostics({ context: () => ({
    version: APP_VERSION, browser: navigator.userAgent, logicalCpus: navigator.hardwareConcurrency,
    pixelRatio: window.devicePixelRatio, viewport: [window.innerWidth, window.innerHeight],
    source: receiverSource(), mode: state.mode, receiving: state.playing, sampleRate: Number($('sample-rate').value),
    signalView: $('spectrum-view').value, audioView: $('audio-spectrum-view').value,
    signalRenderer: $('spectrum-view').value === '3d' ? spectrumHistory.renderer : 'canvas2d',
    audioRenderer: $('audio-spectrum-view').value === '3d' ? audioView.renderer : 'canvas2d',
    graphicsCapabilities: graphicsWarnings.snapshot(),
    signalFft: spectrum.size, audioFft: audioPlayer.analysis.size, analogProcessing: 'worker', analogPending: demodulator.pending.size, dabPending: dab.pending,
    audio: { state: audioPlayer.player.context?.state ?? 'closed', sampleRate: audioPlayer.player.context?.sampleRate ?? null,
        baseLatencyMs: Number.isFinite(audioPlayer.player.context?.baseLatency) ? audioPlayer.player.context.baseLatency * 1000 : null,
        outputLatencyMs: Number.isFinite(audioPlayer.player.context?.outputLatency) ? audioPlayer.player.context.outputLatency * 1000 : null,
        targetBufferMs: audioPlayer.player.targetBuffer * 1000, volume: audioPlayer.getVolume(), muted: audioPlayer.getMuted(),
        mode: demodulator.getMode(), controls: { ...demodulator.controls }, filter: structuredClone(audioPlayer.filter.config) },
    signalCanvas: [$('spectrum').width, $('spectrum').height], audioCanvas: [$('audio-spectrum').width, $('audio-spectrum').height]
}) });
window.OpenSDRPerformance = Object.freeze({ start: seconds => performanceDiagnostics.start(seconds), stop: () => performanceDiagnostics.stop(),
    get last() { return performanceDiagnostics.last; } });
const radio = new Radio({ get: async () => {
    const source = $('source').value === 'demo' ? new DemoSource(() => state.mode)
        : new DcCorrectedSource(await usbProvider.get(), state.rf.offset, activeMaxHz,
            () => !['DAB','DVB','ADS-B','AIS','WBFM','NBFM','DMR'].includes(state.mode));
    return new AnalogProcessingSource(source, demodulator);
} }, performanceDiagnostics.receiver(CompositeReceiver.of(spectrum, { setSampleRate: rate => { demodulator.setSampleRate(rate); dab.setSampleRate(rate); dvb?.setSampleRate(rate); }, receiveSamples: block => {
    // RTL-SDR liefert je ein Byte fuer I und Q pro komplexem Sample.
    if (state.rtlRate) state.rtlRate.bytes += 2 * block.I.length;
    rfLevel.receiveSamples(block);
    if (signalCapture.active) signalCapture.iq(block);
    if (state.mode === 'AIS') ais.receiveSamples(block,demodulator.rate);
    if (state.mode === 'ADS-B') adsb.receiveSamples(block,demodulator.rate);
    if (state.mode === 'DVB') dvb?.receiveSamples(block);
    if (state.mode === 'DAB') {
        dab.receiveSamples(block);
        if (dabScanner.needsSpectrum(block.frequency)) {
            spectrum.getSpectrum(scanSpectrum);
            dabScanner.observeSpectrum(scanSpectrum, block.frequency, block.I.length / DAB_RATE);
        }
    }
} })));
const state = { hz: preferences.hz, mode: preferences.mode, playing: false, busy: false, stations: [], dxSpots: [], dabStations: [], dabEnsemble: '', stationError: '', custom: loadPresets(), favoriteSort: preferences.favoriteSort, followNow: preferences.followNow, lastRadioError: null, zoom: 2 ** preferences.controls.zoom, contrast: preferences.controls.contrast, step: preferences.step, ...preferences.scope };
const signalCapture = initSignalCapture({
    button: $('signal-analysis'), makeWorker: () => new SignalWorker(), notify: showMessage,
    settings: () => state.playing && !state.busy && {
        version: APP_VERSION, source: receiverSource(), frequencyHz: state.hz, mode: state.mode,
        inputHz: isKiwi() ? kiwi?.inputRate : demodulator.rate, audioHz: audioPlayer.sampleRate,
        bandwidthHz: filterWidth($('bandwidth')),
        ...(state.mode === 'CW' && { cwToneHz: Number($('cw-tone').value) }),
        ...(state.mode === 'RTTY' && { rtty: rtty.profile, toneHz: rttyTone }),
        expectedSignal: dwdSignal(state.hz)
    }
});
demodulator.onAudio = signalCapture.audio;
audioPlayer.onFiltered = (samples,rate,gaps) => {
    if (state.mode === 'CW' || state.mode === 'AM') cw.receive(samples,rate,gaps);
    if (state.mode === 'RTTY') rtty.receive(samples,rate,gaps);
    if (state.mode === 'DCF77') dcf77.receive(samples,rate,gaps);
    if (state.mode === 'NAVTEX') navtex.receive(samples,rate,gaps);
    if (state.mode === 'STANAG') stanag.receive(samples,rate,gaps);
    if (state.mode === 'HFDL') adsb.receiveAudio(samples,rate,gaps);
    if (state.mode === 'APRS') aprs.receive(samples,rate,gaps);
    if (state.mode === 'DGNSS') dgnss.receive(samples,rate,gaps);
    if (state.mode === 'SSTV') sstv.receive(samples,rate,gaps);
    if (state.mode === 'WFAX') wfax.receive(samples,rate,gaps);
    if (isFtMode(state.mode)) ft8.receive(samples,rate,gaps);
};
consoleDiagnostics.context = () => ({ version: APP_VERSION, source: receiverSource(), mode: state.mode, frequencyHz: state.hz, sampleRate: Number($('sample-rate').value), receiving: state.playing });
window.addEventListener('pagehide', () => consoleDiagnostics.flush());
for (const event of ['online', 'offline', 'visibilitychange']) {
    window.addEventListener(event, () => { if (kiwi && !kiwi.closed) kiwi.trace.environment(); });
}
let spec = new Float32Array(spectrum.size);
let scanSpectrum = new Float32Array(spectrum.size);
let levels = new ScopeLevels(spectrum.size);
const spectrumHistory = new SpectrumHistory3D(48, { diagnostics: () => performanceDiagnostics, label: 'Signal-3D', onCapability: graphicsWarnings.update });
let smooth = levels.smooth;
let lastSpectrumTime = 0;
let lastSpectrumVersion = 0;
let rfLevelScale = null;
let rfFrequencyScale = null, radioDial;
const waterfallClock = new WaterfallClock();
const waterfallMotion = new WaterfallMotion($('waterfall-scroll'));
const waterfallRow = new WaterfallRow();
const waterfallTimeline = new WaterfallTimeline();
const waterfallSamples = new RfWaterfall();
const axisTicks = new Map();
let axisSignature = '', plotMenu;
let levelAxisSignature = '';
let renderDigits = () => {};
let favoriteDraft = null;
let scanOrigin = null, scanRestore = false, scanFinishing = false;
const foundDabChannels = preferences.dabChannels;
const tuner = new LatestTuner((hz) => radio.setFrequency(hz), (error) => { dabScanner.fail(error); showMessage(tr`Abstimmen fehlgeschlagen: ${error.message}`, true); });
const dabScanner = new DabScanner({ tune: hz => tune(hz, { scan: true }), onProgress: progress => dabView?.setScanning(progress) });

function cancelDabSearch(restore = false) {
    if (!scanOrigin) return;
    scanRestore = restore; dabScanner.cancel();
}

async function searchDabChannels() {
    if (dabScanner.active) { cancelDabSearch(true); return; }
    if (state.busy || scanOrigin || scanFinishing) return;
    changeMode('DAB');
    dabView.setScanning({ pending: true });
    if (!state.playing) await toggleReceiver();
    if (!state.playing || state.mode !== 'DAB') { dabView.setScanning(null); return; }
    const source = receiverSource();
    scanOrigin = { hz: state.hz, service: $('dab-service').value }; scanRestore = true;
    const result = await dabScanner.start();
    const origin = scanOrigin, restore = scanRestore && state.mode === 'DAB' && state.playing;
    scanOrigin = null; scanRestore = false;
    scanFinishing = true; dabView.setScanning({ pending: true });
    if (result.status === 'complete') foundDabChannels[source] = result.channels;
    try {
        if (restore) {
            const target = result.status === 'complete' && result.channels.length && !result.channels.includes(origin.hz) ? result.channels[0] : origin.hz;
            await tune(target, { scan: true });
            // Ein inzwischen gewaehlter anderer Sender hat Vorrang vor der Rueckkehr.
            if (state.playing && state.mode === 'DAB' && state.hz === target && target === origin.hz && origin.service !== '') selectDabService(Number(origin.service));
        }
    } finally {
        scanFinishing = false; dabView.setScanning(null); dabView.setChannels(foundDabChannels[receiverSource()]);
        renderStations(); persistPreferences();
    }
    if (result.status === 'error') showMessage(tr`DAB-Suche fehlgeschlagen: ${result.error.message}`, true);
    else if (result.status === 'complete') showMessage(tr`DAB-Suche abgeschlossen. Gefundene Kanäle: ${result.channels.length}.`);
    else showMessage(t('DAB-Suche abgebrochen. Die bisherige Kanalliste bleibt erhalten.'));
}

function updateReceptionPanels() {
    cw.sync(state, receiverSource());
    audioView?.setSilent(decodesBeforeAudioFilter(state.mode));
    layout.setReception(state.mode, state.playing, $('all-panels').checked, cw.ndb);
}

function updateModeSettings() {
    const broadcast = state.mode === 'WBFM' || state.mode === 'DAB';
    const ticker = $('news-ticker-enabled');
    const showTicker = broadcast || state.mode === 'RTTY';
    ticker.closest('label').hidden = !showTicker;
    $('ad-mute').closest('label').hidden = !broadcast;
    newsTicker.setEnabled(showTicker && ticker.checked);
    if (!broadcast) adMute.reset();
}

function status(label, kind = '') {
    updateReceptionPanels();
    if (kind !== 'connected') signalCapture.cancel();
    if (state.mode === 'RTTY') rtty.sync(state,receiverSource(),kind === 'connected');
    if (state.mode === 'DCF77') dcf77.sync(state,receiverSource(),kind === 'connected');
    if (state.mode === 'DRM') drm.sync(state,kind === 'connected');
    if (state.mode === 'DMR') dmr.sync(state,kind === 'connected');
    if (state.mode === 'AIS') ais.sync(state,kind === 'connected');
    if (state.mode === 'ADS-B' || state.mode === 'HFDL') adsb.sync(state,kind === 'connected');
    if (state.mode === 'DGNSS') dgnss.sync(state,receiverSource(),kind === 'connected');
    if (state.mode === 'NAVTEX') navtex.sync(state,receiverSource(),kind === 'connected');
    if (state.mode === 'STANAG') stanag.sync(state,receiverSource(),kind === 'connected');
    if (state.mode === 'APRS') aprs.sync(state,receiverSource(),kind === 'connected');
    if (state.mode === 'SSTV') sstv.sync(state,receiverSource(),kind === 'connected');
    if (state.mode === 'WFAX') wfax.sync(state,receiverSource(),kind === 'connected');
    if (isFtMode(state.mode)) ft8.sync(state,receiverSource(),kind === 'connected');
    if (kind !== 'connected') { audioPlayer.analysis.reset(); audioPlayer.filter.reset(); rfLevel.reset(); }
    $('source').disabled = kind === 'busy';
    sourceMenu?.setBusy(kind === 'busy');
    $('usb-select-device').disabled = kind === 'busy';
    $('receiver-controls').hidden = !state.playing;
    $('receiver-rate').hidden = !state.playing;
    updateReceiverTitle();
    if (!state.playing || receiverSource() !== 'usb') {
        state.rtlRate = null;
        $('rtl-throughput').textContent = '—';
    } else if (!state.rtlRate) {
        state.rtlRate = { bytes: 0, since: performance.now() };
    }
    $('connect-label').textContent = kind === 'connected' ? t('Empfang stoppen') : t('Empfang starten');
    $('connect').classList.toggle('active', kind === 'connected');
    $('connect').disabled = kind === 'busy';
    $('connect').querySelector('.button-icon').textContent = kind === 'connected' ? '■' : '▶';
}

function formatMHz(hz) {
    return (hz / 1e6).toFixed(hz % 1000 ? 6 : 3).replace('.', language === 'en' ? '.' : ',');
}

const plotPreferences = initPlotPreferences(preferences.controls);
const rfZoom = createRfZoom(state, (previous, manualResolution) => {
    // Beim reinen Verschieben auch bei Rundungsfehlern die manuelle FFT behalten.
    if (!manualResolution && state.rf.lowerEdge?.() === undefined && Math.abs(state.zoom - previous.zoom) > 1e-8) {
        const field = $('spectrum-resolution'), value = String(resolutionForZoom(state.zoom));
        plotPreferences['spectrum-resolution'] = value;
        if (field.value !== value) {
            field.value = value;
            changeSpectrumResolution();
        }
    }
    setAxes();
    if (!rfZoom.spectrum.moving) {
        kiwi?.updateWaterfall();
        state.rf.followRate();
        persistPreferences();
    }
}, () => state.rf.maxFactor(), () => state.rf.lowerEdge?.());
function plotSpan(id = 'spectrum') { return state.rf.reference() / rfZoom[id].getFactor(); }
function plotBounds(hz = state.pan?.hz ?? state.hz) { return rfZoom.spectrum.bounds(hz, state.rf.reference()); }
spectrum.view = () => ({ span: plotSpan(), offset: (state.frequencyOffset || 0) * state.rf.reference() });
function plotCenter() { const bounds = plotBounds(); return (bounds.min + bounds.max) / 2; }
function stepSize() { return state.step; }
function tuningBands() {
    return isKiwi() ? selectedKiwi()?.bands ?? [MIN_HZ, 30000000] : [MIN_HZ, activeMaxHz()];
}

function clearCharts() {
    spectrumHistory.reset();
    levels.reset();
    spectrum.zoom.reset();
    rfLevel.reset();
    lastSpectrumTime = 0;
    lastSpectrumVersion = isKiwi() ? 0 : spectrum.sampleVersion;
    clearWaterfall();
}

function clearWaterfall() {
    waterfallClock.reset();
    waterfallMotion.reset();
    waterfallTimeline.reset();
    waterfallSamples.reset();
    const canvas = $('waterfall-image');
    canvas.style.translate = '';
    paintWaterfallTimeline($('waterfall-time'), waterfallTimeline);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0c1724';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function setAxes() {
    const width = $('spectrum').clientWidth;
    const hz = state.pan?.hz ?? state.hz;
    const signature = `${state.step}/${state.hz}/${hz}/${plotCenter()}/${plotSpan('spectrum')}/${state.rf.reference()}/${width}`;
    if (axisSignature === signature) return;
    axisSignature = signature;
    if (!state.pan) scheduleStations();
    if (width <= 0) return;
    if (!state.pan || hz === state.hz) {
        plotMenu?.refresh();
        rfFrequencyScale?.refresh();
    }
    radioDial?.refresh(!!state.pan);
    const ticks = frequencyTicks(plotCenter(), plotSpan('spectrum'), width, locale, hz, state.step, state.hz);
    for (const id of ['spectrum', 'waterfall']) axisTicks.set(id, ticks);
    const scale = $('rf-frequency-ticks');
    while (scale.children.length > ticks.length) scale.lastElementChild.remove();
    ticks.forEach((tick, i) => {
        const marker = scale.children[i] || document.createElement('span');
        marker.className = `frequency-tick${tick.major ? ' major' : ''}${tick.center ? ' center' : ''}`;
        marker.style.left = `${tick.position * 100}%`;
        if (tick.label) {
            marker.removeAttribute('aria-hidden');
            const label = marker.firstElementChild || document.createElement('span');
            label.className = 'frequency-tick-label';
            if (label.textContent !== tick.label) label.textContent = tick.label;
            label.style.transform = `translateX(calc(-50% + ${tick.labelOffset}px))`;
            if (!label.parentNode) marker.append(label);
        } else {
            marker.firstElementChild?.remove();
            marker.setAttribute('aria-hidden', 'true');
        }
        if (!marker.parentNode) scale.append(marker);
    });
}

function limitKiwiFrequency(hz) {
    const [low, high] = selectedKiwi()?.bands ?? [MIN_HZ, 30000000];
    return Math.max(MIN_HZ, low, Math.min(high, MAX_HZ, hz));
}

function canTuneFrequency(hz) {
    return !isKiwi() || (Number.isFinite(hz) && limitKiwiFrequency(hz) === hz);
}

async function tune(hz, { scan = false, dvbScan = false, mode, station, kind, rttySettings, hardwareBandwidth = station?.hardwareBandwidth, rxBandwidth = station?.rxBandwidth, fromList = false, fromMap = false, fromChart = false, byDial = false, keepStationView = false, autoFilterHz } = {}) {
    if (isKiwi()) {
        const limited = limitKiwiFrequency(hz);
        // Nur freie Mausabstimmung am Rand anhalten. Einen Sender niemals
        // ersatzweise auf der Grenzfrequenz mit seiner Betriebsart einstellen.
        if (limited !== hz) {
            if (!fromChart || mode || station || !Number.isFinite(hz) || limited === state.hz) {
                $('frequency').value = formatMHz(state.hz);
                return;
            }
            hz = limited;
        }
    }
    const maxHz = activeMaxHz();
    if (!Number.isFinite(hz) || hz < MIN_HZ || hz > maxHz) {
        showMessage(frequencyWarning(maxHz), true);
        $('frequency').value = formatMHz(state.hz);
        return;
    }
    // Schon der Betriebsartwechsel kann die Liste vor dem Abstimmen neu zeichnen.
    state.stationPick = fromList || fromMap ? { row:station, fromList } : null;
    if (hardwareBandwidth != null) state.rf?.select(hardwareBandwidth);
    // Beide Kanalmarken stellen auf die gemeinsame I/Q-Mitte ein.
    if ((mode || state.mode) === 'AIS' && (hz === 161975000 || hz === 162025000)) {
        hz = 162000000;
        autoFilterHz = 100000;
    }
    const aprsChange = state.mode === 'APRS' && (!mode || mode === 'APRS') && aprsScheme(hz) !== aprsScheme(state.hz);
    const stanagChange = state.mode === 'STANAG' && (!mode || mode === 'STANAG') && channelScheme('STANAG',hz)!==channelScheme('STANAG',state.hz);
    const sstvChange = state.mode === 'SSTV' && (!mode || mode === 'SSTV') && sstvScheme(hz) !== sstvScheme(state.hz);
    const filter = $('bandwidth');
    const fixedWidth = rttySettings?.bandwidthHz ?? station?.rtty?.bandwidthHz ?? rxBandwidth;
    if (aprsChange || sstvChange || stanagChange || (mode && (mode !== state.mode || mode === 'RTTY'))) {
        changeMode(mode || state.mode, autoFilterHz ? null : fixedWidth ?? null, hz,
            mode === 'RTTY' ? { select:true, saved:rttySettings } : undefined, autoFilterHz);
        if (mode && state.mode !== mode) return;
    } else if (mode && (autoFilterHz || fixedWidth)) {
        // Auch beim naechsten Sender derselben Betriebsart den Kanal uebernehmen,
        // ohne Audio, Decoder oder den Demodulator neu zu starten.
        const old = filterWidth(filter);
        const width = selectBandwidth(filter,mode,hz,autoFilterHz ? null : fixedWidth,
            isKiwi(),state.rf?.capacity?.(),autoFilterHz);
        if (old !== width) applyBandwidth();
    }
    if (!scan) cancelDabSearch();
    const previous = state.hz;
    state.hz = Math.round(hz);
    if (state.mode === 'RTTY') rtty.sync(state,receiverSource());
    if (state.mode === 'SSTV') sstv.sync(state,receiverSource());
    if (state.mode === 'DCF77') dcf77.sync(state,receiverSource());
    if (state.mode === 'DGNSS') dgnss.sync(state,receiverSource());
    if (state.mode === 'NAVTEX') navtex.sync(state,receiverSource());
    if (state.mode === 'STANAG') stanag.sync(state,receiverSource());
    if (state.mode === 'APRS') aprs.sync(state,receiverSource());
    if (state.mode === 'AIS') ais.sync(state);
    if (state.mode === 'ADS-B' || state.mode === 'HFDL') adsb.sync(state);
    if (isFtMode(state.mode)) ft8.sync(state,receiverSource());
    // Beim Feinabstimmen den ausgewaehlten Gleichwellensender beibehalten.
    const choice = state.tunedStation;
    if (!station && !mode && !scan && !dvbScan && choice && !choice.intervals && stationCovers(choice, state.hz)) {
        station = choice;
    }
    state.tunedStation = station;
    if (state.mode === 'DRM') drm.sync(state);
    if (state.mode === 'DMR') dmr.sync(state);
    if (state.mode === 'WFAX') wfax.sync(state,receiverSource());
    if (!station && !mode && previous !== state.hz && filter.filterRange?.preferred) {
        const old = filterWidth(filter);
        const width = selectBandwidth(filter,state.mode,state.hz,filter.filterRange.automatic ? null : old,
            isKiwi(),state.rf?.capacity?.());
        if (old !== width) applyBandwidth();
    }
    if (state.playing && (state.mode === 'CW' || state.mode === 'AM')) updateReceptionPanels();
    if (!keepStationView && (previous !== state.hz || station)) {
        // Kartenpunkte stammen aus der gefilterten Liste. Bei ihrer Auswahl
        // ebenfalls die Filter beibehalten, aber zur Senderzeile scrollen.
        const keepSearch = fromList || fromMap || scan || dvbScan || previous === state.hz;
        followStationBand(kind, { keepSearch, scanning:scan || dvbScan, fromList:fromList || fromMap, fromChart });
    }
    const from = state.pan?.hz ?? previous;
    state.pan = byDial && Math.abs(state.hz - from) < plotSpan() / 2
        ? new DialPan(from, state.hz, performance.now()) : null;
    if (!byDial) updateReceiverControls();
    else if ((state.mode === 'SSTV' || state.mode === 'APRS') && isKiwi()) state.kiwiControls?.refresh();
    else if (receiverSource() === 'sdrplay') updateRspLna();
    renderPresets.refreshActive();
    dabView?.setFrequency(state.hz);
    dvb?.setFrequency(state.hz, dvbScan);
    $('frequency').value = formatMHz(state.hz);
    renderDigits();
    if (state.pan) scheduleStations();
    else setAxes();
    // Bei einer automatischen Ersatzfrequenz die Markierung aktualisieren,
    // ohne dass der spaetere Diagramm-Frame die Senderliste neu zentriert.
    if (keepStationView) renderStations({ keepPosition:true });
    if (previous === state.hz && !scan) {
        if (!keepStationView) {
            if (!fromList) stationFocusHz = state.hz;
            renderStations();
        }
        persistPreferences();
        return;
    }
    dab.reset(state.hz, null);
    $('dab-service').value = '';
    shiftHistory(state.hz - previous);
    audioPlayer.reset();
    rds.reset();
    clearRds();
    if (byDial) {
        clearTimeout(dialSave);
        dialSave = setTimeout(persistPreferences, 200);
    } else persistPreferences();
    if (isKiwi()) kiwi?.configure(); else await tuner.set(state.hz);
}

const autoPassband = mode => mode === 'STANAG' || isFtMode(mode) || mode === 'HFDL' || mode === 'APRS' || mode === 'SSTV' || mode === 'WFAX' || mode === 'DCF77' || mode === 'DGNSS' || mode === 'NAVTEX';

function changeMode(mode, bandwidth = null, hz = state.hz, rttySelection, autoFilterHz) {
    if (isKiwi() && !KIWI_MODES.includes(mode)) { showMessage(kt('mode'), true); return; }
    const previousMode = state.mode;
    state.bandwidthSelected = false;
    cancelDabSearch();
    if (state.mode !== mode) { state.tunedStation = undefined; levels.reset(); lastSpectrumTime = 0; }
    state.mode = mode;
    state.kiwiControls?.refresh();
    updateModeSettings();
    modeButtons.forEach((button) => {
        const active = button.dataset.mode === mode || (isFtMode(mode) && isFtMode(button.dataset.mode));
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
    const tv = mode === 'DVB', digital = mode === 'DAB' || tv || mode === 'ADS-B' || mode === 'AIS';
    audioPlayer.setDigital(mode === 'DRM' ? 'DRM' : digital || isKiwi());
    audioPlayer.reset();
    dab.setEnabled(mode === 'DAB');
    dabView?.setMode(mode === 'DAB', state.playing);
    if (tv || previousMode === 'DVB') {
        dvb.setMode(tv, state.hz, preferencesReady);
        if (receiverSource() === 'demo') updateReceiverControls();
    }
    renderStations();
    if (tv) {
        const rate = receiverSource() === 'usb' ? Number($('rtl-sample-rate').value) : DVB_RATE;
        $('sample-rate').value = String(rate);
        $('direct-sampling').value = 'off';
        radio.setSampleRate(rate).catch(error => showMessage(error.message, true));
        radio.setDirectSamplingMethod(DirectSampling.Off).catch(error => showMessage(error.message, true));
        setAxes();
    } else if (digital) {
        const rate = ['ADS-B','AIS'].includes(mode) ? 2400000 : DAB_RATE;
        $('sample-rate').value = String(rate);
        $('direct-sampling').value = 'off';
        radio.setSampleRate(rate).catch(error => showMessage(error.message, true));
        radio.setDirectSamplingMethod(DirectSampling.Off).catch(error => showMessage(error.message, true));
        if (mode === 'DAB') dab.reset(state.hz, $('dab-service').value === '' ? null : Number($('dab-service').value));
        setAxes();
    }
    if (['DAB','DVB','ADS-B','AIS'].includes(previousMode) && !digital && receiverSource() === 'demo') {
        $('sample-rate').value = '1024000';
        radio.setSampleRate(1024000).catch(error => showMessage(error.message, true));
        setAxes();
    }
    if (['DAB','DVB','ADS-B','AIS'].includes(previousMode) && !digital && $('source').value === 'usb') {
        const saved = receiverProfiles.current(mode);
        $('sample-rate').value = $(receiverSource() === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate').value;
        $('direct-sampling').value = saved?.['direct-sampling'] ?? 'off';
        if (!autoFilterHz) bandwidth ??= saved?.bandwidth;
        radio.setSampleRate(Number($('sample-rate').value)).catch(error => showMessage(error.message, true));
        const direct = $('direct-sampling').value;
        radio.setDirectSamplingMethod(direct === 'q' ? DirectSampling.Q : direct === 'i' ? DirectSampling.I : DirectSampling.Off).catch(error => showMessage(error.message, true));
        setAxes();
    }
    if (receiverSource() === 'sdrplay') radio.setParameter('iq_offset_mode', digital).catch(error => showMessage(error.message, true));
    $('sample-rate').disabled = digital || isKiwi();
    $('direct-sampling').disabled = digital || receiverSource() === 'sdrplay';
    // Schmalbanddecoder verwenden den CW-Demodulator mit festem Hoerton.
    const useCw = mode === 'RTTY' || mode === 'DCF77' || mode === 'DGNSS' || mode === 'NAVTEX';
    const scheme = mode === 'WFAX' || isFtMode(mode) ? 'USB' : channelScheme(mode,hz);
    const params = modeParameters(getMode(digital ? 'WBFM' : useCw ? 'CW' : scheme));
    if (mode === 'DRM') params.mode.drm = true;
    if (mode === 'DMR') params.mode.dmr = true;
    if (mode === 'WFAX') params.mode.wfax = true;
    if (mode === 'NAVTEX') params.mode.navtex = true;
    if (mode === 'DGNSS') params.mode.dgnss = true;
    if (mode === 'DCF77') params.mode.dcf77 = true;
    if (mode === 'RTTY') params.mode.rtty = true;
    if (mode === 'WBFM') params.setStereo($('stereo').checked);
    if (params.hasSquelch()) params.setSquelch(mode === 'DMR' || autoPassband(mode) ? 0 : Number($('squelch').value));
    const width = selectBandwidth($('bandwidth'), mode, hz, bandwidth, isKiwi(), state.rf.capacity?.(), autoFilterHz);
    state.rf.refresh();
    state.rf.followRate();
    if (digital) (tv ? dvb : mode === 'AIS' ? ais : mode === 'ADS-B' ? adsb : dab).bandwidthHz = width;
    else {
        setAnalogBandwidth(params, width);
        demodulator.setMode(params.mode);
    }
    $('stereo').disabled = mode !== 'WBFM';
    $('squelch').disabled = digital || mode === 'DMR' || autoPassband(mode) || isKiwi() || !params.hasSquelch();
    $('deemphasis').disabled = mode !== 'WBFM';
    $('cw-tone').disabled = mode !== 'CW';
    updateReceptionPanels();
    if (autoPassband(previousMode) && !autoPassband(mode)) audioFilterFavorites?.setDecoder(null);
    if (mode === 'RTTY' || previousMode === 'RTTY') {
        rtty.sync({...state,hz}, receiverSource(), state.playing, { ...rttySelection, bandwidthHz:width });
    }
    if (autoPassband(mode) && mode !== previousMode) {
        audioFilterFavorites?.setDecoder(mode);
    }
    if (isFtMode(mode) || isFtMode(previousMode)) ft8.sync({...state,hz},receiverSource());
    if (mode === 'DCF77' || previousMode === 'DCF77') dcf77.sync({...state,hz},receiverSource());
    if (mode === 'DRM' || previousMode === 'DRM') drm.sync({...state,hz});
    if (mode === 'DMR' || previousMode === 'DMR') dmr.sync({...state,hz});
    if (mode === 'AIS' || previousMode === 'AIS') ais.sync({...state,hz});
    if (['ADS-B','HFDL'].includes(mode) || ['ADS-B','HFDL'].includes(previousMode)) adsb.sync({...state,hz});
    if (mode === 'NAVTEX' || previousMode === 'NAVTEX') navtex.sync({...state,hz},receiverSource());
    if (mode === 'STANAG' || previousMode === 'STANAG') stanag.sync({...state,hz},receiverSource());
    if (mode === 'APRS' || previousMode === 'APRS') aprs.sync({...state,hz},receiverSource());
    if (mode === 'DGNSS' || previousMode === 'DGNSS') dgnss.sync({...state,hz},receiverSource());
    if (mode === 'SSTV' || previousMode === 'SSTV') sstv.sync({...state,hz},receiverSource());
    if (mode === 'WFAX' || previousMode === 'WFAX') wfax.sync({...state,hz},receiverSource());
    kiwi?.configure();
    rds.setEnabled(mode === 'WBFM');
    $('rds-name-label').textContent = digital ? t('SENDERNAME') : t('SENDERNAME (PS)');
    $('rds-id-label').textContent = digital ? 'SERVICE-ID' : t('PROGRAMM-ID (PI)');
    $('traffic-filter').hidden = false;
    $('tmc-status').hidden = mode !== 'DAB';
    $('tmc-status').textContent = mode === 'DAB' ? tpegStatus(null) : '';
    tpegTraffic.reset();
    clearRds();
    renderPresets.refreshActive();
    persistPreferences();
}

function clearRds() {
    if (state.mode === 'DAB') {
        dlsHistory.select(state.hz, $('dab-service').value === '' ? null : Number($('dab-service').value), receiverSource(), true);
        return;
    }
    $('rds-ps').textContent = radioTextHistory.beginFrequency(state.mode === 'WBFM' ? state.hz : null, receiverSource()) || '—';
    $('rds-pi').textContent = '—';
}

function applyBandwidth() {
    state.rf.refresh();
    state.rf.followRate();
    const width = filterWidth($('bandwidth'));
    if (state.mode === 'DAB') dab.bandwidthHz = width;
    else if (state.mode === 'DVB') dvb.bandwidthHz = width;
    else if (state.mode === 'AIS') ais.bandwidthHz = filterWidth($('bandwidth'));
    else if (state.mode === 'ADS-B') adsb.bandwidthHz = width;
    else {
        const params = modeParameters(demodulator.getMode());
        setAnalogBandwidth(params, width);
        demodulator.setMode(params.mode);
        if (state.mode === 'CW') cw.sync(state,receiverSource());
        kiwi?.updateFilter();
    }
}

function updateAudioOptions() {
    if (isKiwi() && state.mode === 'CW') state.rf.refresh();
    if (state.mode === 'CW') cw.sync(state,receiverSource());
    kiwi?.configure();
    demodulator.configureAudio({ deemphasis: $('deemphasis').value, 'cw-tone': $('cw-tone').value });
}

function updateSquelch() {
    const value = Number($('squelch').value);
    $('squelch-output').textContent = value === 0 ? t('Aus') : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
    const params = modeParameters(demodulator.getMode());
    if (params.hasSquelch()) { params.setSquelch(autoPassband(state.mode) ? 0 : value); demodulator.setMode(params.mode); }
}

async function startReception(audioReady, attempt) {
    if (isKiwi()) return startKiwi(audioReady, attempt);
    state.lastRadioError = null;
    clearCharts();
    rds.reset(); clearRds();
    state.startingRadio = true;
    try {
        const starting = radio.start();
        dab.setRunning(true);
        await Promise.all([starting, audioReady]);
        if (!radio.isPlaying()) throw state.lastRadioError || new Error(t('Der Empfänger konnte nicht gestartet werden.'));
    } finally {
        state.startingRadio = false;
        state.lastRadioError = null;
    }
    state.playing = true;
    showMessage.release();
    dvb?.setRunning(true);
    dabView?.setMode(state.mode === 'DAB', true);
    status($('source').value === 'demo' ? t('Testsignal aktiv') : t('Empfang aktiv'), 'connected');
}

function startReceiverAudio() {
    const ready = audioPlayer.start();
    const context = audioPlayer.player?.context;
    // Nach einem Neuladen kann resume() bis zur ersten Browseraktion offen bleiben.
    if (context?.state === 'interrupted' || (navigator.userActivation?.isActive === false && context?.state === 'suspended')) {
        ready.catch(error => {
            if (context === audioPlayer.player.context && context.state !== 'running') showMessage(error.message, true);
        });
        return Promise.resolve();
    }
    return ready;
}

// Nach einem Start per HID kann der Browser die Tonausgabe bis zur ersten
// echten Bedienung anhalten. Auch Eingaben waehrend des Verbindungsaufbaus nutzen.
function resumeReceiverAudio(event) {
    const context = audioPlayer.player?.context;
    if (!['suspended', 'interrupted'].includes(context?.state) || audioPlayer.getMuted()) return;
    if (event && (!event.isTrusted || navigator.userActivation?.isActive === false ||
        event.target.closest?.('#connect, #audio-mute'))) return;
    audioPlayer.resume().catch(error => {
        if (context === audioPlayer.player.context && context.state !== 'running') showMessage(error.message, true);
    });
}

async function toggleReceiver() {
    if (state.busy) return;
    const attempt = !state.playing && isKiwi() ? beginKiwiStart() : null;
    if (state.playing) {
        showMessage('');
        signalCapture.finish();
    }
    state.busy = true;
    status(t('Verbindet …'), 'busy');
    try {
        if (state.playing) {
            cancelDabSearch();
            dab.setRunning(false); dvb?.setRunning(false);
            kiwi?.close(); kiwi = null;
            await Promise.all([audioPlayer.stop(), radio.stop()]);
            state.playing = false;
            dabView?.setMode(state.mode === 'DAB', false);
            status(t('Nicht verbunden'));
        } else {
            if ($('source').value === 'usb' && (!window.isSecureContext || !navigator.usb)) throw new Error(t('WebUSB benötigt Chrome oder Edge über HTTPS beziehungsweise localhost.'));
            // Der native WebUSB-Dialog erfordert eine aktive Browsergeste.
            let selection;
            if ($('source').value === 'usb') {
                if (navigator.userActivation?.isActive === false) {
                    const device = await usbProvider.authorizedDevice(receiverProfiles.value.selected);
                    if (!device) {
                        status(t('Nicht verbunden'));
                        $('usb-start-dialog').showModal();
                        return;
                    }
                    selection = device;
                } else selection = usbProvider.requestDevice();
            }
            // Auch Audio vor dem ersten await aus dem Klick freischalten.
            const audioReady = startReceiverAudio();
            audioReady.catch(() => {});
            if (selection) await applyUsbDevice(await selection);
            await startReception(audioReady, attempt);
        }
    } catch (error) {
        await stopFailedReception(attempt);
        dab.setRunning(false); dvb?.setRunning(false);
        state.playing = false;
        status(t('Nicht verbunden'));
        if (error.kiwiDetail) showMessage.hold(error.message, error.kiwiDetail);
        else if (error.name !== 'NotFoundError') showMessage.hold(tr`Verbindung fehlgeschlagen: ${error.message || error}`);
    } finally {
        finishKiwiStart(attempt);
        state.busy = false;
    }
}

async function applyUsbDevice(device) {
    device = await usbProvider.prepareDevice(device);
    const previous = currentReceiverControls();
    $('source').value = 'usb';
    $('usb-receiver').value = usbProvider.useDevice(device);
    const saved = receiverProfiles.select(device, usbProvider.kind, previous, state.mode);
    // Vor Empfangsstart eingestellte Breiten und Favoriten haben Vorrang vor dem USB-Profil.
    if (state.bandwidthSelected || state.mode === 'DRM' || state.mode === 'DMR' || state.mode === 'STANAG' || state.mode === 'RTTY' || state.mode === 'SSTV' || state.mode === 'WFAX' || state.mode === 'DCF77' || state.mode === 'DGNSS' || state.mode === 'NAVTEX' || state.mode === 'APRS' || state.mode === 'HFDL') saved.bandwidth = previous.bandwidth;
    if (state.selectedRate != null) {
        const requested = String(state.selectedRate);
        const rates = usbProvider.kind === 'sdrplay' ? RSP_RATES : RTL_RATES;
        saved['rate-auto'] = !rates.includes(requested);
        if (!saved['rate-auto']) {
            saved['sample-rate'] = requested;
            saved[usbProvider.kind === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate'] = requested;
        }
        state.selectedRate = null;
    }
    if (state.selectedHardwareWidth != null) {
        saved['hardware-bandwidth'] = String(state.selectedHardwareWidth);
        state.selectedHardwareWidth = null;
    }
    // Optionen zuerst aufbauen, danach die Werte des ausgewaehlten Geraets setzen.
    updateReceiverControls();
    for (const [id, value] of Object.entries(saved)) {
        if (id === 'bandwidth' || value == null) continue;
        if (typeof value === 'boolean') $(id).checked = value; else $(id).value = String(value);
    }
    updateReceiverControls();
    switchStationReceiver();
    if (state.hz > activeMaxHz()) await tune(activeMaxHz(), {keepStationView:true});
    $('sample-rate').value = state.mode === 'DVB' && usbProvider.kind === 'sdrplay' ? String(DVB_RATE) : ['ADS-B','AIS'].includes(state.mode) ? '2400000' : state.mode === 'DAB' ? '2048000' : $(usbProvider.kind === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate').value;
    const direct = usbProvider.kind === 'sdrplay' || ['DAB','DVB','ADS-B','AIS'].includes(state.mode) ? 'off' : $('direct-sampling').value;
    if (state.rf?.automatic()) {
        $('sample-rate').value = String(state.rf.required());
        $(usbProvider.kind === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate').value = $('sample-rate').value;
    }
    if (state.rf) {
        const field = $('bandwidth');
        selectBandwidth(field,state.mode,state.hz,saved.bandwidth ?? previous.bandwidth,false,state.rf.capacity(),
            field.filterRange?.preferred);
        state.rf.refresh();
    }
    await radio.setSampleRate(Number($('sample-rate').value));
    await radio.setDirectSamplingMethod(direct === 'q' ? DirectSampling.Q : direct === 'i' ? DirectSampling.I : DirectSampling.Off);
    await radio.enableBiasTee(usbProvider.kind === 'rtl' && $('bias-tee').checked);
    await radio.setGain($('agc').checked ? null : Number($('gain').value));
    await radio.setFrequencyCorrection(Number($('ppm').value));
    await radio.setOptions({ buffersPerSecond: Number($('buffers-per-second').value) });
    $('gain').disabled = $('agc').checked;
    $('gain-value').textContent = $('agc').checked ? t('Automatisch') : `${$('gain').value} dB`;
    $('gain-output').textContent = `${$('gain').value} dB`;
    if (state.mode === 'DAB') dab.bandwidthHz = filterWidth($('bandwidth'));
    else if (state.mode === 'DVB') dvb.bandwidthHz = filterWidth($('bandwidth'));
    else if (state.mode === 'AIS') ais.bandwidthHz = filterWidth($('bandwidth'));
    else if (state.mode === 'ADS-B') adsb.bandwidthHz = filterWidth($('bandwidth'));
    else {
        const params = modeParameters(demodulator.getMode());
        setAnalogBandwidth(params, filterWidth($('bandwidth')));
        if (params.hasStereo()) params.setStereo($('stereo').checked);
        demodulator.setMode(params.mode);
    }
    updateSquelch(); updateAudioOptions();
    setAxes(); rds.reset(); clearRds();
    dabView?.setChannels(foundDabChannels[receiverSource()]);
    dvb?.choices();
    persistPreferences();
}

async function selectUsbReceiver() {
    if (state.busy || !state.playing) return;
    if (!navigator.usb || !window.isSecureContext) return showMessage(t('WebUSB benötigt Chrome oder Edge über HTTPS beziehungsweise localhost.'), true);
    const wasPlaying = state.playing;
    let accepted = false;
    state.busy = true;
    $('connect').disabled = true; $('usb-select-device').disabled = true; $('source').disabled = true;
    try {
        const device = await usbProvider.requestDevice();
        accepted = true;
        state.switchingUsb = true;
        status(t('Verbindet …'), 'busy');
        cancelDabSearch(); dab.setRunning(false); dvb?.setRunning(false);
        if (wasPlaying) await radio.stop();
        state.playing = false;
        await applyUsbDevice(device);
        // Der AudioContext laeuft beim Geraetewechsel bereits weiter.
        if (wasPlaying) await startReception(Promise.resolve());
        else status(t('Nicht verbunden'));
    } catch (error) {
        if (accepted) {
            await Promise.allSettled([audioPlayer.stop(), radio.stop()]);
            state.playing = false; dab.setRunning(false); dvb?.setRunning(false);
            dabView?.setMode(state.mode === 'DAB', false);
        }
        if (error.name !== 'NotFoundError') {
            const message = tr`Verbindung fehlgeschlagen: ${error.message || error}`;
            if (state.playing) showMessage(message, true); else showMessage.hold(message);
        }
    } finally {
        state.switchingUsb = false;
        state.busy = false;
        status(state.playing ? t('Empfang aktiv') : t('Nicht verbunden'), state.playing ? 'connected' : '');
    }
}


async function addKiwiSource(row) {
    if (state.busy) return;
    const receiver = normalizeKiwiReceivers([row])[0];
    if (!receiver) return showMessage(kt('invalid'), true);
    if (kiwiReceivers.length >= 100 && !kiwiReceivers.some(item => item.url === receiver.url)) return showMessage(kt('limit'), true);
    const name = await kiwiNameDialog.open(kiwiSourceName(receiver, kiwiReceivers));
    if (name === null || state.busy) return;
    receiver.name = name;
    kiwiReceivers = normalizeKiwiReceivers([receiver, ...kiwiReceivers]);
    renderKiwiSources();
    return switchSource('kiwi:' + receiver.url, { start: true });
}

async function renameKiwiSource(url) {
    const receiver = kiwiReceivers.find(row => row.url === url);
    if (!receiver || state.busy) return;
    const name = await kiwiNameDialog.open(receiver.name, true);
    if (name === null || !kiwiReceivers.includes(receiver)) return;
    receiver.name = name;
    renderKiwiSources(); persistPreferences();
    if (selectedKiwi() === receiver) $('kiwi-receiver-info').textContent = receiver.name;
}

async function removeKiwiSource(url = selectedKiwi()?.url) {
    if (state.busy || !kiwiReceivers.some(row => row.url === url)) return;
    if ($('source').value === 'kiwi:' + url) await switchSource('usb');
    kiwiReceivers = kiwiReceivers.filter(item => item.url !== url);
    state.kiwiControls?.remove(url);
    delete stationProfiles.value.devices['kiwi:'+url];
    renderKiwiSources(); persistPreferences();
}

function renderKiwiSources() {
    sourceMenu?.render();
}

async function browseKiwi() {
    if (state.busy) return;
    if (state.playing) await toggleReceiver();
    if (!state.busy && !state.playing) kiwiPicker.open();
}

function kiwiConnectionError(error) {
    const cause = error.cause || error;
    if (error.message === 'unreachable' || cause.name === 'TimeoutError' || /^timeout$|\btimed out\b/i.test(cause.message)) {
        const failure = new Error(kt('unreachable'), { cause: error });
        failure.kiwiDetail = String(cause);
        return failure;
    }
    return new Error(kt(error.message), { cause: error });
}

function beginKiwiStart() {
    kiwiStartAbort?.abort();
    kiwiStartAbort = new KiwiStart();
    return kiwiStartAbort;
}

function finishKiwiStart(attempt) {
    attempt?.clear();
    if (kiwiStartAbort === attempt) kiwiStartAbort = null;
}

async function stopFailedReception(attempt) {
    kiwi?.close(); kiwi = null;
    // Audio wird synchron getrennt. Das Schliessen des alten AudioContext
    // darf nach Fristablauf den naechsten Kiwi-Versuch nicht blockieren.
    const stopped = Promise.allSettled([audioPlayer.stop(), radio.stop()]);
    if (!attempt) await stopped;
}

async function startKiwi(audioReady, attempt) {
    const row = selectedKiwi();
    if (!row) throw new Error(kt('invalid'));
    try {
        attempt.check();
        // Die Statusabfrage laeuft parallel zur Audiofreigabe. Ihre kuerzere
        // Frist gilt nur bis zur Antwort, nicht fuer den anschliessenden Stream.
        const signal = AbortSignal.any([attempt.signal, AbortSignal.timeout(2000)]);
        const reply = await attempt.wait(fetchKiwiStatus(row.url, signal), signal);
        const statusData = kiwiStatus(reply);
        if (statusData.status !== 'available') throw new Error(statusData.status);
        await attempt.wait(audioReady);
        clearCharts(); rds.reset(); clearRds();
        audioPlayer.setDigital(state.mode === 'DRM' ? 'DRM' : true);
        kiwi = new KiwiClient({ url: reply.connectionUrl, profile: () => state.kiwiControls.profile(row.url),
            player: audioPlayer, onSamples: signalCapture.kiwi, onIq:drm.receive,
            view: () => plotBounds(state.hz),
            tuning: () => ({ hz: state.hz, mode: state.mode, bandwidth: filterWidth($('bandwidth')), cw: Number($('cw-tone').value) }),
            onError: error => {
                state.playing = false; audioPlayer.stop().catch(() => {});
                const failure = kiwiConnectionError(error);
                status(t('Verbindung verloren')); showMessage.hold(failure.message, failure.kiwiDetail);
                consoleDiagnostics.error('kiwi-connection', error.message, { url: row.url });
            },
            onSpectrumStatus: code => {
                const notice = $('kiwi-spectrum-status');
                notice.textContent = code ? kt(code) : '';
                notice.hidden = !code;
            }
        });
        await kiwi.start(attempt);
        if (kiwi.closed) throw new Error('disconnected');
        kiwiPicker?.setSocketBlocked(false);
        state.playing = true; showMessage.release(); updateReceiverControls();
        status(t('Empfang aktiv'), 'connected');
    } catch (error) {
        if (error.message === 'socketBlocked') kiwiPicker?.setSocketBlocked(true);
        consoleDiagnostics.error('kiwi-connect', error.message || String(error), { url: row.url });
        throw kiwiConnectionError(error);
    }
}

async function switchSource(value, { start = false } = {}) {
    if (state.busy) return;
    const attempt = start && value.startsWith('kiwi:') ? beginKiwiStart() : null;
    state.busy = true; state.switchingUsb = true;
    status(t('Verbindet …'), 'busy');
    try {
        // Audio im ausloesenden Klick freischalten, noch vor Netzwerk-/USB-Wartezeiten.
        const audioReady = start ? startReceiverAudio() : Promise.resolve(); audioReady.catch(() => {});
        cancelDabSearch(); dab.setRunning(false); dvb?.setRunning(false); kiwi?.close(); kiwi = null;
        if (attempt) await attempt.wait(radio.stop());
        else await radio.stop();
        state.playing = false;
        if (start) audioPlayer.reset(); else await audioPlayer.stop();
        $('source').value = value;
        if (!['usb', 'demo'].includes(value) && !kiwiReceivers.some(row => value === 'kiwi:' + row.url)) $('source').value = 'usb';
        updateReceiverControls();
        switchStationReceiver();
        refreshFavoriteBands();
        const restoreMode = () => {
            const field = $('bandwidth');
            changeMode(state.mode, field.value === 'auto' ? null : filterWidth(field), state.hz, undefined, field.filterRange?.preferred);
        };
        if (isKiwi()) {
            if (!KIWI_MODES.includes(state.mode)) changeMode('AM', 6000);
            else restoreMode();
            const range = selectedKiwi().bands;
            if (state.hz < Math.max(MIN_HZ, range[0]) || state.hz > range[1]) await tune(Math.max(MIN_HZ, range[0], Math.min(7100000, range[1])), {keepStationView:true});
        } else {
            $('sample-rate').value = state.mode === 'DVB' && receiverSource() !== 'usb' ? String(DVB_RATE) : value === 'demo' ? '1024000' : ['ADS-B','AIS'].includes(state.mode) ? '2400000' : state.mode === 'DAB' ? '2048000' : $(receiverSource() === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate').value;
            await radio.setSampleRate(Number($('sample-rate').value));
            if (value === 'demo' && state.mode === 'DVB') { changeMode('DVB'); await tune(dvbChannels[0].hz, {keepStationView:true}); }
            else if (value === 'demo' && state.mode === 'HFDL') { changeMode('HFDL'); await tune(8942000,{keepStationView:true}); }
            else if (value === 'demo' && state.mode === 'APRS') { changeMode('APRS'); await tune(144800000,{keepStationView:true}); }
            else if (value === 'demo' && state.mode === 'AIS') { changeMode('AIS'); await tune(162e6,{keepStationView:true}); }
            else if (value === 'demo' && state.mode === 'ADS-B') { changeMode('ADS-B'); await tune(state.hz===978e6 ? 978e6 : 1090e6, {keepStationView:true}); }
            else if (value === 'demo') { changeMode('WBFM'); await tune(99500000, {keepStationView:true}); }
            else { restoreMode(); await tuner.set(state.hz); }
        }
        dvb.choices();
        dabView.setChannels(foundDabChannels[receiverSource()]);
        clearCharts(); rds.reset(); clearRds(); setAxes(); persistPreferences();
        if (start) await startReception(audioReady, attempt); else status(t('Nicht verbunden'));
    } catch (error) {
        await stopFailedReception(attempt);
        if (attempt?.signal.aborted && !error.kiwiDetail) error = kiwiConnectionError(attempt.signal.reason);
        state.playing = false; status(t('Nicht verbunden')); showMessage.hold(error.message || String(error), error.kiwiDetail);
    } finally {
        finishKiwiStart(attempt);
        state.busy = false; state.switchingUsb = false; updateReceiverControls(); persistPreferences();
        status(state.playing ? t('Empfang aktiv') : t('Nicht verbunden'), state.playing ? 'connected' : '');
    }
}

function loadPresets() {
    try {
        const rows = readLocal('websdr-presets', []);
        return normalizeFavorites(rows);
    } catch { return []; }
}

function updateDab(data) {
    dabScanner.receive(data);
    let changed = false;
    if (data.reset) { state.dabStations = []; state.dabEnsemble = ''; changed = true; }
    if (data.ens) { state.dabEnsemble = data.ens.label || ''; changed = true; }
    if (data.stations) {
        const channel = nearestDabChannel(state.hz);
        state.dabStations = dabStationRows(data.stations, state.hz, state.dabEnsemble, channel.hz === state.hz ? channel.name : ''); changed = true;
    }
    dabView?.update(data);
    if (data.reset || data.stations) renderPresets.refreshActive();
    if (state.mode === 'DAB') {
        if (data.reset) {
            tpegTraffic.reset(); $('tmc-status').textContent = tpegStatus(null); $('tmc-status').hidden = false;
        }
        dlsHistory.receive(data);
        if (data.tpeg) {
            tpegTraffic.receive(data.tpeg);
            $('tmc-status').textContent = tpegStatus(data.tpeg);
            $('tmc-status').hidden = !$('tmc-status').textContent;
        }
    }
    if (changed && state.mode === 'DAB') renderStations();
}

function selectDabService(sid) {
    cancelDabSearch();
    $('dab-service').value = String(sid); audioPlayer.reset(); dab.select(sid); dabView?.selectionChanged(); renderStations(); persistPreferences();
    renderPresets.refreshActive();
    dlsHistory.select(state.hz, sid, receiverSource());
}

async function tunePreset({ hz, mode = 'AM', service, station, dialName, width, fromList = false, fromMap = false, fromChart = false, rttySettings, hardwareBandwidth = station?.hardwareBandwidth, rxBandwidth = station?.rxBandwidth }) {
    // Den angeklickten Skalenwert fuer Favoriten merken, auch wenn zu ihm
    // ein Rohdatensatz vorliegt. Relais-Eingaben und RTTY-Parameter erhalten.
    const choice = dialName && !station?.repeater && !station?.rtty ?
        { dialName, khz: hz / 1000, width, ...(station?.rxBandwidth && { rxBandwidth:station.rxBandwidth }), ...(station?.nav && { nav:station.nav }) } : station;
    const kind = station?.band || (station && !station.local && !station.fm ? 'sw' : undefined);
    // Explizit gespeicherte Favoriten behalten ihren manuellen Wert. Bei
    // Katalogsendern hat die Empfangsbreite Vorrang vor der Skalenmarkierung.
    const favorite = station?.favorite || rttySettings || station?.rttySettings || (!station && rxBandwidth);
    let autoFilterHz;
    if (choice && !favorite) {
        // Bei Sendeplaenen ohne eigene Breite entspricht der AM-Kanal der Skala.
        const channel = station ? station.width || (mode === 'AM' && stationWidth(station)) : width;
        autoFilterHz = rxBandwidth || station?.rtty?.bandwidthHz || channel || defaultFilterWidth(mode,hz);
    }
    await tune(hz, { mode, station: choice, kind, fromList, fromMap, fromChart, hardwareBandwidth, rxBandwidth, autoFilterHz,
        rttySettings:rttySettings ?? station?.rttySettings });
    if ((autoFilterHz || rxBandwidth) && state.mode === mode && state.hz === hz) state.bandwidthSelected = true;
    if (mode === 'DVB' && state.mode === mode && state.hz === hz && Number.isInteger(service)) dvb.select(service);
    if (mode === 'DAB' && state.mode === mode && state.hz === hz && Number.isInteger(service)) selectDabService(service);
}

const favoriteBandPlan = () => matchingBands('all', '', bandRegion(), bandCountry());
const renderPresets = initFavorites($('presets'), {
    getItems: () => state.custom,
    getFrequency: () => state.hz,
    isSelectable: preset => canTuneFrequency(preset.hz),
    isActive: preset => isFavoriteActive(preset, { hz: state.hz, mode: state.mode,
        service: state.mode === 'DVB' ? dvb?.station()?.id : $('dab-service').value === '' ? null : Number($('dab-service').value), name: state.mode === 'DVB' ? dvb?.station()?.label : dabView?.selectedName() || '' }),
    getSort: () => state.favoriteSort,
    getBands: favoriteBandPlan,
    onChange: (items, reordered) => {
        state.custom = items; writeLocal('websdr-presets', items);
        renderStations(); radioDial?.refresh();
        if (reordered) { state.favoriteSort = 'manual'; persistPreferences(); }
    },
    onSelect: tunePreset,
    onEdit: (index) => openFavoriteDialog(index),
    label: (preset) => `${preset.name} · ${formatMHz(preset.hz)}`
});
initFavoriteSortMenu($('presets').closest('.presets-card'), $('favorite-sort-menu'), by => {
    state.favoriteSort = by;
    state.custom = sortFavorites(state.custom, by, favoriteBandPlan());
    writeLocal('websdr-presets', state.custom); persistPreferences(); renderPresets();
});

function refreshFavoriteBands() {
    if (state.favoriteSort.startsWith('band-')) {
        state.custom = sortFavorites(state.custom, state.favoriteSort, favoriteBandPlan());
        writeLocal('websdr-presets', state.custom);
    }
    renderPresets();
}

function openFavoriteDialog(index = null, row = null) {
    const editing = Number.isInteger(index);
    const preset = editing ? state.custom[index] : row ? {
        name: row.station.trim().slice(0, 32), hz: Math.round(row.khz * 1000),
        mode: row.dab ? 'DAB' : row.dvb ? 'DVB' : stationMode(row), service: row.service
    } : {
        name: currentFavoriteName().trim().slice(0, 32), hz: state.hz, mode: state.mode,
        service: ['DAB','DVB'].includes(state.mode) ? selectedDigitalService(state.mode === 'DVB') : null
    };
    if (!preset) return;
    if (!editing) {
        const current = preset.hz === state.hz && preset.mode === state.mode;
        preset.hardwareBandwidth = current ? Number($('hardware-bandwidth').value) : row?.hardwareBandwidth ?? 0;
        preset.rxBandwidth = current ? filterWidth($('bandwidth')) : row?.rxBandwidth;
    }
    if (!editing && preset.mode === 'RTTY') {
        // Beim Speichern aus der Liste keine Filter eines anderen Senders uebernehmen.
        if (state.mode === 'RTTY' && preset.hz === state.hz) {
            preset.rttySettings = { ...rtty.snapshot(), bandwidthHz:filterWidth($('bandwidth')), filter:audioFilterView.snapshot() };
        } else if (row?.rttySettings) preset.rttySettings = row.rttySettings;
    }
    favoriteDraft = { original: editing ? preset : null, index, preset };
    $('favorite-dialog-title').textContent = editing ? t('Favorit bearbeiten') : t('Favorit speichern');
    $('favorite-name').value = preset.name;
    $('favorite-frequency').value = formatMHz(preset.hz);
    $('favorite-mode').value = preset.mode;
    updateFavoriteBandwidth();
    for (const id of ['favorite-name', 'favorite-frequency']) $(id).setCustomValidity('');
    $('favorite-dialog').showModal();
}

function updateFavoriteBandwidth() {
    const { preset } = favoriteDraft;
    const mode = $('favorite-mode').value;
    const hz = Math.round(Number($('favorite-frequency').value.replace(',', '.')) * 1e6);
    const saved = mode === preset.mode ? preset.rttySettings?.bandwidthHz ?? preset.rxBandwidth : null;
    selectBandwidth($('favorite-bandwidth'), mode, hz, saved);
    state.rf?.favorite(preset.hardwareBandwidth ?? 0);
}

function currentFavoriteName() {
    const { hz, mode, tunedStation: station } = state;
    if (mode === 'AIS' && hz === 162e6) return 'AIS 1 / AIS 2';
    const digital = mode === 'DVB' ? dvb.station()?.label : mode === 'DAB' ? dabView?.selectedName() : '';
    if (digital) return digital;
    if (station?.station && !station.unknown) return station.station;
    // Ohne dekodierten Dienst kein beliebiges Programm eines Multiplexes vorschlagen.
    if (mode === 'DAB' || mode === 'DVB') return station?.dialName || '';
    // Auch bei eingeklappter Liste und vor dem naechsten Zeichenzyklus die
    // aktuelle Abstimmung verwenden. Nur passende Traeger filtern und sortieren.
    const filters = stationFilters();
    const candidates = (filters.area === 'dx' ? state.dxSpots : stationDirectory()).filter(row => stationCovers(row, hz));
    const rows = filteredStationRows(candidates, [], filters);
    const live = mode === 'WBFM' ? rds.stationName : '';
    return favoriteStationName(rows, { hz, mode, station, live }, filters.date) || station?.dialName || live || '';
}

function syncStationClock(now) {
    if (!state.followNow) return false;
    const iso = now.toISOString();
    const date = $('station-date'), time = $('station-time');
    const changed = date.value !== iso.slice(0, 10) || time.value.slice(0, 5) !== iso.slice(11, 16);
    if (date.value !== iso.slice(0, 10)) date.value = iso.slice(0, 10);
    time.value = iso.slice(11, 19);
    return changed;
}

function selectedDate() {
    const date = new Date(`${$('station-date').value || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const time = $('station-time').value;
    if (time) {
        const [hour, minute, second = 0] = time.split(':').map(Number);
        date.setUTCHours(hour, minute, second, 0);
    }
    return date;
}

function selectedDigitalService(tv) {
    if (tv) return dvb.station()?.id ?? null;
    const service = $('dab-service').value;
    return service === '' ? null : Number(service);
}

function digitalStationElement(row) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'station-row dab-station-row';
    const selected = selectedDigitalService(row.dvb);
    button.setAttribute('aria-pressed', String(row.service === selected));
    button.disabled = digitalStationDisabled(row);
    stationCells(button, row);
    button.addEventListener('click', () => selectDigitalStation(row, true));
    return button;
}

function digitalStationDisabled(row) {
    return row.dvb ? row.locked || row.internet : dabScanner.active;
}

function selectDigitalStation(row, fromList) {
    state.stationPick = { row, fromList };
    followStationBand(null, { keepSearch:true, fromList:true });
    if (!fromList) stationFocusHz = state.hz;
    if (row.dvb) { dvb.select(row.service); renderStations(); layout.showPanel('video', true); }
    else selectDabService(row.service);
}

function stationElement(row) {
    const hz = Math.round(row.khz * 1000);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'station-row';
    button.disabled = !canTuneFrequency(hz);
    const element = stationCells(button, row, document, locatorCenter($('band-locator').value), stationTime);
    if (row.hfdl) markHfdl(element,row,hfdlActivity);
    button.addEventListener('click', () => !button.disabled && tuneStationRow(row, true));
    return element;
}

async function tuneStationRow(row, fromList) {
    if (receiverSource() === 'usb' && (!row.local || row.hfdl || row.stanag) && row.khz < 29000 && $('direct-sampling').value === 'off') {
        showMessage(t('Unter 29 MHz kann am HF-Eingang des Sticks Direct Sampling (Q/I) erforderlich sein.'), state.playing);
    }
    await tunePreset({ hz:Math.round(row.khz*1000), mode:stationMode(row), service:row.service, station:row, fromList, fromMap:!fromList });
}

function selectMapStation(row) {
    const hz = Math.round(row.khz*1000);
    if (!canTuneFrequency(hz) || !Number.isFinite(hz) || hz < MIN_HZ || hz > activeMaxHz()) return false;
    if (isKiwi() && !KIWI_MODES.includes(stationMode(row) || 'AM')) return false;
    if (row.dab || row.dvb) {
        if (digitalStationDisabled(row)) return false;
        selectDigitalStation(row, false);
    } else {
        tuneStationRow(row, false).catch(error => showMessage(error.message, true));
    }
    return true;
}

// Skala und Senderliste teilen sich ein lokales Datenpaket, auch bei abgeschalteter Skala.
let directoryData, directoryCountry, directoryCache;
function radioData() {
    const name = state.playing && (state.mode === 'WBFM' ? rds.stationName : state.mode === 'DAB' ? state.dabEnsemble : '');
    const areas = dialCountries();
    const radius = $('station-radius');
    const disabled = !stationRange || state.hz < 30e6 || state.hz >= 3e9;
    if (radius.disabled !== disabled) radius.disabled = disabled;
    const range = !disabled && radius.checked ? stationRange : null;
    const coverage = range ? [...new Set([...areas, ...range.nearby])] : areas;
    const stations = regionalStations(state.stations, state.repeaters, areas, range);
    return {
        hz: state.hz, stations, worldAir:state.worldAir, spots:state.dxSpots, favorites: state.custom, range, coverage,
        region: bandRegion(), country: bandCountry(), areas, dab: dabChannels,
        demo: $('source').value === 'demo' && !['DAB','DVB','ADS-B','AIS'].includes(state.mode),
        live: name ? { name, pi: state.mode === 'WBFM' ? $('rds-pi').textContent : '', mode: state.mode, width: state.mode === 'DAB' ? 1536000 : 150000 } : null
    };
}

function stationDirectory() {
    const input = radioData();
    const areaKey = input.coverage.join(',');
    if (directoryCountry !== areaKey) {
        directoryCountry = areaKey;
        directoryData = null;
        const switched = state.switchingUsb;
        if (europe.includes(input.country)) loadCountryData(areaKey).then(data => {
            if (directoryCountry !== areaKey) return;
            directoryData = data;
            renderStations({ keepPosition:switched || state.switchingUsb });
        }).catch(error => {
            console.warn('[OpenSDR] Senderliste', input.country, error);
            if (directoryCountry === areaKey) directoryCountry = null;
        });
    }
    lastLiveStation = input.live?.name;
    const key = JSON.stringify([input.region, input.areas, areaKey, input.range, input.favorites, input.demo, input.live, input.live && input.hz]);
    if (directoryCache?.key !== key || directoryCache.sources !== input.stations || directoryCache.data !== directoryData) {
        const rows = mergeStations(input.stations, localStationRows({ ...input, data: directoryData }));
        rows.sort((a, b) => a.khz - b.khz);
        directoryCache = { key, sources: input.stations, data: directoryData, rows };
    }
    return directoryCache.rows;
}

const stationBands = new Map(), stationAreas = new Map();
let stationPlan, beforeStationSearch, stationFocusHz, bandMuf;
// Bereiche mit Bandwahl werden erst mit dem Band uebernommen.
// Alle und banduebergreifende Verzeichnisse gelten dagegen sofort.
let stationSelection = { area:'all', band:'all' };
function updateStationBands() {
    const plan = bandRegion() + '/' + bandCountry();
    const area = $('station-area');
    if (stationPlan !== plan) {
        const pending = area.value !== stationSelection.area ? area.value : null;
        const automatic = stationSelection.automatic;
        stationPlan = plan;
        const bands = favoriteBandPlan().concat(catalogBands).sort((a, b) => a.low - b.low || a.high - b.high);
        stationAreas.clear();
        stationBands.clear();
        for (const band of bands) stationBands.set(band.id, band);
        area.options.length = 1;
        const labels = { sw: 'KW Radio', ham: 'Amateurfunk', personal: 'CB/PMR' };
        for (const id of ['sw', 'frequency', 'ham', 'dx', 'sat', 'air', 'fax', 'drm', 'bos', 'personal', 'broadcast', 'marine', 'utility', 'pirate']) {
            const members = bands.filter(band => band.group === id);
            if (!members.length) continue;
            const name = labels[id] || bandGroups[id];
            // Ueberlappende Teilbaender nur einmal zaehlen.
            const ranges = [];
            for (const { low, high } of members.flatMap(b => b.ranges || [b]).sort((a,b) => a.low-b.low)) {
                const last = ranges.at(-1);
                if (last && last.high >= low) last.high = Math.max(last.high, high);
                else ranges.push({ low, high });
            }
            // Die Verzeichnisse oeffnen banduebergreifend, auch bei regionalen Sonderfrequenzen.
            if (isCatalog(id)) {
                members.unshift({ group:id, id:'all', name:'Alle Bänder', allBands:true });
                ranges.splice(0, ranges.length, { low:MIN_HZ, high:250e9 });
            }
            stationAreas.set(id, { id, name, members, ranges, timeSignals: members.find(b => b.timeSignals)?.timeSignals });
            area.add(new Option(t(name), id));
        }
        setStationBands(stationSelection.area, stationSelection.band);
        if (automatic) stationSelection.automatic = true;
        if (pending && stationAreas.has(pending)) {
            area.value = pending;
            displayStationBand();
        }
    }
}

function displayStationBand() {
    const field = $('station-band');
    const pending = $('station-area').value !== stationSelection.area;
    const band = pending ? null : stationBands.get(stationSelection.band);
    field.value = pending ? '' : stationSelection.band;
    const all = !pending && stationSelection.area === 'all' && beforeStationSearch;
    field.textContent = band ? stationBandName(band) : all ? t('Alle') :
        t(!pending && isCatalog(stationSelection.area) ? 'Alle Bänder' : 'Band wählen …');
    field.parentElement.dataset.help = band ? stationBandHelp(band) : '';
    bandMuf?.setBand(band, $('station-area').value);
}

function setStationBands(area, id) {
    if (!stationAreas.has(area)) area = 'all';
    const band = stationBands.get(id);
    stationSelection = { area, band: band?.group === area ? id : 'all' };
    $('station-area').value = area;
    displayStationBand();
    $('band-status').textContent = '';
}

function restoreSearchFilters() {
    lockSearchFilters(false);
    const filters = beforeStationSearch?.filters;
    if (!filters) return;
    for (const [id, checked] of Object.entries(filters)) $(id).checked = checked;
    beforeStationSearch.filters = null;
    // Der Umkreis betrifft auch die Skala, selbst bei unveraenderter Frequenz.
    radioDial?.refresh();
}

function lockSearchFilters(locked) {
    for (const id of ['station-area','station-band']) $(id).disabled = locked;
}

function applyStationBand(area, band, hz) {
    restoreSearchFilters();
    beforeStationSearch = null;
    $('station-search').value = '';
    $('band-search').value = '';
    setStationBands(area, band?.id);
    stationFocusHz = hz;
    radioDial?.refresh();
}

function chooseStationBand(area, band, hz) {
    applyStationBand(area, band, hz);
    renderStations();
    persistPreferences();
}

function stationBandAt(hz, mode, kind) {
    if (mode === 'WFAX' && (!kind || kind === 'local')) kind = 'fax';
    // SSTV-Aktivitaetsfrequenzen liegen teils auch im LPD-/SRD-Bereich.
    if ((mode === 'SSTV' || mode === 'APRS') && (!kind || kind === 'local')) kind = 'ham';
    // Die gemeinsame Listenauswahl bleibt auch beim Durchstimmen der Zeitzeichenluecke stehen.
    const tropical = stationBands.get('sw-60'), gap = tropical?.timeSignals;
    if (!isCatalog(kind) && gap && hz > gap.low && hz < gap.high) return tropical;
    return bandForStation(stationBands.values(), hz, mode, kind);
}

function selectStationBand(hz, mode, kind) {
    const band = stationBandAt(hz, mode, kind);
    chooseStationBand(band?.group, band, hz);
}

function followStationBand(kind, { keepSearch, scanning, fromList, fromChart } = {}) {
    const { hz, mode } = state;
    // Erst die angenommene Frequenzaenderung im HF-Diagramm beendet die Suche.
    if (fromChart && !keepSearch && beforeStationSearch) {
        const band = stationBandAt(hz, mode, kind);
        // tune aktualisiert die Liste nach dem neuen Spektrum und speichert die Auswahl.
        return applyStationBand(band?.group, band, hz);
    }
    if (beforeStationSearch && !beforeStationSearch.alternatives) {
        if (fromList && !scanning) beforeStationSearch.hit = { hz, kind };
        return;
    }
    if (fromList && beforeStationSearch?.alternatives) {
        // Das vorige Band hat auch bei ueberlappenden Bereichen Vorrang.
        // Wie in der Liste duerfen nur Piratensender im Piratenbereich bleiben.
        const { area, band } = beforeStationSearch;
        const previous = stationBands.get(band);
        if (previous?.group === area && (area !== 'pirate' || kind === 'pirate') &&
            bandForStation([previous], hz, mode, kind)) {
            return chooseStationBand(area, previous, hz);
        }
        const target = stationBandAt(hz, mode, kind);
        const catalog = stationSelection.area;
        return chooseStationBand(isCatalog(catalog) ? catalog : target?.group, target, hz);
    }
    // Ein weiterer Listenklick ersetzt keine bestehende Bandwahl.
    if (fromList && stationSelection.band !== 'all') return;
    const query = $('station-search').value.trim();
    if (isCatalog(stationSelection.area) && (!kind || kind === stationSelection.area) && !scanning) {
        if (stationSelection.band === 'all') return;
        kind = stationSelection.area;
    }
    if (query) {
        if (scanning) return;
        if (!keepSearch) return selectStationBand(hz, mode, kind);
        // Eine Alternative ausserhalb der Liste uebernimmt das Band.
        restoreSearchFilters();
        beforeStationSearch = null;
    }
    if (stationFocusHz != null) stationFocusHz = hz;
    // Beim Durchstimmen eine ausdruecklich gewaehlte Uebersicht auch innerhalb engerer Dienste behalten.
    if (!kind && stationSelection.area === 'frequency' && !stationSelection.automatic) kind = stationSelection.band;
    const band = stationBandAt(hz, mode, kind);
    // Ohne Bandwechsel keine neuen Optionen, keine zweite Listensortierung pro Drehimpuls.
    if ($('station-band').value !== (band?.id || 'all') || $('station-area').value !== (band?.group || 'all')) {
        setStationBands(band?.group, band?.id);
        stationSelection.automatic = true;
    }
}

function updateStationSchedule() {
    $('station-utc').hidden = !$('station-now').checked;
}

function searchStations(event) {
    if ($('station-search').value.trim()) {
        beforeStationSearch ??= { ...stationSelection };
        const alternatives = event?.detail?.alternatives === true;
        // Beim Start und beim Wechsel der Suchart alle Frequenzen zeigen.
        // Beim Weiterschreiben die manuelle Spektrumwahl beibehalten.
        const resetSpectrum = !beforeStationSearch.filters || alternatives || beforeStationSearch.alternatives;
        beforeStationSearch.filters ??= {
            'station-spectrum': $('station-spectrum').checked,
            'station-radius': $('station-radius').checked
        };
        if (resetSpectrum) $('station-spectrum').checked = false;
        $('station-radius').checked = false;
        beforeStationSearch.alternatives = alternatives;
        lockSearchFilters(!alternatives);
        const catalog = alternatives && isCatalog(stationSelection.area);
        setStationBands(catalog ? stationSelection.area : 'all', 'all');
        $('station-now').checked = false;
        updateStationSchedule();
    } else if (beforeStationSearch) {
        const { area, band, hit, alternatives } = beforeStationSearch;
        if (hit && !alternatives) {
            // Erst beim Leeren der Suche auf den eingestellten Sender einschraenken.
            const kind = state.hz === hit.hz ? hit.kind : state.tunedStation?.band;
            return selectStationBand(state.hz, state.mode, kind);
        }
        restoreSearchFilters();
        beforeStationSearch = null;
        setStationBands(area, band);
    }
    radioDial?.refresh();
    renderStations();
}

async function tuneStationSearch(event) {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.repeat ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const field = $('station-search'), query = field.value;
    const frequency = searchFrequency(query);
    if (!frequency) return;
    event.preventDefault();
    const { hz } = frequency;
    const plan = dialPlan(bandRegion(), bandCountry());
    const directory = stationDirectory();
    const mode = modeAtFrequency(hz, directory, plan, $('station-now').checked ? selectedDate() : new Date());
    const station = (mode === 'RTTY' || hz <= 300000) && stationWindow(directory,{min:hz,max:hz},false)
        .find(row => row.mode === mode && (row.rtty || row.rxBandwidth));
    await tune(hz, station ? { mode, station } : { mode });
    // Bei einer abgewiesenen Frequenz oder einer neuen Eingabe die Suche erhalten.
    if (field.value === query && state.hz === hz && (!mode || state.mode === mode)) selectStationBand(hz, mode);
}

let stationTime = new Date();
let stationResults = [], lastStationSearch, lastLiveStation, lastStationDirectory, lastStationKey, lastStationHz;
const stationSort = { key: 'frequency', direction: 1 };
let stationScrollTop;
function stationSortHeaders() {
    for (const header of $('station-columns').querySelectorAll('button')) {
        if (header.dataset.sort===stationSort.key) header.parentElement.setAttribute('aria-sort',stationSort.direction===1 ? 'ascending' : 'descending');
        else header.parentElement.removeAttribute('aria-sort');
    }
}
const stationList = createStationList($('station-scroll'), $('station-columns'), $('stations'),
    row => row.dab || row.dvb ? digitalStationElement(row) : stationElement(row));
let stationFrame = null;
function scheduleStations() {
    if (stationFrame !== null || !stationListNeeded()) return;
    if (!$('station-spectrum').checked && lastStationHz === state.hz) return;
    stationFrame = workspaceFrame(() => { stationFrame = null; renderStations(); });
}

function stationFilters() {
    const query = $('station-search').value.trim();
    // Die angezeigte Bandwahl darf weitere Treffer derselben Suche nicht ausblenden.
    const area = query && !isCatalog(stationSelection.area) ? 'all' : stationSelection.area;
    const id = query ? 'all' : stationSelection.band;
    const band = stationBands.get(id) || stationAreas.get(area);
    const spectrum = $('station-spectrum').checked;
    const bounds = spectrum ? plotBounds(state.hz) : null;
    const currentOnly = $('station-now').checked;
    const date = currentOnly ? selectedDate() : new Date();
    date.setUTCSeconds(0, 0);
    return { query, area, id, band, spectrum, bounds, currentOnly, date };
}

function filteredStationRows(directory, services, { query, area, band, bounds, currentOnly, date }) {
    // Der Spektrumschalter schneidet die Bandwahl auf den sichtbaren Ausschnitt zu.
    const ranges = band ? (band.ranges || [band]).map(({ low, high }) => ({
        min: bounds ? Math.max(low, bounds.min) : low, max: bounds ? Math.min(high, bounds.max) : high
    })).filter(range => range.min <= range.max) : bounds ? [bounds] : null;
    if (band?.id === 'utility-stanag') {
        return sortStations(matchingStations(stanagRows,{query,bounds,date}),stationSort);
    }
    if (band?.id === 'air-hfdl') {
        // Die HFDL-Kanaele nur einmal pruefen, auch bei ueberlappenden USB-Bereichen.
        return sortStations(matchingStations(hfdlRows, { query, bounds, date }), stationSort);
    }
    let visible = ranges ? ranges.flatMap(range => stationWindow(directory, range)) : directory;
    // In der Rundfunkluecke nur die tatsaechlich verzeichneten Zeitzeichensender zeigen.
    if (band?.id === 'marine-navtex') visible = visible.filter(row=>row.navtex);
    if (area === 'air') visible = [...new Set(visible.filter(row => row.nav || row.band === 'air' || row.khz >= 108000))];
    else if (area === 'utility' && !band?.mode) visible = [...new Set(visible)];
    else if (area === 'broadcast') visible = visible.filter(row => !row.nav && !row.lfUtility);
    else if (band?.id === 'lf') visible = visible.filter(row => row.khz > 30);
    const gap = band?.timeSignals;
    if (gap) visible = visible.filter(row => row.khz * 1000 <= gap.low || row.khz * 1000 >= gap.high || row.band === 'time');
    if (isCatalog(area)) {
        return sortStations(matchingStations(visible, { band:area, query, currentOnly, date }), stationSort);
    }
    const live = area === 'pirate' ? [] : services.filter(row => (!ranges || ranges.some(range => inStationRange(row, range))) && stationMatches(row, query));
    const rows = digitalSources(live, visible);
    // Live-Dienste enthalten schon die passenden Verzeichniseintraege.
    const linked = new Set(rows.flatMap(row => row.sources || []));
    for (const row of matchingStations(visible, { band: area === 'pirate' ? 'pirate' : 'all', query, currentOnly, date, services })) {
        if (!linked.has(row)) rows.push(row);
    }
    return sortStations(rows, stationSort);
}

function stationListNeeded() {
    return !$('panel-content-stations')?.hidden || bandMuf?.wantsStations();
}

function renderStations({ saved, keepPosition = state.switchingUsb } = {}) {
    if (!stationListNeeded()) return;
    const filters = stationFilters();
    const { query, area, id, band, spectrum, bounds, currentOnly, date } = filters;
    const tv = state.mode === 'DVB' && dvb?.services().some(r => r.video);
    const digital = state.mode === 'DAB' || tv;
    const showLive = digital && !query && !spectrum && (area === 'all' || id === (tv ? 'tv' : 'dab'));
    const channel = tv && dvbChannels.find(c => c.hz === state.hz)?.number;
    const services = tv ? dvb.services().filter(r => r.video).map(r => ({
        local:true, dvb:true, mode:'DVB', khz:state.hz/1000, channel:channel || dvb.standard(),
        service:r.id, station:r.label, locked:r.locked, internet:r.internet, parameters:r, format:dvb.standard(),
        target:r.internet ? t('Internetprogramm über HbbTV') : [r.video, r.audio, r.locked && t('Verschlüsselt')].filter(Boolean).join(' · ')
    })) : digital ? state.dabStations : [];
    const dx = area === 'dx';
    const directory = dx ? state.dxSpots : stationDirectory();
    const search = JSON.stringify([query, area, id, spectrum, currentOnly, state.mode, stationSort]);
    const key = JSON.stringify([search, stationPlan, bounds, date, $('band-locator').value, services, digital && dabScanner.active, $('source').value]);
    const reset = search !== lastStationSearch;
    const changed = directory !== lastStationDirectory;
    if (changed || key !== lastStationKey) {
        stationResults = filteredStationRows(directory, services, filters);
        stationTime = date;
        lastStationSearch = search;
        lastStationDirectory = directory;
        lastStationKey = key;
        $('station-country-heading').textContent = dx ? 'UTC' : t('Land');
        $('station-count').textContent = stationCount(stationResults.length, band, bounds);
        bandMuf?.updateStations(stationResults);
    }
    const dxStatus = state.dxError ? t('DX-Cluster vorübergehend nicht erreichbar') :
        state.dxLast ? new Date(state.dxLast).toISOString().slice(11,19) + ' UTC' : t('DX-Spots werden geladen …');
    $('station-status').textContent = dx ? dxStatus : showLive ? tv ? dvb.station()?.label || t('Kein freies TV-Programm') : state.dabEnsemble || t('Warte auf DAB-Senderpaket …') : state.stationError;
    $('station-status').hidden = !dx && !showLive && !state.stationError;
    const byFrequency = stationSort.key === 'frequency';
    // Beim Abstimmen auch zwischen zwei Stationen der Frequenz folgen.
    const nearest = byFrequency && !spectrum && !query &&
        (lastStationHz !== state.hz || (area === 'all' && (reset || changed)));
    // Erst auf die gespeicherte Zeile springen, wenn das Verzeichnis geladen ist.
    const restoreTop = stationResults.length && (dx || state.stations?.length)
        ? stationScrollTop ?? (keepPosition ? $('station-scroll').scrollTop : undefined) : undefined;
    if (restoreTop!=null) stationScrollTop = undefined;
    stationList.show(stationResults, {
        saved, reset, restoreTop, focus: stationFocusHz != null || lastStationHz == null,
        hz: stationFocusHz ?? (nearest ? state.hz : null), direction: byFrequency ? stationSort.direction : 0,
        tuned: { hz: state.hz, mode: state.mode, station: state.tunedStation, pick: state.stationPick, live: lastLiveStation },
        selected: digital ? selectedDigitalService(tv) : undefined
    });
    lastStationHz = state.hz;
    stationFocusHz = null;
}

async function loadStations() {
    state.stationError = '';
    try {
        const data = window.OpenSDRStations;
        if (data) {
            state.repeaters = data.repeaters;
            state.worldAir = Boolean(data.world?.air?.length);
            state.stations = withStanag(withHfdl(withNavtex(withWfaxSchedules([...withLongwave(applyHfcc(parseEibi(data.eibi), data.hfcc)), ...pirateObservations(), ...beaconRows(data.beacons), ...parseFm(data.fm), ...worldRows(data.world)]))));
            renderStations();
            return;
        }
        const base = import.meta.env?.BASE_URL || './public/';
        const response = await fetch(`${base}eibi.csv`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const schedule = parseEibi(await response.text());
        let hfcc;
        try {
            const extra = await fetch(base + 'shortwave/hfcc.json');
            if (extra.ok) hfcc = await extra.json();
        } catch (error) { console.warn('[OpenSDR] HFCC', error); }
        state.stations = [...withLongwave(applyHfcc(schedule, hfcc)), ...pirateObservations()];
        const fm = await fetch(`${base}fm-de.csv`);
        if (fm.ok) state.stations.push(...parseFm(await fm.text()));
        try {
            const beacons = await fetch(base + 'beacons.json');
            if (beacons.ok) state.stations.push(...beaconRows(await beacons.json()));
        } catch (error) { console.warn('[OpenSDR] Baken', error); }
        try {
            const response = await fetch(base + 'world-stations.json');
            if (!response.ok) throw new Error('HTTP '+response.status);
            const world = await response.json();
            state.stations = state.stations.concat(worldRows(world));
            state.worldAir = Boolean(world.air.length);
        } catch (error) { console.warn('[OpenSDR] Weltweite Senderlisten', error); }
        state.stations = withStanag(withHfdl(withNavtex(withWfaxSchedules(state.stations))));
        try {
            const repeaters = await fetch(base + 'repeaters.json');
            if (repeaters.ok) state.repeaters = await repeaters.json();
        } catch (error) { console.warn('[OpenSDR] Relais', error); }
        renderStations();
    } catch (error) {
        state.stationError = t('Senderliste nicht verfügbar.');
        renderStations();
        showMessage(tr`Senderliste: ${error.message}`, true);
    }
}

function resizeCanvas(canvas, preserve = false) {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const ratio = Math.min(canvas.ownerDocument?.defaultView?.devicePixelRatio || window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
        const oldHeight = canvas.height;
        canvas.width = width; canvas.height = height;
        if (preserve) waterfallTimeline.resize(oldHeight, height);
    }
}

function paintGrid(ctx, width, height) {
    ctx.fillStyle = '#0c1724';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#24384a';
    ctx.lineWidth = 1;
    for (const tick of axisTicks.get('spectrum') || []) {
        if (tick.position <= 0 || tick.position >= 1) continue;
        ctx.strokeStyle = tick.major ? '#2b4254' : '#182b3c';
        const x = tick.position * width;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    ctx.strokeStyle = '#24384a';
    for (let n = 1; n < 4; n++) { const y = n * height / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    const tunedX = ((state.pan?.hz ?? state.hz) - plotBounds().min) / plotSpan() * width;
    if (tunedX >= 0 && tunedX <= width) {
        ctx.strokeStyle = '#328479';
        ctx.beginPath(); ctx.moveTo(tunedX, 0); ctx.lineTo(tunedX, height); ctx.stroke();
    }
}

function paintCharts(utc = Date.now()) {
    // resize-Ereignisse sind keine Zeitstempel.
    if (typeof utc !== 'number') utc = Date.now();
    const chart = $('spectrum');
    const waterfall = $('waterfall-image');
    resizeCanvas(chart);
    resizeCanvas(waterfall, true);
    const timeCanvas = $('waterfall-time');
    const ratio = Math.min(chart.ownerDocument?.defaultView?.devicePixelRatio || window.devicePixelRatio || 1, 2);
    if (timeCanvas.width !== waterfall.width || timeCanvas.height !== waterfall.height) {
        timeCanvas.width = waterfall.width; timeCanvas.height = waterfall.height;
        paintWaterfallTimeline(timeCanvas, waterfallTimeline, ratio);
    }
    setAxes();
    const ctx = chart.getContext('2d');
    const wctx = waterfall.getContext('2d');
    const palette = waterfallScheme($('waterfall-palette').value).rgb;
    const view = plotBounds(), rate = state.rf.reference();
    waterfallSamples.viewport(wctx, waterfall.width, waterfall.height, view, palette, !!state.pan);
    const fraction = (waterfallSamples.rasterMin - view.min) / (view.max - view.min);
    const translate = fraction ? (100 * fraction) + '%' : '';
    if (waterfall.style.translate !== translate) waterfall.style.translate = translate;
    const threeD = $('spectrum-view').value === '3d';
    if (!threeD) paintGrid(ctx, chart.width, chart.height);
    const activeSpectrum = isKiwi() ? kiwi : spectrum;
    const now = activeSpectrum?.sampleTime || 0;
    let fresh = false, focus, values = spec;
    if (state.playing && activeSpectrum && activeSpectrum.sampleVersion !== lastSpectrumVersion) {
        lastSpectrumVersion = activeSpectrum.sampleVersion;
        // Die 1024 Messpunkte des Kiwi direkt verwenden, auch bei hoher USB-FFT.
        if (isKiwi()) values = activeSpectrum.getSpectrum();
        else activeSpectrum.getSpectrum(spec);
        focus = activeSpectrum.zoom?.frame?.();
        if (focus) values = focus.values;
        // Bis zur neuen Zoom-FFT (max. 250 ms plus ein USB-Block) die
        // vorige Kurve weiterzeichnen. Bei laengeren Luecken zurueckfallen.
        const waiting = activeSpectrum.zoom?.pending && levels.initialized &&
            levels.inputRate === activeSpectrum.frameRate && now - lastSpectrumTime < 350 &&
            view.min >= levels.centerHz - levels.rate / 2 && view.max <= levels.centerHz + levels.rate / 2;
        fresh = !waiting && values.some((v) => Number.isFinite(v) && v !== values[0]);
    }
    // Bei Empfangspausen den letzten Verlauf neu zeichnen, aber weder Glaettung,
    // Spitzenwerte noch Wasserfall mit demselben alten FFT fortschreiben.
    if (fresh) {
        // Erst mit dem ersten neuen Block den Frequenzbezug wechseln.
        const receivedRate = focus?.rate || activeSpectrum.frameRate || Number($('sample-rate').value);
        // Ausstehende USB-Leseauftraege koennen noch die vorige Mittenfrequenz liefern.
        levels = levels.forFrame(values.length, focus?.center ?? activeSpectrum.frequency?.() ?? state.hz,
            receivedRate, isKiwi() ? 0 : activeSpectrum.frameRate);
        smooth = levels.smooth;
        if (!levels.initialized) lastSpectrumTime = 0;
        const wideband = ['DAB','DVB','ADS-B','AIS'].includes(state.mode);
        // Breitbandsignale brauchen weiterhin das Rauschen neben dem Kanal als Bezug.
        levels.update(values, lastSpectrumTime ? (now - lastSpectrumTime) / 1000 : .07,
            Number($('averaging').value), wideband, Number($('peak-hold').value), wideband || isKiwi() ? null : view);
        lastSpectrumTime = now;
    }
    updateScopeAxes();
    if (!levels.initialized && !threeD) return;
    const n = smooth.length, measured = levels.rate || rate;
    // Bis zur naechsten Messung nur den Ausschnitt verschieben, auch bei Empfangspausen.
    const centerHz = levels.centerHz ?? state.hz;
    const startBin = (view.min - (centerHz - measured / 2)) * (n / measured);
    const step = (view.max - view.min) * (n / measured) / chart.width;
    const { floor, range } = levels;
    const waterfallRange = range / (state.contrast / 100);
    const bounds = spectrumBounds(), displayRange = bounds.max - bounds.min;
    const spectrumPalette = $('spectrum-palette').value;
    const colorBounds = { min: floor - 3, max: floor - 3 + waterfallRange };
    // Die Kurvenhoehe bleibt geglaettet. Die Farbe folgt den Momentanwerten des Wasserfalls.
    const colorLevels = threeD || spectrumPalette === 'classic' ? levels.display : null;
    if (threeD) {
        if (levels.initialized && (fresh || !spectrumHistory.length)) spectrumHistory.push(smooth, now, measured, centerHz, colorLevels);
        spectrumHistory.paint(ctx, { width: chart.width, height: chart.height, bounds,
            perspective: Number($('spectrum-angle').value),
            colorBounds, palette: spectrumPalette,
            rate, centerHz: (view.min + view.max) / 2, peakRate: measured, peakCenterHz: centerHz,
            zoom: rate / (view.max - view.min), ticks: axisTicks.get('spectrum') || [],
            ratio,
            peaks: $('peak-hold').value !== 'off' ? levels.peaks : null });
    } else paintSpectrumTrace(ctx, { width: chart.width, height: chart.height, bounds,
        levelAt: x => peakAtPixel(smooth, x, startBin, step),
        palette: spectrumPalette, colorBounds,
        colorAt: colorLevels && (x => peakAtPixel(colorLevels, x, startBin, step)),
        lineWidth: (spectrumPalette === 'classic' ? 1 : .75) * ratio });
    if (!threeD && $('peak-hold').value !== 'off') {
        ctx.beginPath();
        for (let x = 0; x < chart.width; x++) {
            const peak = peakAtPixel(levels.peaks, x, startBin, step);
            if (peak === null) continue;
            const y = (1 - Math.max(0, Math.min(1, (peak - bounds.min) / displayRange))) * chart.height;
            if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#ecc45c'; ctx.lineWidth = ratio; ctx.stroke();
    }
    if (!fresh) return;
    const rows = Math.min(waterfall.height, waterfallClock.rows(now, $('waterfall-speed').value, ratio));
    waterfallTimeline.advance(rows, waterfall.height, utc);
    if (!rows) return;
    if (rows < waterfall.height) wctx.drawImage(waterfall, 0, 0, waterfall.width, waterfall.height - rows, 0, rows, waterfall.width, waterfall.height - rows);
    const indexAt = waterfallSamples.push(rows, levels.raw, utc, centerHz, measured, colorBounds.min, waterfallRange, levels.display);
    waterfallRow.paint(wctx, waterfall.width, rows, palette, indexAt);
    waterfallMotion.push(rows, ratio);
    paintWaterfallTimeline(timeCanvas, waterfallTimeline, ratio);
}

// Nur die FFT-Anzeige umstellen; USB, Demodulation und Wasserfallhistorie laufen weiter.
function changeSpectrumResolution() {
    const size = Number($('spectrum-resolution').value);
    if (size === spectrum.size) return;
    spectrum.size = size;
    spec = new Float32Array(spectrum.size); scanSpectrum = new Float32Array(spectrum.size);
    // Bei gestopptem Empfang bleibt die letzte vollstaendige Messung zoombar.
    if (!levels.initialized) {
        levels = new ScopeLevels(spectrum.size);
        smooth = levels.smooth;
    }
    // Bei gleichem USB-Block auch den Pegelmesser mit der neuen FFT versorgen.
    if (levels.initialized && state.playing && !isKiwi() && spectrum.sampleVersion === lastSpectrumVersion) {
        spectrum.getSpectrum(spec);
    }
}

function shiftHistory(deltaHz) {
    // Nur ohne gemeinsamen Frequenzbereich ist die gesamte Messung unbrauchbar.
    if (Math.abs(deltaHz) >= (isKiwi() ? state.rf.reference() : Number($('sample-rate').value))) clearCharts();
}

function wireChart(canvas) {
    const tuneChart = hz => tune(hz, { fromChart:true });
    let drag = null;
    let frame = null;
    const applyDrag = () => {
        frame = null;
        if (!drag?.moved) return;
        if (drag.filter) return rfPassband.resize(drag.filter, drag.x - drag.startX);
        const hz = panFrequency(drag.hz, drag.x - drag.startX, drag.width, drag.span, drag.step);
        if (hz !== state.hz) tuneChart(hz);
    };
    canvas.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || drag) return;
        const rect = canvas.getBoundingClientRect();
        drag = { id: event.pointerId, pointerType: event.pointerType, startX: event.clientX, x: event.clientX, hz: state.hz, center: plotCenter(), width: rect.width, left: rect.left, span: plotSpan(canvas.id), step: stepSize(), moved: false };
        if (canvas.id === 'waterfall') {
            drag.startY = event.clientY;
            drag.target = radioDial.target((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
            if (drag.target && event.ctrlKey) { drag = null; return; }
        }
        // Senderbeschriftungen in der Radioskala behalten ihren eigenen Klick.
        if (!drag.target) drag.filter = rfPassband.begin(canvas, (event.clientX-rect.left)/rect.width, event.pointerType==='touch');
        if (drag.filter) canvas.focus({preventScroll:true});
        else canvas.classList.add('panning');
        canvas.setPointerCapture(event.pointerId);
        event.preventDefault();
    });
    const move = event => {
        drag.x = event.clientX;
        if (drag.filter || Math.abs(drag.x - drag.startX) >= 4) drag.moved = true;
        if (drag.moved && frame === null) frame = workspaceFrame(applyDrag);
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        if (frame !== null) cancelWorkspaceFrame(frame);
        frame = null;
        if (drag.filter) {
            rfPassband.resize(drag.filter, cancel ? 0 : event.clientX-drag.startX);
            rfPassband.finish(drag.filter);
        } else if (!cancel) {
            drag.x = event.clientX;
            if (Math.abs(drag.x - drag.startX) >= 4) drag.moved = true;
            if (drag.moved) applyDrag();
            else if (drag.target) {
                if (Math.abs(event.clientY - drag.startY) < 4) {
                    tunePreset({ ...drag.target, fromChart:true });
                }
            } else tuneChart(pointFrequency(drag.center, (event.clientX - drag.left) / drag.width, drag.span, drag.step));
        }
        drag = null; canvas.classList.remove('panning');
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    canvas.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault(); tuneChart(state.hz + (event.key === 'ArrowRight' ? 1 : -1) * stepSize());
        }
    });
}

function spectrumBounds() {
    const min = levels.floor - 5 + state.levelOffset;
    return resolveLevelBounds(state.spectrumMin, state.spectrumMax, { min, max: min + levels.range });
}

function updateScopeAxes() {
    const bounds = spectrumBounds();
    const signature = `${bounds.min}/${bounds.max}`;
    if (signature === levelAxisSignature) return;
    levelAxisSignature = signature;
    $('signal-axis').querySelectorAll(':scope > span').forEach((label, index) => {
        label.textContent = Math.round(bounds.max - (bounds.max - bounds.min) * index / 4);
    });
    rfLevelScale?.refresh();
}

function wireStationBands() {
    const area = $('station-area');
    const openBands = wireBandPicker($('station-band'), $('band-picker'),
        () => stationAreas.get(area.value)?.members || [...stationBands.values()].filter(band => !band.catalog),
        band => tuneStationBand(band).catch(error => showMessage(error.message, true)), bandMuf);
    area.addEventListener('change', () => {
        $('band-search').value = '';
        if (isCatalog(area.value)) {
            $('station-spectrum').checked = false;
            chooseStationBand(area.value);
            return;
        }
        if (area.value === 'all') {
            // Auch nach Abbruch der Bandwahl oder dem Leeren einer Suche
            // darf der vorherige Bereich nicht wieder aktiv werden.
            setStationBands('all', 'all');
            if (beforeStationSearch) Object.assign(beforeStationSearch, stationSelection);
            stationFocusHz = null;
            renderStations();
            persistPreferences();
        } else displayStationBand();
        openBands();
    });
}

async function tuneStationBand(band) {
    // Beim Beenden einer Suche hat der zuvor gemerkte Filter Vorrang.
    $('station-spectrum').checked = false;
    chooseStationBand(band.group, band);
    if (band.allBands) return;
    if (band.catalog && band.low > MAX_HZ) {
        $('band-status').textContent = t('Nur Verzeichnis, außerhalb des Abstimmbereichs');
        return;
    }
    const hz = bandCenter(band);
    if (!canTuneFrequency(hz)) return;
    // Die Betriebsart setzt die Filterbreite und kann die Abtastrate aendern.
    if (band.mode) {
        changeMode(band.mode);
        if (state.mode !== band.mode) return;
    }
    const settings = bandSettings(band, state.rf.reference(), rfZoom.spectrum.maxFactor());
    rfZoom.spectrum.setZoom(settings.zoom, { center: true });
    await tune(hz, { kind: band.id });
    if (state.hz !== hz || stationSelection.band !== band.id) return;
    const notice = (settings.partial ? t(' · Band breiter als Empfangsausschnitt: zum Erkunden ziehen.') : '') +
        (!settings.mode && band.group !== 'frequency' ? t(' · Nur Spektrum; kein passender Decoder eingebaut.') : '');
    $('band-status').textContent = notice.replace(/^ · /, '');
    renderStations();
}

function updateScopeControls() {
    const band = $('waterfall-gradient');
    band.setAttribute('aria-valuenow', String(state.contrast));
    band.setAttribute('aria-valuetext', tr`${state.contrast} Prozent Kontrast`);
    band.style.setProperty('--contrast-position', `${(200 - state.contrast) / 150 * 100}%`);
    $('contrast-output').textContent = `${state.contrast} %`;
}

function setContrast(value) {
    const contrast = Math.max(50, Math.min(200, Math.round(value)));
    if (contrast === state.contrast) return;
    state.contrast = contrast; updateScopeControls(); persistPreferences();
}

function wireFrequencyEditor() {
    const digits = $('frequency-digits'), editor = $('frequency-editor'), input = $('frequency');
    let editing = false;
    const open = () => {
        if (editing) return;
        editing = true;
        input.value = formatMHz(state.hz);
        input.removeAttribute('aria-invalid');
        digits.hidden = true; editor.hidden = false;
        input.focus(); input.select();
    };
    const finish = (commit, focusDigits) => {
        if (!editing) return;
        const hz = Number(input.value.trim().replace(',', '.')) * 1e6;
        const maxHz = activeMaxHz();
        if (commit && (!Number.isFinite(hz) || hz < MIN_HZ || hz > maxHz)) {
            input.setAttribute('aria-invalid', 'true');
            showMessage(frequencyWarning(maxHz), true);
            if (focusDigits) input.focus();
            return;
        }
        const wasInvalid = input.hasAttribute('aria-invalid');
        editing = false; // Vor dem Ausblenden: blur darf nicht nochmals abstimmen.
        editor.hidden = true; digits.hidden = false;
        input.removeAttribute('aria-invalid');
        if (commit) tune(hz); else input.value = formatMHz(state.hz);
        if (wasInvalid) showMessage('');
        if (focusDigits) digits.querySelector('.selected')?.focus();
    };
    digits.addEventListener('contextmenu', (event) => { event.preventDefault(); open(); });
    digits.addEventListener('keydown', (event) => {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        if (event.key === 'F2' || event.key === ' ') { event.preventDefault(); open(); }
    });
    workspaceOn(document,'keydown', (event) => {
        if (!['f', 'F'].includes(event.key) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
        // Global in allen Fenstern; nur Texteingaben und modale Dialoge aussparen.
        const target = event.target;
        const field = target?.closest('input, textarea, [role="textbox"]');
        if (target?.isContentEditable || (field && !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color'].includes(field.type)) || (target?.ownerDocument || document).querySelector('dialog[open]')) return;
        if (editing) return;
        event.preventDefault();
        const panel = digits.closest('.dock-panel');
        if (panel?.classList.contains('is-collapsed')) panel.querySelector('.panel-toggle')?.click();
        digits.querySelector('.selected')?.focus();
    });
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault(); finish(event.key === 'Enter', true);
        }
    });
    input.addEventListener('blur', () => finish(true, false));
}

function updateUsbDeviceLabel() {
    const device = usbProvider.device;
    const name = usbProvider.kind === 'sdrplay' ? 'SDRplay RSPduo' : 'RTL-SDR';
    $('usb-device').textContent = device ? name + (device.serialNumber ? ' · ' + device.serialNumber : '') : t('USB · kein Gerät ausgewählt');
}

// Vor der USB-Geraetewahl darf auch eine RSPduo-Frequenz vorgewaehlt werden.
function activeMaxHz() {
    if ($('source').value !== 'usb') return MAX_HZ;
    const kind = usbProvider.kind || ($('usb-receiver').value === 'sdrplay' ? 'sdrplay' : null);
    return receiverMaximum(kind,$('rsp-tuner').value,$('rsp-antenna').value);
}

function updateReceiverControls() {
    const remote = isKiwi();
    sourceMenu?.render();
    state.kiwiControls?.refresh();
    $('kiwi-receiver-info').hidden = !remote;
    renderKiwiThroughput($('kiwi-throughput'), remote && state.playing ? kiwi : null);
    $('kiwi-receiver-info').textContent = selectedKiwi()?.name || '';
    $('kiwi-receiver-info').dataset.help = kt('help');
    for (const button of modeButtons) button.disabled = remote && !KIWI_MODES.includes(button.dataset.mode);
    $('dab-search').disabled = remote;
    $('dvb-search').disabled = remote;
    if (remote) $('dvb-channel').disabled = true;
    $('signal-controls').hidden = remote;
    for (const id of ['stereo', 'deemphasis', 'squelch']) $(id).closest('label.select-control, .control-row, .control-stack')?.classList.toggle('kiwi-unavailable', remote);
    $('receiver-controls').hidden = !state.playing;
    const rsp = receiverSource() === 'sdrplay', demo = $('source').value === 'demo';
    updateReceiverTitle();
    $('rsp-throughput-row').hidden = !rsp;
    $('rtl-throughput').hidden = remote || rsp || demo;
    $('usb-device-row').hidden = demo || remote;
    $('rsp-controls').hidden = !rsp || remote;
    $('rtl-input-controls').hidden = $('rtl-gain-controls').hidden = rsp || demo || remote;
    $('hardware-row').hidden = demo;
    const demoTv = demo && state.mode === 'DVB';
    const rate = $('sample-rate').value, rates = remote ? [String(KIWI_SPAN)] : demoTv ? [String(DVB_RATE)] : rsp ? RSP_RATES : RTL_RATES;
    $('sample-rate').value = remote ? String(KIWI_SPAN) : demoTv || (rsp && state.mode === 'DVB') ? String(DVB_RATE) : ['ADS-B','AIS'].includes(state.mode) ? '2400000' : state.mode === 'DAB' ? '2048000' : rates.includes(rate) ? rate : '2048000';
    $('sample-rate').disabled = remote || ['DAB','DVB','ADS-B','AIS'].includes(state.mode);
    $('direct-sampling').disabled = rsp || ['DAB','DVB','ADS-B','AIS'].includes(state.mode);
    const tuner = $('rsp-tuner').value;
    $('rsp-antenna').disabled = tuner !== '1';
    if (tuner !== '1') $('rsp-antenna').value = 'sma';
    $('rsp-am-notch').disabled = tuner !== '1';
    $('rsp-bias').disabled = tuner !== '2';
    if (tuner !== '2') $('rsp-bias').checked = false;
    $('rsp-gr').disabled = $('rsp-agc').checked;
    updateRspLna();
    state.rf?.refresh();
    updateUsbDeviceLabel();
}

// Beim Drehen ist nur die LNA-Grenze frequenzabhaengig.
function updateRspLna() {
    const tuner = $('rsp-tuner').value;
    const maximum = rspLnaMax(state.hz, tuner, tuner === '1' ? $('rsp-antenna').value : 'sma');
    for (const option of $('rsp-lna').options) option.disabled = Number(option.value) > maximum;
    if (Number($('rsp-lna').value) > maximum) {
        $('rsp-lna').value = String(maximum);
    }
}

function updateReceiverTitle() {
    const title = $('receiver-kind');
    title.hidden = !state.playing;
    title.textContent = !state.playing ? '' : isKiwi() ? 'KiwiSDR' : $('source').value === 'demo' ?
        t('Testsignal') : receiverSource() === 'sdrplay' ? 'RSPduo' : 'RTL-SDR';
}

function wireControls() {
    $('usb-select-device').addEventListener('click', selectUsbReceiver);
    for (const id of ['rsp-tuner', 'rsp-antenna', 'rsp-lna', 'rsp-gr', 'rsp-agc', 'rsp-bias', 'rsp-fm-notch', 'rsp-dab-notch', 'rsp-am-notch']) {
        $(id).addEventListener('change', async () => {
            updateReceiverControls();
            if (id === 'rsp-antenna' && state.hz > activeMaxHz()) {
                showMessage(frequencyWarning(activeMaxHz()), true);
                $('rsp-antenna').value = 'sma';
                updateReceiverControls();
                return;
            }
            try { await radio.setParameter('rsp_config', Date.now()); } catch (error) { showMessage(error.message, true); }
            persistPreferences();
        });
    }

    $('peak-hold').addEventListener('change', () => { levels.setPeakDuration(Number($('peak-hold').value)); });
    renderDigits = initDigits($('frequency-digits'), () => state.hz, hz => tune(hz), step => {
        if (state.step === step) return;
        state.step = step;
        setAxes();
        persistPreferences();
    }, state.step, tuningBands);
    $('connect').addEventListener('click', toggleReceiver);
    for (const event of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
        workspaceOn(document,event, resumeReceiverAudio, true);
    }
    $('usb-start-confirm').addEventListener('click', () => {
        $('usb-start-dialog').close();
        $('connect').click();
    });
    $('all-panels').addEventListener('change', updateReceptionPanels);
    $('news-ticker-enabled').addEventListener('change', updateModeSettings);
    wireFrequencyEditor();
    modeButtons.forEach(button => button.addEventListener('click', () => {
        if (isFtMode(button.dataset.mode) && isFtMode(state.mode)) return;
        if (button.dataset.mode === 'HFDL') {
            const hz = hfdlFrequencies.find(f => f<=state.hz && state.hz<f+3000) ?? 8942000;
            tune(hz,{mode:'HFDL',autoFilterHz:3000});
            return;
        }
        if (button.dataset.mode === 'APRS') {
            const channel = aprsChannels.find(r => Math.abs(r.khz*1000-state.hz) <= r.width/2);
            const hz = channel ? channel.khz*1000 : isKiwi() ? 10147600 : 144800000;
            tune(hz,{mode:'APRS',autoFilterHz:defaultFilterWidth('APRS',hz)});
            return;
        }
        if (button.dataset.mode === 'NAVTEX' && receiverSource() === 'demo') {
            tune(518000,{mode:'NAVTEX'});
            return;
        }
        if (button.dataset.mode === 'DGNSS' && receiverSource() === 'demo') {
            tune(state.hz === 284000 ? 284000 : 293500,{mode:'DGNSS'});
            return;
        }
        if (button.dataset.mode === 'AIS') {
            tune(162e6,{mode:'AIS',autoFilterHz:100000});
            return;
        }
        if (button.dataset.mode === 'ADS-B') {
            tune(Math.abs(state.hz-978e6)<=1e6 ? 978e6 : 1090e6,{mode:'ADS-B'});
            return;
        }
        if (button.dataset.mode === 'DCF77') {
            tune(dcfFrequency,{mode:'DCF77'});
            return;
        }
        if (button.dataset.mode === 'WFAX' && receiverSource() === 'demo') {
            tune(7878100,{mode:'WFAX'});
            return;
        }
        if (button.dataset.mode === 'SSTV' && receiverSource() === 'demo') {
            tune(14230000,{mode:'SSTV'});
            return;
        }
        if (button.dataset.mode === 'RTTY' && receiverSource() === 'demo') {
            tune(147300,{mode:'RTTY'});
            return;
        }
        changeMode(button.dataset.mode);
        if (button.dataset.mode === 'DVB' && state.mode === 'DVB' && (receiverSource() === 'demo' || state.hz < 470e6 || state.hz >= 694e6)) tune(dvbChannels[0].hz);
    }));
    wireModeShortcuts(modeButtons, layout);
    $('agc').addEventListener('change', async () => {
        $('gain').disabled = $('agc').checked;
        $('gain-value').textContent = $('agc').checked ? t('Automatisch') : `${$('gain').value} dB`;
        try { await radio.setGain($('agc').checked ? null : Number($('gain').value)); } catch (e) { showMessage(e.message, true); }
    });
    $('gain').addEventListener('input', () => { $('gain-output').textContent = `${$('gain').value} dB`; $('gain-value').textContent = `${$('gain').value} dB`; });
    $('gain').addEventListener('change', async () => { try { await radio.setGain(Number($('gain').value)); } catch (e) { showMessage(e.message, true); } });
    wireCustomWidth($('bandwidth'));
    wireCustomWidth($('favorite-bandwidth'));
    $('bandwidth').addEventListener('change', () => { state.bandwidthSelected = true; applyBandwidth(); });
    $('stereo').addEventListener('change', () => { const params = modeParameters(demodulator.getMode()); params.setStereo($('stereo').checked); demodulator.setMode(params.mode); });
    $('volume').addEventListener('input', () => { demodulator.setVolume(Number($('volume').value) / 100); $('volume-output').textContent = `${$('volume').value} %`; });
    $('audio-mute').addEventListener('click', () => { setMuted(!audioPlayer.getMuted()); persistPreferences(); });
    wireMuteShortcut($('audio-mute'));
    $('ad-mute').addEventListener('change', () => { adMute.setEnabled($('ad-mute').checked); persistPreferences(); });
    $('direct-sampling').addEventListener('change', async () => {
        const selected = $('direct-sampling').value;
        state.rf.refresh();
        try { await radio.setDirectSamplingMethod(selected === 'q' ? DirectSampling.Q : selected === 'i' ? DirectSampling.I : DirectSampling.Off); }
        catch (e) { showMessage(e.message, true); }
    });
    $('ppm').addEventListener('change', async () => { try { await radio.setFrequencyCorrection(Number($('ppm').value) || 0); } catch (e) { showMessage(e.message, true); } });
    $('bias-tee').addEventListener('change', async () => { try { await radio.enableBiasTee($('bias-tee').checked); } catch (e) { showMessage(e.message, true); } });
    $('squelch').addEventListener('input', updateSquelch);
    for (const id of ['deemphasis', 'cw-tone']) $(id).addEventListener('change', updateAudioOptions);
    $('buffers-per-second').addEventListener('change', async () => {
        try { await radio.setOptions({ buffersPerSecond: Number($('buffers-per-second').value) }); }
        catch (e) { showMessage(e.message, true); }
    });
    const favoriteDialog = $('favorite-dialog');
    $('favorite-mode').addEventListener('change', updateFavoriteBandwidth);
    $('save-preset').addEventListener('click', () => openFavoriteDialog());
    for (const id of ['favorite-name', 'favorite-frequency']) $(id).addEventListener('input', () => $(id).setCustomValidity(''));
    favoriteDialog.querySelector('form').addEventListener('submit', (event) => {
        if (event.submitter?.value !== 'save' || !favoriteDraft) return;
        const name = $('favorite-name').value.trim();
        if (!name) {
            event.preventDefault(); $('favorite-name').setCustomValidity(t('Bitte einen Namen eingeben.')); $('favorite-name').reportValidity(); return;
        }
        const hz = Number($('favorite-frequency').value.trim().replace(',', '.')) * 1e6;
        if (!Number.isFinite(hz) || hz < MIN_HZ || hz > MAX_HZ) {
            event.preventDefault(); $('favorite-frequency').setCustomValidity(frequencyWarning(MAX_HZ)); $('favorite-frequency').reportValidity(); return;
        }
        const preset = { name: name.slice(0, 32), hz: Math.round(hz), mode: $('favorite-mode').value,
            hardwareBandwidth: Number($('favorite-hardware-bandwidth').value), rxBandwidth: Number($('favorite-bandwidth').value) };
        if ((preset.mode === 'DAB' || preset.mode === 'DVB') && preset.mode === favoriteDraft.preset.mode && preset.hz === favoriteDraft.preset.hz && Number.isInteger(favoriteDraft.preset.service)) preset.service = favoriteDraft.preset.service;
        if (preset.mode === 'RTTY' && favoriteDraft.preset.rttySettings) preset.rttySettings = { ...favoriteDraft.preset.rttySettings, bandwidthHz:preset.rxBandwidth };
        const items = saveStationFavorite(state.custom, preset, favoriteDraft.original, state.favoriteSort, favoriteBandPlan());
        if (!items) { event.preventDefault(); return; }
        if (!writeLocal('websdr-presets', items)) {
            event.preventDefault();
            $('favorite-name').setCustomValidity(t('Die Einstellungen können in diesem Browser nicht lokal gespeichert werden.'));
            $('favorite-name').reportValidity();
            $('favorite-name').setCustomValidity('');
            return;
        }
        state.custom = items;
        favoriteDraft.index = items.indexOf(preset);
    });
    favoriteDialog.addEventListener('close', () => {
        const index = favoriteDraft?.index;
        favoriteDraft = null;
        renderPresets(index); renderStations(); radioDial.refresh();
        if (!Number.isInteger(index)) $('save-preset').focus({ preventScroll: true });
    });
    const headers = $('station-columns').querySelectorAll('button');
    for (const header of headers) header.addEventListener('click', () => {
        const key = header.dataset.sort;
        stationSort.direction = stationSort.key === key ? -stationSort.direction : 1;
        stationSort.key = key;
        stationSortHeaders();
        renderStations();
        persistPreferences();
    });
    new MutationObserver(() => {
        lastStationHz = null;
        renderStations();
    }).observe($('panel-content-stations'), { attributes: true, attributeFilter: ['hidden'] });
    const tuneRepeater = preset => {
        if (!preset || !canTuneFrequency(preset.hz)) return false;
        tunePreset(preset).catch(error => showMessage(error.message, true));
        return true;
    };
    $('stations').addEventListener('pointerover', event => {
        if (event.pointerType !== 'mouse') return;
        const row = event.target.closest('.station-row');
        if (!row || row.contains(event.relatedTarget)) return;
        if (performanceDiagnostics.active) {
            performanceDiagnostics.record('Senderliste · Wartezeit Mausereignis', performance.now() - event.timeStamp);
        }
        if (state.playing) displayClock.prioritizeInput();
    }, { passive:true });
    initStationMenu($('stations'), $('station-menu'), $('station-search'), stationList.rowFor,
        row => openFavoriteDialog(null, row), tuneRepeater, () => state.tunedStation, canTuneFrequency);
    wireRepeaterShortcut(() => tuneRepeater(toggleRepeater(state, stationResults)));
    $('station-search').addEventListener('input', searchStations);
    wireStationTyping($('station-search'));
    wireSearchEscape([$('station-search'), $('ft8-search')]);
    $('station-search').addEventListener('keydown', event => tuneStationSearch(event).catch(error => showMessage(error.message, true)));
    $('station-spectrum').addEventListener('change', renderStations);
    $('station-radius').addEventListener('change', () => {
        radioDial.refresh();
        renderStations();
    });
    bandMuf = initBandMuf({ desktop:layout.desktop, dot:$('station-muf'), locator:$('band-locator'),
        stationButton:$('station-map'), refreshStations:renderStations, selectStation:selectMapStation,
        stationTime:()=>stationTime, hfdlActivity,
        aprsButton:$('aprs-map'), aisButton:$('ais-map'), adsbButton:$('adsb-map'), inspectAircraft:adsb.requestDetails,
        ftButton:$('ft8-map'), ftSearch:$('ft8-search'), selectFtCall:ft8.selectCall });
    bandMuf.updateStations(stationResults);
    displayStationBand();
    wireStationBands();
    $('station-now').addEventListener('change', () => {
        const saved = stationList.anchor();
        updateStationSchedule();
        renderStations({ saved });
        radioDial.refresh();
    });
    for (const id of ['station-date', 'station-time']) {
        $(id).addEventListener('input', () => { state.followNow = false; });
        $(id).addEventListener('change', () => { state.followNow = false; renderStations(); radioDial.refresh(); });
    }
    $('station-reset-time').addEventListener('click', () => {
        state.followNow = true;
        syncStationClock(new Date());
        renderStations(); radioDial.refresh(); persistPreferences();
    });
    for (const canvas of [$('spectrum'), $('waterfall')]) {
        const zoom = rfZoom[canvas.id];
        canvas.addEventListener('wheel', (event) => {
            event.preventDefault();
            const change = wheelZoomDelta(event);
            if (change) zoom.zoomBy(change);
        }, { passive: false });
        canvas.addEventListener('keydown', (event) => {
            if (!['+', '=', '-', 'Home'].includes(event.key)) return;
            event.preventDefault();
            if (event.key === 'Home') zoom.animateTo(0);
            else zoom.zoomBy(event.key === '-' ? -.25 : .25);
        });
    }
    const band = $('waterfall-gradient');
    wireVerticalScale(band, { get: () => state.contrast, set: setContrast, fromDrag: contrastFromDrag, home: 50, end: 200, reset: 100, step: 5 });
    rfLevelScale = wireLevelScale($('signal-axis'), {
        get: spectrumBounds,
        set: bounds => { state.spectrumMin = bounds.min; state.spectrumMax = bounds.max; updateScopeAxes(); persistPreferences(); },
        reset: () => { state.spectrumMin = state.spectrumMax = null; state.levelOffset = 0; updateScopeAxes(); persistPreferences(); },
        capture: () => ({ min: state.spectrumMin, max: state.spectrumMax }),
        restore: bounds => { state.spectrumMin = bounds.min; state.spectrumMax = bounds.max; updateScopeAxes(); persistPreferences(); }
    });
    $('band-locator').addEventListener('input', () => {
        updateLocator();
        updateStationBands(); refreshFavoriteBands(); radioDial.refresh(); renderStations();
    });
    $('band-radius').addEventListener('input', () => {
        stationRange = locatorRange($('band-locator').value, $('band-radius').value);
        radioDial.refresh(); renderStations();
    });
    wireChart($('spectrum'));
    wireChart($('waterfall'));
    workspaceOn(window,'resize', paintCharts);
    radio.addEventListener('radio', handleRadioEvent);
}

function handleRadioEvent(event) {
    if (event.detail.type === 'error') {
        state.lastRadioError = event.detail.exception || new Error(t('USB-Verbindung unterbrochen'));
        dabScanner.fail(state.lastRadioError);
        // Startfehler meldet bereits der aufrufende Verbindungsdialog.
        if (state.startingRadio) return;
        if (!radio.isPlaying()) { state.playing = false; status(t('Verbindung verloren')); }
        const message = tr`Empfangsfehler: ${state.lastRadioError.cause?.message || state.lastRadioError.message}`;
        if (radio.isPlaying()) showMessage(message, true); else showMessage.hold(message);
    }
    if (event.detail.type === 'stopped') {
        cancelDabSearch(); state.playing = false;
        if (state.lastRadioError && !state.startingRadio) showMessage.hold(tr`Empfangsfehler: ${state.lastRadioError.cause?.message || state.lastRadioError.message}`);
        // Beim Geraetewechsel den bereits freigeschalteten AudioContext behalten.
        if (state.switchingUsb) audioPlayer.reset(); else audioPlayer.stop().catch(error =>
            consoleDiagnostics.error('audio-stop', 'Audioausgabe konnte nicht beendet werden.', { error: error.message || String(error), stack: error.stack }));
        dab.setRunning(false); dvb?.setRunning(false); updateDab({ reset: true }); dabView?.setMode(state.mode === 'DAB', false);
        if (state.switchingUsb) status(t('Verbindet …'), 'busy'); else status(t('Nicht verbunden'));
    }
}

function setMuted(muted) {
    manualMuted = Boolean(muted);
    adMute.release();
    renderMuteState();
}

function renderMuteState() {
    const muted = manualMuted || adMute.active;
    audioPlayer.setMuted(muted);
    if (!muted) resumeReceiverAudio();
    rc28?.updateLeds(muted);
    $('audio-mute').setAttribute('aria-pressed', String(audioPlayer.getMuted()));
    $('ad-mute').checked = adMute.enabled;
    $('ad-mute').dataset.helpDetail = adMute.active
        ? tr`Werbung stumm bis ${new Date(adMute.until).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`
        : '';
}

function currentReceiverControls() {
    const controls = {};
    for (const [id, fallback] of Object.entries(controlDefaults)) {
        if (['zoom', 'contrast'].includes(id)) continue;
        const field = $(id);
        if (id === 'bandwidth') controls[id] = field.value === 'auto' ? null : Number(field.value);
        else controls[id] = typeof fallback === 'boolean' ? field.checked : typeof fallback === 'number' ? Number(field.value) : field.value;
    }
    return controls;
}

function currentPreferences() {
    const controls = currentReceiverControls();
    rememberStationView(controls);
    const selection = beforeStationSearch || stationSelection;
    controls['station-area'] = selection.area;
    controls['station-band'] = selection.band;
    Object.assign(controls, selection.filters);
    controls.zoom = rfZoom.spectrum.getZoom(); controls.contrast = state.contrast;
    Object.assign(controls,plotPreferences);
    if (scanOrigin) controls['dab-service'] = scanOrigin.service;
    if (dvb?.origin()) controls['dvb-service'] = String(dvb.savedService() ?? '');
    return normalizePreferences({ hz: scanOrigin?.hz ?? dvb?.origin() ?? state.hz, dvbChannels:dvb?.found ?? preferences.dvbChannels, mode: state.mode, step: state.step, followNow: state.followNow, controls, muted: manualMuted, adMuteEnabled: adMute.enabled, favoriteSort: state.favoriteSort, trafficFilter: trafficFilter.value(), dabChannels: foundDabChannels, scope: { levelOffset: state.levelOffset, spectrumMin: state.spectrumMin, spectrumMax: state.spectrumMax, audioMin: state.audioMin, audioMax: state.audioMax, frequencyOffset: state.frequencyOffset },
        kiwiWaterfallHz: isKiwi() ? state.rf.reference() : undefined,
        autoFilterHz: $('bandwidth').filterRange?.preferred,
        rc28: preferences.rc28, kiwiReceivers, kiwiProfiles: preferences.kiwiProfiles, kiwiSelection: kiwiPicker?.selection() ?? preferences.kiwiSelection,
        stationProfiles: stationProfiles.value, adsbSort: preferences.adsbSort,
        receiverProfiles: isKiwi() ? receiverProfiles.value : receiverProfiles.snapshot(controls, state.mode),
        audioFilter: audioFilterFavorites?.savedFilter() ?? audioPlayer.filter.config, audioFilterFavorites: audioFilterFavorites?.snapshot() ?? preferences.audioFilterFavorites,
        audioFilterFavoriteSort: audioFilterFavorites?.sort() ?? preferences.audioFilterFavoriteSort,
        details: { filters: preferences.details.filters, audioFilterFavorites: $('audio-filter-favorites').open,
            rdsMusic: $('rds-music-details').open, rdsWeather: $('rds-weather-details').open, rdsTraffic: $('rds-traffic-details').open }
    });
}
function persistPreferences() {
    if (!preferencesReady) return;
    clearTimeout(dialSave);
    if (!writeLocal(preferencesKey, currentPreferences())) showMessage(t('Die Einstellungen können in diesem Browser nicht lokal gespeichert werden.'), true);
}

function rememberStationView(controls, nextKey) {
    const scroll = $('station-scroll');
    const previous = stationProfiles.value.devices[stationProfiles.active];
    stationProfiles.remember({
        controls: {...controls,'station-area':stationSelection.area,'station-band':stationSelection.band},
        pendingArea: controls['station-area']!==stationSelection.area ? controls['station-area'] : undefined,
        automatic: stationSelection.automatic, before: beforeStationSearch,
        sort: stationSort, followNow: state.followNow,
        scrollTop: stationScrollTop ?? (scroll.clientHeight && stationResults.length ? scroll.scrollTop : previous?.scrollTop)
    }, nextKey);
}

function switchStationReceiver(legacy) {
    const controls = currentReceiverControls();
    const key = stationReceiverKey(controls,receiverProfiles.value.selected);
    // Nur beim Programmstart ein gespeichertes Profil laden. Im laufenden
    // Betrieb bleiben auch Suchkontext, Sortierung und offene Bandwahl intakt.
    if (stationProfiles.active) {
        if (stationProfiles.active!==key) {
            rememberStationView(controls,key);
            stationScrollTop = stationProfiles.value.devices[key].scrollTop;
        }
        updateStationBands();
        radioDial?.refresh();
        renderStations({ keepPosition:true });
        return;
    }
    const view = stationProfiles.select(key,legacy);
    for (const [id,value] of Object.entries(view.controls)) {
        if (typeof value==='boolean') $(id).checked = value;
        else $(id).value = value;
    }
    state.followNow = view.followNow;
    syncStationClock(new Date());
    updateStationSchedule();
    Object.assign(stationSort,view.sort);
    stationSortHeaders();
    stationScrollTop = view.scrollTop;
    stationFocusHz = lastStationHz = lastStationKey = lastStationSearch = undefined;
    beforeStationSearch = view.before;
    lockSearchFilters(!!view.before && !view.before.alternatives);
    updateStationBands();
    setStationBands(view.controls['station-area'],view.controls['station-band']);
    if (view.automatic) stationSelection.automatic = true;
    if (view.pendingArea && stationAreas.has(view.pendingArea)) {
        $('station-area').value = view.pendingArea;
        displayStationBand();
    }
    // Bei aelteren Einstellungen ist nur die Auswahl vor der Suche gespeichert.
    if (!view.before && view.controls['station-search'].trim()) searchStations();
}

function restorePreferences() {
    $('source').value = preferences.controls.source;
    $('usb-receiver').value = preferences.controls['usb-receiver'];
    updateReceiverControls();
    for (const [id, value] of Object.entries(preferences.controls)) {
        if (['bandwidth', 'zoom', 'contrast'].includes(id)) continue;
        if (typeof value === 'boolean') $(id).checked = value; else $(id).value = String(value);
    }
    updateLocator();
    switchStationReceiver(preferences);
    updateReceiverControls();
    // Vor 2.5.0.21 war die aktuelle Abtastrate zugleich die Bezugsbreite des Zooms.
    if (state.rf.automatic() && storedPreferences?.controls?.['hardware-bandwidth'] == null) {
        const scale = state.rf.reference() / Number($('sample-rate').value);
        state.zoom = Math.min(state.rf.maxFactor(), state.zoom * scale);
        state.frequencyOffset = (state.frequencyOffset || 0) / scale;
    }
    changeMode(isKiwi() && !KIWI_MODES.includes(preferences.mode) ? 'AM' : preferences.mode, preferences.controls.bandwidth, state.hz, undefined, preferences.autoFilterHz);
    updateSquelch();
    $('frequency').value = formatMHz(state.hz);
    $('gain').disabled = $('agc').checked;
    $('gain-value').textContent = $('agc').checked ? t('Automatisch') : `${$('gain').value} dB`;
    $('gain-output').textContent = `${$('gain').value} dB`;
    $('volume-output').textContent = `${$('volume').value} %`;
    demodulator.setVolume(Number($('volume').value) / 100);
    setMuted(preferences.muted);
    updateScopeControls();
    updateStationSchedule();
    $('audio-filter-favorites').open = preferences.details.audioFilterFavorites;
    for (const [id, key] of [['music', 'rdsMusic'], ['weather', 'rdsWeather'], ['traffic', 'rdsTraffic']]) $('rds-' + id + '-details').open = preferences.details[key];
    // Nur Parameter vorladen. USB und Audio starten weiterhin aus einem Klick.
    $('connect').disabled = true;
    const direct = $('direct-sampling').value;
    return Promise.all([
        radio.setSampleRate(Number($('sample-rate').value)),
        radio.setGain($('agc').checked ? null : Number($('gain').value)),
        radio.setFrequencyCorrection(Number($('ppm').value)),
        radio.enableBiasTee($('bias-tee').checked),
        radio.setOptions({ buffersPerSecond: Number($('buffers-per-second').value) }),
        radio.setDirectSamplingMethod(direct === 'q' ? DirectSampling.Q : direct === 'i' ? DirectSampling.I : DirectSampling.Off),
        tuner.set(state.hz)
    ]).catch((error) => showMessage(tr`Einstellungen konnten nicht angewendet werden: ${error.message}`, true)).finally(() => status(t('Nicht verbunden')));
}

const displayClock = new DisplayClock();
function loop(time) {
    if (kiwi && !kiwi.closed) kiwi.trace.frame();
    // Beim Andocken haben Zeiger und Layout Vorrang vor den aufwendigen Canvas-Zeichnungen.
    const visible = workspaceVisible() && !document.querySelector('.dock-layout.dragging');
    const pan = visible && state.pan?.advance(time);
    if (state.pan?.done) state.pan = null;
    const moving = visible && (rfZoom.spectrum.advance(time) || pan);
    const drawing = visible && displayClock.ready(time);
    const measuring = performanceDiagnostics.active;
    if (measuring) performanceDiagnostics.frame(time, drawing);
    if (moving || drawing) paintCharts();
    if (visible) waterfallMotion.frame(time, waterfallClock.speed, state.playing);
    if (moving || drawing) {
        rfPassband.refresh();
        for (const cursor of rfCursors) cursor.refresh();
        if (drawing && measuring) performanceDiagnostics.mark('Signal + Wasserfall');
    }
    if (drawing) {
        if (state.mode === 'RTTY') rtty.paint(time);
        audioView.paint(time, Date.now());
        if (measuring) performanceDiagnostics.mark('Audioanzeige + FFT');
        audioFilterView.paint();
        if (measuring) performanceDiagnostics.mark('Filteranzeige');
        rfMeter.paint(isKiwi() ? (kiwi?.meter() || { active: false, rmsDb: -Infinity, peakDb: -Infinity, unit: 'dBm' }) : rfLevel.read(spec, { receiving: state.playing && !state.busy, frequency: state.hz,
            rate: Number($('sample-rate').value), bandwidth: filterWidth($('bandwidth')), mode: state.mode }, time), time);
        if (measuring) { performanceDiagnostics.mark('Signalpegel'); performanceDiagnostics.endFrame(); }
    }
    workspaceFrame(loop);
}

translateDocument();
initBrandLinks();
initVersionCheck({ version: $('app-version'), button: $('version-check'), update: $('version-update') });
const layout = initLayout({ onPopupError: message=>showMessage(message,true), migrateRtty: storedPreferences?.controls?.['all-panels'] === undefined && storedPreferences?.controls?.['matching-panels'] === undefined,
    onStorageError: () => showMessage(t('Die Einstellungen können in diesem Browser nicht lokal gespeichert werden.'), true) });
function setSettingsSavingEnabled(enabled) {
    preferencesReady = enabled;
    layout.setSavingEnabled(enabled);
    radioTextHistory.setUpdatingEnabled(enabled);
}
initSettingsMenu({
    openMuf: (button, restore) => bandMuf.open(button, restore),
    snapshot: () => ({ preferences: currentPreferences(), layout: layout.snapshot(), favorites: state.custom, rdsHistory: radioTextHistory.snapshot() }),
    resetLayout: () => {
        audioFilterFavorites.collapse();
        layout.reset();
        rfSplit.reset();
        persistPreferences();
    },
    restore: (backup) => {
        // Alte Handler und noch eintreffende RDS-Daten duerfen die
        // importierten Werte bis zum Neuladen nicht ueberschreiben.
        setSettingsSavingEnabled(false);
        try { storeBackup(backup); }
        catch (error) {
            setSettingsSavingEnabled(true);
            throw error;
        }
        return reloadSettings();
    },
    report: showMessage
});
dabView = initDabView({
    onChannel: hz => { changeMode('DAB'); tune(hz); },
    onSelect: sid => selectDabService(sid),
    onSearch: searchDabChannels,
    getSelected: () => $('dab-service').value === '' ? null : Number($('dab-service').value)
});
dvb = initDvb({
    player:audioPlayer, layout, source:receiverSource, found:preferences.dvbChannels,
    tune:hz => tune(hz, { dvbScan:true }), start:toggleReceiver, activate:() => changeMode('DVB'),
    persist:persistPreferences, refresh:() => { renderPresets.refreshActive(); renderStations(); }
});
const kiwiNameDialog = initKiwiNameDialog();
sourceMenu = initSourceMenu({ root: $('source-menu'), list: $('kiwi-sources'), source: () => $('source').value,
    saved: () => kiwiReceivers, onSelect: switchSource, onRemove: removeKiwiSource, onRename: renameKiwiSource, onBrowse: browseKiwi });
kiwiPicker = initKiwiPicker({ saved: () => kiwiReceivers, report: showMessage, onAdd: addKiwiSource,
    initialSelection: preferences.kiwiSelection, onSelectionChange: persistPreferences,
    onReload: () => { persistPreferences(); return reloadSettings(); } });
const onDecoderCopy = (point,ok) => showCopyFeedback(t(ok ? 'in die Zwischenablage kopiert' : 'Der Text konnte nicht kopiert werden.'),point,!ok);
const cw = initCw({ $, stations:()=>state.stations, onCopy:onDecoderCopy,
    onFirstText: () => { updateReceptionPanels(); layout.showPanel('cw',true); }
});
const aprs = initAprs({ $, reveal: () => layout.showPanel('aprs',true),
    updateMap: (rows,receiving) => bandMuf?.updateAprs(rows,receiving), openMap: row => bandMuf?.openAprs(row) });
const ais = initAis({ $, sort:preferences.adsbSort, persist:persistPreferences,
    makeWorker: () => new AisWorker(), reveal: () => layout.showPanel('ais',true),
    home: () => locatorCenter($('band-locator').value),
    updateMap: (rows,receiving) => bandMuf?.updateShips(rows,receiving), openMap: row => bandMuf?.openShips(row) });
const hfdlActivity = new HfdlActivity();
let displayedActivity = 0;
function refreshHfdl() {
    if (displayedActivity === hfdlActivity.revision) return;
    displayedActivity = hfdlActivity.revision;
    stationList.forVisible((element,row) => markHfdl(element,row,hfdlActivity));
    radioDial?.refresh();
}

const adsb = initAdsb({ $, onSquitter: (item,hz,now) => {
        hfdlActivity.receive(item,hz,now);
        refreshHfdl();
    }, sort:preferences.adsbSort, persist:persistPreferences, isDemo: () => receiverSource() === 'demo', makeHfdlWorker: () => new HfdlWorker(), makeWorker: () => new AdsbWorker(), reveal: () => layout.showPanel('adsb',true),
    home: () => locatorCenter($('band-locator').value),
    updateMap: (rows,receiving) => bandMuf?.updateAircraft(rows,receiving),
    openMap: row => bandMuf?.openAircraft(row) });
const navtex = initNavtex({ $, onCopy:onDecoderCopy, reveal: () => layout.showPanel('navtex',true) });
const drm = initDrm({ $, player: audioPlayer, reveal: () => layout.showPanel('drm',true) });
demodulator.onDrm = drm.receive;
const dmr = initDmr({ $, isDemo: () => receiverSource()==='demo', reveal: () => layout.showPanel('dmr',true),
    setSlot: value => { demodulator.dmrSlot=value; } });
demodulator.onDmr=dmr.receive;
const stanag = initStanag({ $, onCopy:onDecoderCopy, reveal: () => layout.showPanel('stanag',true) });
const dgnss = initDgnss({ $, reveal: () => layout.showPanel('dgnss',true) });
const dcf77 = initDcf77({ $, reveal: () => layout.showPanel('dcf77',true) });
const sstv = initSstv({ $, makeWorker: () => new SstvWorker(), reveal: () => layout.showPanel('sstv',true) });
const wfax = initWfax({ $, makeWorker: () => new WfaxWorker(), reveal: () => layout.showPanel('wfax',true) });
const ft8 = initFt8({ $, makeWorker: () => new Ft8Worker(),
    onFirstText: () => layout.showPanel('ft8',true), onCopy:onDecoderCopy,
    onStations: (mode,stations) => bandMuf?.updateFt(mode,stations) });
const rtty = initRtty({ $,
    onFirstText: () => layout.showPanel('rtty',true),
    onText: text => newsTicker.addRtty(text,rtty.profile.baud),
    onReset: () => newsTicker.reset(),
    onProfile: (profile,saved) => {
        const width = saved?.bandwidthHz ?? profile?.bandwidthHz;
        const field = $('bandwidth');
        if (width && field.filterRange?.mode === 'RTTY') {
            const old = filterWidth(field);
            selectBandwidth(field,'RTTY',field.filterRange.hz, saved && !field.filterRange.automatic ? width : null,
                isKiwi(),state.rf.capacity(),profile?.bandwidthHz ?? width);
            if (old !== filterWidth(field)) applyBandwidth();
        }
        audioFilterFavorites?.setRtty(profile,saved?.filter);
    },
    onCopy: onDecoderCopy
});
state.rf = initRfControls({ $, state, radio, kiwiRate:() => kiwi?.inputRate, kiwiClient:() => kiwi, bounds:() => plotBounds(state.hz),
    setBounds(view, center, rate) {
        rfZoom.spectrum.setBounds(view, center, rate);
        // Auch bei unveraendertem Zoom (z.B. 1x) die Achsengrenzen aktualisieren.
        setAxes();
    },
    save:persistPreferences, error:e => showMessage(e.message,true) });
usbProvider.getWidth = state.rf.width;
state.kiwiControls = initKiwiControls({ $, state, profiles: preferences.kiwiProfiles, selected: selectedKiwi, client: () => kiwi });
let audioView;
const settingsRestored = restorePreferences();
dvb.setFrequency(state.hz, false);
dvb.choices();
initAudioFilterSplit(persistPreferences);
const rfMeter = initRfMeter(preferences.controls['rf-meter-mode'], persistPreferences);
const rfSplit = initRfSplit(persistPreferences);
rfFrequencyScale = wireRfFrequency($('rf-frequency'), {
    get: () => plotBounds(state.hz),
    set: bounds => rfZoom.spectrum.setBounds(bounds, state.hz, state.rf.reference()),
    limits: () => ({ ...rfFrequencyBounds(state.hz, state.rf.reference(), 1, 0, 1, state.rf.lowerEdge()), maxFactor: state.rf.maxFactor() }),
    reset: () => rfZoom.spectrum.setZoom(0)
});
dabView.setChannels(foundDabChannels[receiverSource()]);
dab.reset(state.hz, $('dab-service').value === '' ? null : Number($('dab-service').value));
dabView.setFrequency(state.hz);
audioView = initAudioView(audioPlayer.analysis, preferences.controls['audio-meter-mode'], persistPreferences, state, () => state.playing && !state.busy, () => performanceDiagnostics, graphicsWarnings.update);
const audioFilterView = initAudioFilterView({ initial: preferences.audioFilter, getBounds: audioView.waterfall.bounds,
    onChange: value => { audioPlayer.setFilter(value); audioFilterFavorites?.refreshActive(); persistPreferences(); } });
audioPlayer.setFilter(audioFilterView.snapshot());
audioFilterFavorites = initAudioFilterFavorites({ initial: preferences.audioFilterFavorites, initialSort: preferences.audioFilterFavoriteSort,
    snapshotFilter: audioFilterView.snapshot, restoreFilter: audioFilterView.restore, close: audioFilterView.close,
    onChange: persistPreferences, onGrow: extra => layout.growPanel('audio', extra), onMinimum: height => layout.setPanelMinimum('audio', height) });
audioFilterFavorites.setRtty(rtty.profile);
if (autoPassband(state.mode)) audioFilterFavorites.setDecoder(state.mode);
const rfPassband = initRfPassband([$('spectrum'), $('waterfall')], $('bandwidth'), () => ({
    mode: state.mode, hz: state.pan?.hz ?? state.hz, kiwi: isKiwi(), bounds: plotBounds(),
    kiwiRate: kiwi?.inputRate, cw: Number($('cw-tone').value),
    threeD: $('spectrum-view').value === '3d'
}), () => state.playing && !state.busy, persistPreferences);
plotMenu = initPlotMenu({ ...rfZoom, 'audio-spectrum': audioView.spectrum, 'audio-waterfall': audioView.waterfall });
wireControls();
rc28 = initRc28({
    settings: preferences.rc28, muted: audioPlayer.getMuted(), save: persistPreferences, report: showMessage,
    read: () => ({ hz: state.hz, step: state.step, busy: state.busy, source: $('source').value,
        bands: tuningBands() }),
    tune: hz => tune(hz, { byDial: true }).catch(error => showMessage(error.message, true)),
    step: delta => renderDigits.moveStep(delta),
    zoom: rfZoom.spectrum
});
const explanations = initReceiverHelp(document.querySelector('.controls-card'), $('settings-menu'), {
    enabled: preferences.controls['help-enabled'], filterCapacity:state.rf.capacity,
    onShow: element => { if (element.dataset.aircraft) adsb.requestDetails(element.dataset.aircraft); }
});
$('help-enabled').addEventListener('change', () => explanations.setEnabled($('help-enabled').checked));
radioDial = initRadioDial({
    canvas: $('radio-dial'), waterfall: $('waterfall'), toggle: $('radio-dial-enabled'), search: $('station-search'),
    read: () => ({ ...radioData(), hfdlActivity, hz: state.pan?.hz ?? state.hz, bounds: plotBounds(), center: locatorCenter($('band-locator').value),
        currentOnly: $('station-now').checked, now: $('station-now').checked ? selectedDate() : new Date() })
});
const rfCursors = ['spectrum', 'waterfall'].map(id => initPlotCursor($(id), { rf: true, waterfall: id === 'waterfall', onLeave: () => {
    rfPassband.hover($(id), null);
    if (id === 'waterfall') radioDial.leave();
}, read: (x, y) => {
    rfPassband.hover($(id), x);
    const bounds = plotBounds(), frequency = position => bounds.min + position * (bounds.max - bounds.min);
    if (id === 'waterfall') return { frequency: frequency(x), detail: radioDial.detail(x, y), ...waterfallSamples.read(
        x * waterfallSamples.width, waterfallMotion.sampleY(y, $(id).clientHeight, waterfallSamples.height)) };
    if ($('spectrum-view').value === '3d') { const point = spectrumHistory.pick(x, y); return { frequency: frequency(point.position), db: point.db }; }
    const level = spectrumBounds(); return { frequency: frequency(x), db: level.max - y * (level.max - level.min) };
} }));
$('spectrum-resolution').addEventListener('change', () => {
    rfZoom.spectrum.keepResolution();
    changeSpectrumResolution();
    kiwi?.updateWaterfall();
});
const updateSpectrumView = () => {
    const threeD = $('spectrum-view').value === '3d';
    $('rf-spectrum-section').classList.toggle('spectrum-3d', threeD);
    rfPassband.refresh();
};
for (const prefix of ['', 'audio-']) initSpectrumPerspective({ field: $(prefix + 'spectrum-angle'), handle: $(prefix + 'spectrum-perspective'),
    view: $(prefix + 'spectrum-view'), onChange: () => {
        plotPreferences[prefix+'spectrum-angle'] = Number($(prefix+'spectrum-angle').value);
        persistPreferences();
    } });
$('spectrum-view').addEventListener('change', () => { spectrumHistory.reset(); updateSpectrumView(); });
updateSpectrumView();
$('audio-spectrum-resolution').addEventListener('change', () => audioPlayer.analysis.setSize(Number($('audio-spectrum-resolution').value)));
preferencesReady = true;
for (const event of ['input', 'change']) workspaceOn(document,event, persistPreferences);
for (const id of ['music', 'weather', 'traffic']) $('rds-' + id + '-details').addEventListener('toggle', persistPreferences);
let pageShutdown = null, settingsReload = null;
function shutdownReception() {
    if (pageShutdown) return pageShutdown;
    cancelDabSearch();
    state.playing = false; state.busy = true;
    dab.setRunning(false); dvb?.setRunning(false);
    // Radio.stop wartet auf Leseauftraege, STOP/Flush und USB-Close im Worker.
    kiwiStartAbort?.abort(); kiwi?.close(); kiwi = null; kiwiPicker?.close();
    pageShutdown = Promise.allSettled([audioPlayer.stop(), radio.stop(), rc28.close(true)]);
    return pageShutdown;
}
function reloadSettings() {
    setSettingsSavingEnabled(false);
    // pagehide kann asynchrone USB-Bereinigung nicht zu Ende abwarten.
    // Bei eigenen Neustarts erst vollstaendig freigeben, dann navigieren.
    return settingsReload ||= shutdownReception().then(() => window.location.reload());
}
window.addEventListener('pagehide', () => {
    persistPreferences();
    shutdownReception();
});
window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (hasNewLocalSettings()) { reloadSettings(); return; }
    status(t('Verbindet …'), 'busy');
    (pageShutdown || Promise.resolve()).finally(() => {
        if (settingsReload) return;
        pageShutdown = null;
        rc28.restore();
        state.busy = false; dabView?.setMode(state.mode === 'DAB', false); status(t('Nicht verbunden'));
    });
});
window.addEventListener('storage', event => {
    if (event.key !== settingsStateKey || !hasNewLocalSettings()) return;
    reloadSettings();
});
document.addEventListener('visibilitychange', () => {
    performanceDiagnostics.visibilityChanged(document.hidden);
    adMute.checkDeadline();
    if (document.visibilityState === 'hidden') persistPreferences();
    else if (state.playing) resumeReceiverAudio();
});
wireWaterfallPalette($('waterfall-image'), $('waterfall-gradient'), $('waterfall-palette'), persistPreferences);
setAxes();
const axisObserver = new ResizeObserver(setAxes);
for (const id of ['spectrum', 'waterfall']) axisObserver.observe($(id));
renderPresets();
updateStationBands();
const stationsLoaded = loadStations().then(() => {
    wfax.setStations(state.stations);
    radioDial.refresh();
});
workspaceFrame(loop);
let waitingForAudio = null;
const updateDx = createDxFeed((rows, error, last) => {
    state.dxSpots = rows;
    state.dxError = error;
    state.dxLast = last;
    bandMuf?.updateDx(rows,error,last);
    if (stationSelection.area === 'dx') renderStations();
    radioDial.refresh();
});
function refreshDx() {
    const active = workspaceVisible() && (bandMuf?.wantsDx() || (stationListNeeded() && stationSelection.area === 'dx') ||
        ($('radio-dial-enabled').checked && inAmateurBand(plotBounds())));
    updateDx(active).catch(error => console.warn('[OpenSDR] DX-Cluster', error));
}
workspaceOn(document,'visibilitychange', refreshDx);
const updateClock = () => {
    refreshDx();
    const now = new Date();
    wfax.clock(now);
    hfdlActivity.expire(now.getTime());
    refreshHfdl();
    const scheduleChanged = syncStationClock(now) && $('station-now').checked;
    if (state.rtlRate) {
        const time = performance.now(), elapsed = time - state.rtlRate.since;
        if (elapsed >= 500) {
            $('rtl-throughput').textContent = usbRateText(1000 * state.rtlRate.bytes / elapsed) + ' MB/s';
            state.rtlRate = { bytes: 0, since: time };
        }
    }
    if (kiwi) renderKiwiThroughput($('kiwi-throughput'), state.playing && isKiwi() ? kiwi : null);
    if ($('radio-dial-enabled').checked || scheduleChanged) radioDial.refresh();
    const minuteChanged = !$('station-now').checked && Math.floor(now.getTime()/60000) !== Math.floor(stationTime.getTime()/60000);
    if (scheduleChanged || (stationListNeeded() && (minuteChanged ||
        (state.mode !== 'DAB' && lastLiveStation !== radioData().live?.name)))) renderStations();
    const context = audioPlayer.player.context;
    if (state.playing && !audioPlayer.getMuted() && context?.state === 'suspended') {
        if (waitingForAudio !== context) {
            waitingForAudio = context;
            consoleDiagnostics.warn('audio-suspended', 'Empfang aktiv, AudioContext angehalten. Klick oder Tastendruck im Browser erforderlich.', {
                state: context.state, userActivation: navigator.userActivation?.hasBeenActive
            });
        }
    } else waitingForAudio = null;
    adMute.checkDeadline();
    $('utc-clock').textContent = `${now.toISOString().slice(11, 19)} UTC`;
    $('local-clock').textContent = `${now.toLocaleTimeString(locale, { hour12: false })} ${t('Lokal')}`;
    $('local-clock').dataset.help = Intl.DateTimeFormat().resolvedOptions().timeZone;
    for (const id of ['utc-clock', 'local-clock']) $(id).dateTime = now.toISOString();
};
updateClock();
setInterval(updateClock, 1000);
if (!window.isSecureContext || !navigator.usb) showMessage(t('Für USB-Empfang Chrome/Edge über HTTPS oder localhost öffnen.'), true);

// Erst nach Wiederherstellung und Layout die fertig vorbereitete Oberflaeche zeigen.
// Die unabhaengige Versionsabfrage blockiert den Empfangsstart nicht.
Promise.all([settingsRestored, stationsLoaded]).then(() => {
    window.OpenSDRStartup.ready();
    trackAppWindow();
    // Erst nach Initialisierung der Listener und der Sichtbarkeit wieder auskoppeln.
    layout.restoreWindows();
    bandMuf?.restoreWindow();
    if (kiwiPicker.reopenAfterReload || location.hash === '#kiwisdr' || document.documentElement.hasAttribute('data-kiwi-local')) {
        requestAnimationFrame(() => requestAnimationFrame(() => kiwiPicker.open()));
    }
}, () => window.OpenSDRStartup.fail());
