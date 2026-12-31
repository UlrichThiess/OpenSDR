import { MIN_HZ, MAX_HZ, receiverMaximum } from '../src/frequency.js';
import { filterWidth, setAnalogBandwidth } from '../src/bandwidth.js';
import { isFtMode } from '../src/ft8/modes.js';
import { renderKiwiThroughput } from '../src/kiwi-throughput.js';
import { KiwiClient, KiwiStart, KIWI_MODES, KIWI_SPAN } from '../src/kiwi-client.js';
import { normalizeKiwiReceivers, kiwiStatus } from '../src/kiwi-directory.js';
import { kiwiSourceName } from '../src/source-menu.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { UsbReceiverProvider, USB_FILTERS } from '../src/usb-source.js';
import { initMessage } from '../src/message.js';
import { initErrorDialog } from '../src/error-dialog.js';
import { RspProvider } from '../src/rsp-source.js';
import { RSP_RATES, RTL_RATES, rspLnaMax } from '../src/rsp-usb.js';
import { ReceiverProfiles } from '../src/receiver-profiles.js';
import { controlDefaults, normalizePreferences } from '../src/preferences.js';
const rtl = { vendorId: 0x0bda, productId: 0x2838, serialNumber: 'RTL-A' };
const rsp = { vendorId: 0x1df7, productId: 0x3020, serialNumber: 'RSP-A' };
const cancelled = Object.assign(new Error('cancelled'), { name: 'NotFoundError' });
const deferred = () => { let resolve, reject; const promise = new Promise((ok, no) => { resolve = ok; reject = no; }); return { promise, resolve, reject }; };
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const section = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));
const uiCode = [section('function receiverSource()', '\n}') + '\n}', section('function currentReceiverControls()', 'function currentPreferences()'), section('async function startReception(', 'function loadPresets()'),
    section('function status(', 'function formatMHz('),
    section('function updateUsbDeviceLabel()', 'function wireControls()'), section('function handleRadioEvent(', 'function setMuted(')].join('\n');

function ui({ playing = false, demo = false } = {}) {
    const fields = {}, events = [], errors = [], picker = deferred(); let gesture = true, live = playing, audio = playing, failStart = false;
    const $ = id => fields[id] ??= { value: '', checked: false, options: [], dataset: {}, setAttribute() {}, add(option) { option.remove = () => { this.options = this.options.filter(item => item !== option); }; this.options.push(option); }, closest() { return { classList: { toggle() {} } }; }, classList: { toggle() {} }, querySelector: () => ({}), replaceChildren(...options) { this.options = options; } };
    for (const [id, value] of Object.entries(controlDefaults)) { if (typeof value === 'boolean') $(id).checked = value; else $(id).value = String(value ?? '150000'); }
    Object.assign($('source'), { value: demo ? 'demo' : 'usb' });
    for (const [id, value] of Object.entries({ 'usb-receiver': 'rtl', 'sample-rate': '1024000', 'rtl-sample-rate': '1024000', 'rsp-sample-rate': '8000000', 'rsp-tuner': '1', 'rsp-antenna': 'sma', 'rsp-lna': '3', 'direct-sampling': 'q' })) $(id).value = value;
    $('rsp-lna').options = Array.from({ length: 10 }, (_, n) => ({ value: String(n) }));
    const usb = { requestDevice: ({ filters }) => { assert.ok(gesture, 'Auswahl muss im Klick starten'); assert.deepEqual(filters, USB_FILTERS); events.push('picker'); return picker.promise; } };
    const provider = new UsbReceiverProvider({ useDevice: d => events.push('rsp:' + d.serialNumber), get: async () => ({ kind: 'sdrplay' }) }, usb, async d => ({ kind: 'rtl', device: d }));
    if (playing) provider.useDevice(rtl);
    const legacy = Object.fromEntries(Object.entries(controlDefaults).map(([id, value]) => [id, typeof value === 'boolean' ? $(id).checked : typeof value === 'number' ? Number($(id).value) : $(id).value]));
    const receiverProfiles = new ReceiverProfiles({}, legacy);
    if (playing) receiverProfiles.select(rtl, 'rtl', legacy, 'WBFM');
    const state = { playing, busy: false, mode: 'WBFM', hz: 99500000 };
    const message = { textContent: '', dataset: {} }, classes = new Set();
    const banner = { hidden: true, classList: { contains: name => classes.has(name), toggle: (name, value) => value ? classes.add(name) : classes.delete(name) } };
    const dialog = new EventTarget(), close = new EventTarget(), errorText = { textContent: '' };
    dialog.dataset = {};
    dialog.showModal = () => { dialog.open = true; }; dialog.close = () => { dialog.open = false; };
    const reportError = initErrorDialog({ dialog, close, text: errorText, writeClipboard: async () => {} });
    const display = initMessage(banner, message, { reportError, setTimer: () => 1, clearTimer() {} });
    const showMessage = Object.assign((text, error) => { if (error) errors.push(text); display(text, error); }, {
        hold(text, detail) { errors.push(text); display.hold(text, detail); }, release: display.release
    });
    const context = vm.createContext({ MIN_HZ, MAX_HZ, receiverMaximum, isFtMode, $, state, performance, switchStationReceiver() {}, stationProfiles:{value:{devices:{}}}, updateStationBands() {}, refreshFavoriteBands() {}, radioDial:{refresh(){}}, renderStations() {}, renderKiwiThroughput, DVB_RATE: 8000000, dvb: { setRunning() {}, choices() {} }, isKiwi: () => $('source').value.startsWith('kiwi:'), selectedKiwi: () => context.kiwiReceivers.find(row => 'kiwi:' + row.url === $('source').value), sourceMenu: null, kiwi: null, kiwiReceivers: [], kiwiStartAbort: null, KiwiStart, KIWI_MODES, KIWI_SPAN, normalizeKiwiReceivers, kiwiStatus, AbortController, AbortSignal,
        kiwiPicker: { setSocketBlocked(value) { events.push('blocked:' + value); } }, kiwiSourceName, kiwiNameDialog: { open: async name => name.slice(0, 20) },
        fetchKiwiStatus: async () => ({ status: 'active', users: 0, users_max: 4, ext_api: 4 }),
        updateReceptionPanels() {}, drm: { receive() {}, sync() {} }, signalCapture: { finish() {}, cancel() {}, kiwi() {} },
        KiwiClient: class { async start() { events.push('kiwi-start'); } close() { this.closed = true; events.push('kiwi-close'); } },
        consoleDiagnostics: { error: (code, message) => events.push('error:' + code + ':' + message) },
        changeMode: mode => { state.mode = mode; }, tune: async hz => { state.hz = hz; }, tuner: { set: async () => {} }, selectedSource: demo ? 'demo' : 'usb', kt: x => x, modeButtons: [], controlDefaults, receiverProfiles, usbProvider: provider, navigator: { usb }, window: { isSecureContext: true }, RSP_RATES, RTL_RATES, rspLnaMax, locale: 'de-DE',
        Option: function(text, value) { this.text = text; this.value = value; }, DirectSampling: { Off: 0, I: 1, Q: 2 }, t: x => x,
        tr: (strings, ...values) => strings.reduce((s, part, i) => s + (values[i-1] ?? '') + part),
        demodulator: { getMode: () => 'WBFM', setMode() {} }, filterWidth, setAnalogBandwidth, modeParameters: () => ({ mode:{ scheme:'WBFM' }, hasBandwidth: () => true, hasStereo: () => true, setBandwidth() {}, setStereo() {} }),
        updateSquelch() {}, updateAudioOptions() {},
        rfLevel: { reset: () => {} }, clearCharts: () => {}, clearRds: () => {}, setAxes: () => {}, persistPreferences: () => {}, cancelDabSearch: () => {},
        foundDabChannels: { usb: [1], sdrplay: [2], demo: [3] }, dabView: { setChannels: c => events.push('channels:' + c), setMode: () => {} },
        rds: { reset: () => {} }, dab: { setRunning: () => {} }, dabScanner: { fail: () => {} }, updateDab: () => {}, 
        showMessage,
        audioPlayer: { setDigital() {}, analysis: { reset: () => {} }, filter: { reset: () => {} }, start: async () => { assert.ok(gesture, 'Audio im Klick freischalten'); audio = true; events.push('audio'); },
            stop: async () => { audio = false; events.push('audio-stop'); }, reset: () => events.push('audio-reset') },
        radio: { setGain: async gain => events.push('gain:' + gain), setFrequencyCorrection: async ppm => events.push('ppm:' + ppm), setOptions: async value => events.push('buffers:' + value.buffersPerSecond), setSampleRate: async rate => { assert.equal(live, false); events.push('rate:' + rate); },
            setDirectSamplingMethod: async direct => events.push('direct:' + direct), enableBiasTee: async value => events.push('bias:' + value),
            start: async () => { events.push('start'); if (failStart) throw new Error('device open failed'); if (!demo) await provider.get(); live = true; },
            isPlaying: () => live, stop: async () => { events.push('stop'); if (live) { live = false; context.handleRadioEvent({ detail: { type: 'stopped' } }); } } }
    });
    vm.runInContext(uiCode, context);
    context.updateReceiverControls();
    return { $, context, state, provider, picker, events, errors, audio: () => audio, releaseGesture: () => { gesture = false; }, message, dialog, close, errorText, failStart: (value = true) => { failStart = value; } };
}

test('Empfang stoppen schliesst eine Signalanalyse vor dem Trennen ab',async ()=>{
    const f = ui({playing:true});
    f.context.signalCapture.finish = () => f.events.push('finish');
    f.context.signalCapture.cancel = () => f.events.push('cancel');
    await f.context.toggleReceiver();
    assert.equal(f.events.filter(event=>event==='finish').length,1);
    assert.ok(f.events.indexOf('finish') < f.events.indexOf('cancel'));
    assert.ok(f.events.indexOf('finish') < f.events.indexOf('stop'));
    assert.equal(f.state.playing,false);
});

test('USB-Dialog enthaelt beide RTL-IDs und RSPduo, Auswahl oeffnet noch kein Geraet', async () => {
    assert.deepEqual(USB_FILTERS, [{ vendorId: 0x0bda, productId: 0x2832 }, { vendorId: 0x0bda, productId: 0x2838 }, { vendorId: 0x1df7, productId: 0x3020 }]);
    let opened = 0;
    const provider = new UsbReceiverProvider({}, { requestDevice: async () => rtl }, async d => { opened++; assert.equal(d, rtl); return 'rtl-source'; });
    const selected = await provider.requestDevice(); assert.equal(opened, 0); assert.equal(provider.device, null);
    provider.useDevice(selected); assert.equal(await provider.get(), 'rtl-source'); assert.equal(opened, 1);
    provider.usb.requestDevice = async () => ({ vendorId: 1, productId: 1 });
    await assert.rejects(provider.requestDevice(), /nicht unterstützt/); assert.equal(provider.device, rtl);
});

test('RSPduo uebernimmt das ausgewaehlte USBDevice ohne zweiten Dialog', async () => {
    let prompts = 0;
    const usb = { getDevices: async () => [rsp], requestDevice: async () => { prompts++; return rsp; } };
    const rspProvider = new RspProvider(() => ({}), () => {}, usb);
    const provider = new UsbReceiverProvider(rspProvider, usb);
    provider.useDevice(await provider.requestDevice());
    assert.equal(await rspProvider.getDevice(), rsp); assert.equal(await rspProvider.getDevice(), rsp); assert.equal(prompts, 1);
    await assert.rejects(new UsbReceiverProvider({}, usb).get(), /Gerät auswählen/); assert.equal(prompts, 1);
});

for (const device of [rtl, rsp]) test('Empfang starten erkennt ' + device.serialNumber + ' und setzt die passende Rate vor Radio.start', async () => {
    const f = ui(), starting = f.context.toggleReceiver();
    assert.equal(f.$('receiver-controls').hidden, true, 'Leer bis der Empfang erfolgreich gestartet wurde');
    assert.deepEqual(f.events, ['picker', 'audio']); f.releaseGesture(); f.picker.resolve(device); await starting;
    assert.deepEqual(f.errors, []); assert.equal(f.state.playing, true); assert.equal(f.state.busy, false); assert.equal(f.audio(), true);
    assert.equal(f.$('usb-receiver').value, device === rsp ? 'sdrplay' : 'rtl');
    assert.equal(f.$('receiver-controls').hidden, false);
    assert.equal(f.$('rtl-input-controls').hidden, device === rsp);
    assert.equal(f.$('signal-controls').hidden, false);
    assert.equal(f.$('hardware-row').hidden, false);
    assert.equal(f.$('rsp-controls').hidden, device !== rsp); assert.equal(f.$('rtl-gain-controls').hidden, device === rsp);
    assert.ok(f.events.indexOf('rate:' + (device === rsp ? '8000000' : '1024000')) < f.events.indexOf('start'));
    assert.ok(f.events.includes('direct:' + (device === rsp ? 0 : 2))); assert.match(f.$('usb-device').textContent, new RegExp(device.serialNumber));
    await f.context.toggleReceiver();
    assert.equal(f.$('receiver-controls').hidden, true, 'Nach Stop wieder leer');
});

test('Testsignal startet ohne USB-Dialog und versteckt Geraeteregler', async () => {
    const f = ui({ demo: true }); f.context.updateReceiverControls(); await f.context.toggleReceiver();
    assert.equal(f.state.playing, true); assert.equal(f.events.includes('picker'), false); assert.equal(f.$('usb-device-row').hidden, true);
    assert.equal(f.$('rtl-input-controls').hidden, true);
    assert.equal(f.$('signal-controls').hidden, false);
    assert.equal(f.$('hardware-row').hidden, true);
    assert.equal(f.$('rsp-controls').hidden, true); assert.equal(f.$('rtl-gain-controls').hidden, true); assert.deepEqual(f.errors, []);
    assert.equal(f.$('receiver-controls').hidden, false);
});

test('Geraetewechsel stoppt die alte Quelle vor dem Start und erhaelt den AudioContext', async () => {
    const f = ui({ playing: true }), changing = f.context.selectUsbReceiver();
    assert.deepEqual(f.events, ['picker']); assert.equal(f.state.playing, true); assert.equal(f.provider.device, rtl);
    f.releaseGesture(); f.picker.resolve(rsp); await changing;
    assert.deepEqual(f.errors, []); assert.equal(f.state.playing, true); assert.equal(f.audio(), true);
    assert.ok(f.events.indexOf('stop') < f.events.indexOf('rsp:RSP-A')); assert.ok(f.events.indexOf('rate:8000000') < f.events.indexOf('start'));
    assert.ok(f.events.includes('audio-reset')); assert.equal(f.events.includes('audio-stop'), false);
    assert.ok(f.events.includes('channels:2')); assert.equal(f.state.switchingUsb, false);
});

test('Abbruch beim Geraetewechsel erhaelt laufenden Empfaenger, Audio und Regler', async () => {
    const f = ui({ playing: true }), changing = f.context.selectUsbReceiver();
    f.releaseGesture(); f.picker.reject(cancelled); await changing;
    assert.deepEqual(f.events, ['picker']); assert.deepEqual(f.errors, []); assert.equal(f.provider.device, rtl);
    assert.equal(f.state.playing, true); assert.equal(f.audio(), true); assert.equal(f.$('usb-receiver').value, 'rtl'); assert.equal(f.state.busy, false);
    assert.equal(f.$('receiver-controls').hidden, false);
});

test('Abbruch beim Start beendet Audio ohne Fehlermeldung; Startfehler beendet auch nach Wechsel alles', async () => {
    const f = ui(), starting = f.context.toggleReceiver(); f.picker.reject(cancelled); await starting;
    assert.deepEqual(f.errors, []); assert.equal(f.state.playing, false); assert.equal(f.audio(), false);
    assert.equal(f.$('receiver-controls').hidden, true);
    const g = ui({ playing: true }); g.failStart(); const changing = g.context.selectUsbReceiver(); g.picker.resolve(rsp); await changing;
    assert.equal(g.errors.length, 1); assert.match(g.errors[0], /device open failed/); assert.equal(g.state.playing, false); assert.equal(g.audio(), false); assert.equal(g.state.switchingUsb, false);
    assert.equal(g.$('receiver-controls').hidden, true);
});

test('Gespeicherte Empfaengerregler bleiben vor Start leer; Verbindungsabbruch blendet sie erneut aus', async () => {
    const f = ui();
    await f.context.applyUsbDevice(rsp);
    assert.equal(f.$('receiver-controls').hidden, true);
    await f.context.selectUsbReceiver();
    assert.equal(f.events.includes('picker'), false, 'Ohne Empfang nur ueber Empfang starten auswaehlen');
    const g = ui({ playing: true });
    assert.equal(g.$('receiver-controls').hidden, false);
    g.context.handleRadioEvent({ detail: { type: 'stopped' } });
    assert.equal(g.$('receiver-controls').hidden, true);
});

test('Rueckwechsel auf RTL nutzt dessen Rate und DAB bleibt bei 2,048 MS/s; Verlaeufe bleiben getrennt', async () => {
    const f = ui(); await f.context.applyUsbDevice(rsp); assert.equal(f.$('sample-rate').value, '8000000');
    await f.context.applyUsbDevice(rtl); assert.equal(f.$('sample-rate').value, '1024000'); assert.equal(f.context.receiverSource(), 'usb');
    f.state.mode = 'DAB'; await f.context.applyUsbDevice(rsp); assert.equal(f.$('sample-rate').value, '2048000'); assert.equal(f.context.receiverSource(), 'sdrplay');
    assert.equal(f.$('rsp-sample-rate').value, '8000000'); assert.equal(f.$('rtl-sample-rate').value, '1024000');
});

test('DVB schaltet den RSPduo auf 8 MS/s und behaelt die analoge Rate', async () => {
    const f = ui();
    await f.context.applyUsbDevice(rsp);
    f.$('rsp-sample-rate').value = f.$('sample-rate').value = '4000000';
    f.state.mode = 'DVB';
    await f.context.applyUsbDevice(rsp);
    assert.equal(f.$('sample-rate').value,'8000000');
    assert.equal(f.$('sample-rate').disabled,true);
    assert.equal(f.$('rsp-sample-rate').value,'4000000');
});

test('Alte SDRplay-Auswahl wird zu USB migriert, Raten und Empfaengertyp ueberstehen Speicherung', () => {
    const saved = normalizePreferences({ controls: { source: 'sdrplay', 'sample-rate': '10000000', 'rtl-sample-rate': '1024000', 'rsp-tuner': '2' } });
    assert.equal(saved.controls.source, 'usb'); assert.equal(saved.controls['usb-receiver'], 'sdrplay'); assert.equal(saved.controls['rsp-sample-rate'], '10000000');
    assert.deepEqual(normalizePreferences(JSON.parse(JSON.stringify(saved))).controls, saved.controls);
    assert.equal(normalizePreferences({ controls: { source: 'usb' } }).controls['usb-receiver'], 'rtl');
});

test('Quellenauswahl bietet USB, Testsignal und KiwiSDR, Geraeteauswahl ist unabhaengig vom Empfaengertyp', () => {
    const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
    const menu = readFileSync(new URL('../src/source-menu.js', import.meta.url), 'utf8');
    assert.match(menu, /\[\['usb', 'USB'\], \['kiwi-picker', 'KiwiSDR\.\.\.'\], \['demo', t\('Testsignal'\)\]\]/);
    assert.match(html, /id="source" type="hidden"/);
    assert.match(html, /id="kiwi-sources"/);
    assert.match(html, /id="usb-select-device"/); assert.doesNotMatch(html, /id="rsp-select-device"/);
});

test('Geraetewechsel wendet gespeicherte Regler und Hardwareparameter vor dem Start an', async () => {
    const f = ui();
    await f.context.applyUsbDevice(rtl);
    f.$('agc').checked = false; f.$('gain').value = '38'; f.$('ppm').value = '21'; f.$('bias-tee').checked = true;
    f.$('buffers-per-second').value = '40'; f.$('stereo').checked = true;
    await f.context.applyUsbDevice(rsp);
    f.$('rsp-tuner').value = '2'; f.$('rsp-lna').value = '5'; f.$('rsp-gr').value = '52'; f.$('rsp-agc').checked = false;
    f.$('rsp-bias').checked = true; f.$('rsp-fm-notch').checked = true; f.$('ppm').value = '-9';
    f.events.length = 0;
    await f.context.applyUsbDevice(rtl);
    assert.equal(f.$('ppm').value, '21'); assert.equal(f.$('gain').value, '38'); assert.equal(f.$('gain').disabled, false);
    assert.equal(f.$('bias-tee').checked, true); assert.equal(f.$('stereo').checked, true);
    for (const event of ['gain:38', 'ppm:21', 'bias:true', 'buffers:40']) assert.ok(f.events.includes(event), event);
    f.events.length = 0;
    await f.context.applyUsbDevice(rsp);
    assert.equal(f.$('ppm').value, '-9'); assert.equal(f.$('rsp-lna').value, '5'); assert.equal(f.$('rsp-gr').value, '52');
    assert.equal(f.$('rsp-tuner').value, '2'); assert.equal(f.$('rsp-agc').checked, false); assert.equal(f.$('rsp-bias').checked, true);
    assert.equal(f.$('rsp-fm-notch').checked, true); assert.ok(f.events.includes('bias:false'));
});

test('Empfangsfehler bleibt nach Stop, Startfehler und erfolgreichem Neustart bis zum X sichtbar', async () => {
    const f = ui({ playing: true });
    f.context.handleRadioEvent({ detail: { type: 'error', exception: new Error('USB timeout') } });
    await f.context.radio.stop();
    f.context.showMessage(''); f.context.showMessage('Einstellungen gespeichert');
    assert.match(f.errorText.textContent, /USB timeout/);
    f.failStart(); const failed = f.context.toggleReceiver(); f.picker.resolve(rtl); await failed;
    assert.match(f.errorText.textContent, /Verbindung fehlgeschlagen.*device open failed/);
    f.context.showMessage(''); assert.match(f.errorText.textContent, /device open failed/);
    f.failStart(false); await f.context.toggleReceiver();
    assert.equal(f.state.playing, true); assert.equal(f.message.textContent, '');
    assert.equal(f.dialog.open, true); assert.match(f.errorText.textContent, /USB timeout/); assert.match(f.errorText.textContent, /device open failed/);
    f.close.dispatchEvent(new Event('click')); assert.equal(f.dialog.open, false);
});

test('Fehler im Geraetedialog bleibt separat sichtbar, waehrend alter Empfang und Hinweise weiterlaufen', async () => {
    const f = ui({ playing: true }), choosing = f.context.selectUsbReceiver();
    f.picker.reject(new Error('picker unavailable')); await choosing;
    assert.equal(f.state.playing, true); assert.match(f.errorText.textContent, /picker unavailable/);
    f.context.showMessage('Weiterer Hinweis'); assert.equal(f.message.textContent, 'Weiterer Hinweis');
    assert.equal(f.dialog.open, true); assert.match(f.errorText.textContent, /picker unavailable/);
});


test('Kiwi-Wechsel behaelt 1 kHz nur im gemeldeten Empfangsbereich bei', async () => {
    for (const [low,expected] of [[0,1000],[1000,1000],[100000,7100000]]) {
        const f = ui({ playing:true });
        f.state.hz = 1000;
        await f.context.addKiwiSource({url:'http://receiver.example/',name:'Test',bands:[low,30000000]});
        f.releaseGesture();
        assert.equal(f.state.hz, expected);
        assert.equal(f.state.playing, true);
        assert.deepEqual(f.errors, []);
    }
});

test('Kiwi-Plus wechselt von USB, speichert ohne Duplikate und startet nach der Statuspruefung', async () => {
    const f = ui({ playing: true }), row = { url: 'http://receiver.example/', name: 'Kiwi test', loc: 'Berlin Deutschland', gps: [52.5, 13.4], bands: [0, 30000000] };
    await f.context.addKiwiSource(row); f.releaseGesture();
    assert.equal(f.$('source').value, 'kiwi:' + row.url);
    assert.equal(f.$('kiwi-receiver-info').hidden, false);
    for (const id of ['rsp-controls','rtl-input-controls','rtl-gain-controls','signal-controls']) assert.equal(f.$(id).hidden,true,id);
    assert.equal(f.state.mode, 'AM'); assert.equal(f.state.hz, 7100000); assert.equal(f.$('sample-rate').value, String(KIWI_SPAN));
    assert.equal(f.state.playing, true); assert.equal(f.audio(), true);
    assert.ok(f.events.indexOf('audio') < f.events.indexOf('stop'));
    assert.ok(f.events.indexOf('stop') < f.events.indexOf('kiwi-start'));
    assert.equal(f.context.kiwiReceivers.length, 1);
    assert.equal(f.context.kiwiReceivers[0].name, 'DE Berlin');
    // Der Quellenwechsel selbst legt keinen zweiten gespeicherten Eintrag an.
    assert.equal(f.context.kiwiReceivers.filter(item => item.url === row.url).length, 1);
    await f.context.removeKiwiSource();
    assert.equal(f.context.kiwiReceivers.length, 0); assert.equal(f.$('source').value, 'usb');
    assert.equal(f.state.playing, false); assert.equal(f.audio(), false); assert.ok(f.events.includes('kiwi-close'));
    assert.equal(f.$('sample-rate').value, '1024000');
});

test('Kiwi-Startfehler behaelt gespeicherte Quelle und beendet Audio; kein Stream bei belegtem Empfaenger', async () => {
    const f = ui(), row = { url: 'http://receiver.example/', name: 'Kiwi test', loc: '', bands: [0, 30000000] };
    f.context.fetchKiwiStatus = async () => ({ status: 'active', users: 4, users_max: 4, ext_api: 4 });
    await f.context.addKiwiSource(row);
    assert.equal(f.context.kiwiReceivers.length, 1); assert.equal(f.$('source').value, 'kiwi:' + row.url);
    assert.equal(f.state.playing, false); assert.equal(f.audio(), false); assert.equal(f.state.busy, false);
    assert.ok(!f.events.includes('kiwi-start')); assert.ok(f.errors.some(error => error.includes('busy')));
});


test('Minus an inaktiver Kiwi-Verbindung unterbricht weder USB noch aktiven Kiwi-Empfang', async () => {
    const f = ui({ playing: true });
    f.context.kiwiReceivers = [{ url: 'http://one.example/' }, { url: 'http://two.example/' }];
    await f.context.removeKiwiSource('http://one.example/');
    assert.equal(f.state.playing, true); assert.equal(f.$('source').value, 'usb');
    assert.equal(f.context.kiwiReceivers.length, 1); assert.ok(!f.events.includes('stop'));
    f.$('source').value = 'kiwi:http://two.example/';
    f.context.kiwiReceivers.push({ url: 'http://three.example/' });
    await f.context.removeKiwiSource('http://three.example/');
    assert.equal(f.state.playing, true); assert.equal(f.$('source').value, 'kiwi:http://two.example/');
    assert.ok(!f.events.includes('stop'));
});


test('Kiwi-Namensdialog wartet vor Speichern/Empfang und Abbruch behaelt laufenden USB-Empfang', async () => {
    const f = ui({ playing: true }), name = deferred(), row = { url: 'http://receiver.example/', name: 'Kiwi test' };
    f.context.kiwiNameDialog.open = () => name.promise;
    const adding = f.context.addKiwiSource(row);
    assert.equal(f.context.kiwiReceivers.length, 0); assert.equal(f.$('source').value, 'usb');
    assert.equal(f.state.playing, true); assert.deepEqual(f.events, []);
    name.resolve(null); await adding;
    assert.equal(f.context.kiwiReceivers.length, 0); assert.equal(f.state.playing, true); assert.deepEqual(f.events, []);
});

test('Kiwi-Namen speichern und umbenennen ohne laufende Verbindung oder Parameter zu veraendern', async () => {
    const f = ui({ playing: true }), row = { url: 'http://receiver.example/', name: 'Kiwi test' };
    f.context.kiwiNameDialog.open = async () => 'Freiburg';
    await f.context.addKiwiSource(row);
    assert.equal(f.context.kiwiReceivers[0].name, 'Freiburg');
    const connection = f.context.kiwi, mode = f.state.mode, hz = f.state.hz;
    f.events.length = 0;
    f.context.kiwiNameDialog.open = async () => 'Neu';
    await f.context.renameKiwiSource(row.url);
    assert.equal(f.context.kiwiReceivers[0].name, 'Neu'); assert.equal(f.$('kiwi-receiver-info').textContent, 'Neu');
    assert.equal(f.context.kiwi, connection); assert.equal(f.state.playing, true); assert.deepEqual(f.events, []);
    assert.equal(f.state.mode, mode); assert.equal(f.state.hz, hz);
});

test('Kiwi-Auswahl stoppt USB, Testsignal und Kiwi vor dem Oeffnen, ohne selbst zu starten', async () => {
    for (const options of [{ playing: true }, { demo: true, playing: true }, { playing: false }]) {
        const f = ui(options);
        f.context.kiwiPicker.open = () => { assert.equal(f.state.playing, false); assert.equal(f.audio(), false); f.events.push('open'); };
        await f.context.browseKiwi();
        assert.equal(f.events.at(-1), 'open');
        assert.equal(f.events.includes('stop'), options.playing);
        assert.ok(!f.events.includes('start'));
    }
    const f = ui();
    await f.context.addKiwiSource({ url: 'http://receiver.example/', name: 'Kiwi', bands: [0,30000000] });
    f.context.kiwiPicker.open = () => f.events.push('open');
    await f.context.browseKiwi();
    assert.equal(f.state.playing, false);
    assert.equal(f.audio(), false);
    assert.ok(f.events.includes('kiwi-close'));
    assert.equal(f.events.at(-1), 'open');
});

test('Gespeicherter Kiwi bricht die Statuspruefung nach zwei Sekunden mit technischer Hilfe ab', async () => {
    const f = ui(), row = { url: 'http://receiver.example/', name: 'Kiwi', bands: [0,30000000] };
    f.context.kiwiReceivers = [row];
    let deadline;
    const timeout = new AbortController();
    f.context.AbortSignal = { any: signals => AbortSignal.any(signals), timeout(ms) { deadline = ms; return timeout.signal; } };
    const error = new DOMException('signal timed out', 'TimeoutError');
    f.context.fetchKiwiStatus = async (url, signal) => {
        timeout.abort(error);
        signal.throwIfAborted();
    };
    f.context.kt = code => code === 'unreachable' ? 'Nicht erreichbar' : code;
    await f.context.switchSource('kiwi:' + row.url, { start: true });
    assert.equal(deadline, 2000);
    assert.equal(f.errorText.textContent, 'Nicht erreichbar');
    assert.equal(f.dialog.dataset.help, String(error));
    assert.equal(f.audio(), false); assert.equal(f.state.busy, false);
    assert.ok(!f.events.includes('kiwi-start'));
    assert.equal(f.context.kiwiConnectionError(new Error('signal timed out')).message, 'Nicht erreichbar');
    assert.equal(f.context.kiwiConnectionError(new Error('busy')).message, 'busy');
    const nested = new Error('unreachable', { cause: new TypeError('Failed to fetch') });
    assert.equal(f.context.kiwiConnectionError(nested).kiwiDetail, 'TypeError: Failed to fetch');
});

test('Gespeicherter Kiwi hat ab der Auswahl insgesamt 5 s bis zum Ton und kann sofort neu starten', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    const f = ui(), row = { url: 'http://receiver.example/', name: 'Kiwi', bands: [0,30000000] };
    const previous = deferred(), reply = deferred(), sockets = [];
    const Client = f.context.KiwiClient, stop = f.context.radio.stop, status = f.context.fetchKiwiStatus;
    f.context.kiwiReceivers = [row];
    f.context.kt = code => code === 'unreachable' ? 'Nicht erreichbar' : code;
    f.context.radio.stop = () => previous.promise;
    f.context.fetchKiwiStatus = () => reply.promise;
    f.context.KiwiClient = class extends KiwiClient {
        constructor(options) {
            super({ ...options, makeSocket(url) {
                const socket = { url, readyState: 0, close() { this.readyState = 3; } };
                sockets.push(socket);
                return socket;
            } });
        }
    };
    const pending = f.context.switchSource('kiwi:' + row.url, { start:true });
    t.mock.timers.tick(1000);
    previous.resolve(); await new Promise(setImmediate);
    t.mock.timers.tick(1900);
    reply.resolve({ ...await status(), connectionUrl: row.url }); await new Promise(setImmediate);
    assert.equal(sockets.length, 1);
    t.mock.timers.tick(2099);
    assert.equal(sockets.length, 2); assert.equal(f.state.busy, true);
    const late = sockets[0].onopen;
    t.mock.timers.tick(1); await pending;
    assert.equal(f.errorText.textContent, 'Nicht erreichbar');
    assert.equal(f.state.busy, false); assert.equal(f.state.playing, false);
    assert.equal(f.audio(), false); assert.equal(f.context.kiwi, null);
    assert.ok(sockets.every(s => s.readyState === 3 && !s.onmessage));
    f.context.KiwiClient = Client; f.context.radio.stop = stop; f.context.fetchKiwiStatus = status;
    await f.context.toggleReceiver();
    late(); t.mock.timers.tick(30000);
    assert.equal(f.state.playing, true); assert.equal(f.errors.length, 1);
    assert.equal(sockets.length, 2);
});

test('Bei spaetem Quellenwechsel beendet die Gesamtfrist auch die laufende Statusabfrage', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const f = ui(), row = { url: 'http://receiver.example/', name: 'Kiwi', bands: [0,30000000] };
    const previous = deferred(), reply = deferred();
    let statusSignal;
    f.context.kiwiReceivers = [row];
    f.context.radio.stop = () => previous.promise;
    f.context.fetchKiwiStatus = (url, signal) => { statusSignal = signal; return reply.promise; };
    const pending = f.context.switchSource('kiwi:' + row.url, { start:true });
    t.mock.timers.tick(4000); previous.resolve(); await new Promise(setImmediate);
    t.mock.timers.tick(999); assert.equal(statusSignal.aborted, false);
    t.mock.timers.tick(1); await pending;
    assert.equal(statusSignal.aborted, true);
    reply.resolve({ status: 'active', users: 0, users_max: 4, ext_api: 4 });
    await new Promise(setImmediate);
    assert.deepEqual(f.errors, ['unreachable']);
    assert.equal(f.state.busy, false); assert.ok(!f.events.includes('kiwi-start'));
});

test('Empfang starten begrenzt auch eine haengende Audiofreigabe und ignoriert deren spaete Antwort', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const f = ui(), row = { url: 'http://receiver.example/', name: 'Kiwi', bands: [0,30000000] };
    const audio = deferred();
    f.context.kiwiReceivers = [row]; f.$('source').value = 'kiwi:' + row.url;
    f.context.audioPlayer.start = () => audio.promise;
    const pending = f.context.toggleReceiver();
    await new Promise(setImmediate);
    t.mock.timers.tick(5000); await pending;
    audio.resolve(); await new Promise(setImmediate);
    assert.deepEqual(f.errors, ['unreachable']);
    assert.equal(f.state.busy, false); assert.equal(f.state.playing, false);
    assert.ok(!f.events.includes('kiwi-start'));
});

test('Empfangsstart setzt alle Geraeteparameter auch ohne Browseraktivierung', async () => {
    assert.ok(!main.includes("toggleReception"));
    const f = ui({ playing:true });
    f.context.navigator.userActivation = { isActive: false };
    f.provider.usb.getDevices = async () => [rtl, rsp];
    await f.context.toggleReceiver();
    assert.equal(f.state.playing, false);
    await f.context.toggleReceiver();
    assert.equal(f.state.playing, true);
    assert.ok(f.events.includes('rate:1024000'));
    assert.ok(!f.events.includes('picker'));
    const unselected = ui();
    unselected.context.navigator.userActivation = { isActive: false };
    unselected.provider.usb.getDevices = async () => [{vendorId:0x1234,productId:0x0123},rsp];
    await unselected.context.toggleReceiver();
    assert.equal(unselected.state.playing, true);
    assert.ok(unselected.events.includes('rate:8000000'));
    assert.equal(unselected.provider.device, rsp);
});

test('USB-Auswahl ohne Browseraktivierung wartet bei fehlender oder mehrdeutiger Freigabe auf Klick', async () => {
    for (const devices of [[], [rtl, rsp]]) {
        const f = ui();
        f.context.navigator.userActivation = { isActive: false };
        f.provider.usb.getDevices = async () => devices;
        f.$('usb-start-dialog').showModal = () => f.events.push('confirm');
        await f.context.toggleReceiver();
        assert.equal(f.state.busy, false);
        assert.equal(f.state.playing, false);
        assert.deepEqual(f.events, ['confirm']);
        f.context.navigator.userActivation.isActive = true;
        const starting = f.context.toggleReceiver();
        assert.deepEqual(f.events, ['confirm','picker','audio']);
        f.picker.resolve(rtl); await starting;
        assert.equal(f.state.playing, true);
    }
});

test('Programmatischer Start aktiviert Testsignal und Kiwi ohne USB-Dialog und gibt Kiwi beim Stop frei', async () => {
    const f = ui({demo:true});
    f.context.navigator.userActivation = { isActive:false };
    await f.context.toggleReceiver();
    assert.equal(f.state.playing, true);
    await f.context.toggleReceiver();
    const row = { url: 'http://receiver.example/', name: 'Kiwi test', loc: 'Berlin Deutschland', gps: [52.5, 13.4], bands: [0, 30000000] };
    await f.context.addKiwiSource(row);
    await f.context.toggleReceiver();
    assert.equal(f.state.playing, false);
    assert.equal(f.context.kiwi, null);
    assert.equal(f.$('receiver-kind').textContent, '');
    assert.equal(f.$('receiver-kind').hidden, true);
    await f.context.toggleReceiver();
    assert.equal(f.state.playing, true);
    assert.equal(f.$('receiver-kind').hidden, false);
    assert.equal(f.$('receiver-kind').textContent, 'KiwiSDR');
    assert.equal(f.$('receiver-rate').hidden, false);
    assert.equal(f.$('rtl-throughput').hidden, true);
    assert.equal(f.$('rsp-throughput-row').hidden, true);
    assert.equal(f.events.filter(e => e === 'kiwi-start').length, 2);
    assert.equal(f.events.filter(e => e === 'kiwi-close').length, 1);
    assert.ok(!f.events.includes('picker'));
});

test('Blockierter WebSocket meldet die Sperre an das Auswahlfenster, Empfang hebt sie auf', async () => {
    const f = ui({ playing: true }), row = { url: 'http://receiver.example/', name: 'Kiwi test', loc: 'Berlin Deutschland', gps: [52.5, 13.4], bands: [0, 30000000] };
    const Client = f.context.KiwiClient;
    f.context.KiwiClient = class extends Client { async start() { throw new Error('socketBlocked'); } };
    await f.context.addKiwiSource(row);
    assert.ok(f.events.includes('blocked:true'));
    f.context.KiwiClient = Client;
    await f.context.switchSource('kiwi:' + row.url, { start: true });
    assert.ok(f.events.includes('blocked:false'));
});

test('Spektrumhinweis erscheint im Signalbereich und verschwindet ohne Fehlermeldung oder Audio-Stopp', async () => {
    const f = ui(), row = { url: 'http://receiver.example/', name: 'Kiwi test', loc: '', bands: [0, 30000000] };
    let report;
    f.context.KiwiClient = class extends f.context.KiwiClient {
        constructor({ onSpectrumStatus }) { super(); report = onSpectrumStatus; }
    };
    await f.context.addKiwiSource(row);
    const notice = f.$('kiwi-spectrum-status');
    for (const code of ['spectrumRetry', 'spectrumMissing', '']) {
        report(code); assert.equal(notice.textContent, code); assert.equal(notice.hidden, !code);
        assert.equal(f.state.playing, true); assert.equal(f.audio(), true); assert.deepEqual(f.errors, []);
    }
    const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
    assert.match(html, /<canvas id="spectrum"[^>]+><\/canvas>\s*<div id="kiwi-spectrum-status" role="status"[^>]*hidden>/);
});

test('Programmatischer Start nach Neuladen aktiviert USB, Testsignal und Kiwi auch bei blockiertem AudioContext', async () => {
    for (const source of ['usb','demo','kiwi']) {
        const f = ui({demo:source === 'demo'}), { navigator, audioPlayer, receiverProfiles } = f.context;
        navigator.userActivation = { isActive: false };
        if (source === 'kiwi') {
            const row = { url: 'http://receiver.example/', name: 'Kiwi test' };
            f.context.kiwiReceivers = [row];
            f.$('source').value = 'kiwi:' + row.url;
        }
        receiverProfiles.select(rsp, 'sdrplay', {}, 'AM');
        f.provider.usb.getDevices = async () => [rtl, { ...rsp }];
        const ready = deferred();
        let muted = false;
        audioPlayer.getMuted = () => muted;
        audioPlayer.player = { context: { state: 'suspended' } };
        audioPlayer.start = () => ready.promise;
        audioPlayer.resume = async () => { audioPlayer.player.context.state = 'running'; ready.resolve(); };
        const starting = f.context.toggleReceiver();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(f.state.busy, false, source);
        assert.equal(f.state.playing, true, source);
        assert.equal(f.$('connect').disabled, false);
        if (source === 'usb') assert.equal(f.provider.kind, 'sdrplay');
        await starting;
        f.context.resumeReceiverAudio({ isTrusted:false, target:{} });
        assert.equal(audioPlayer.player.context.state, 'suspended');
        if (source !== 'demo') {
            navigator.userActivation.isActive = true;
            muted = true;
            f.context.resumeReceiverAudio({ isTrusted:true, target:{} });
            assert.equal(audioPlayer.player.context.state, 'suspended');
            muted = false;
            f.context.resumeReceiverAudio({ isTrusted:true, target:{} });
            await new Promise(resolve => setImmediate(resolve));
            assert.equal(audioPlayer.player.context.state, 'running');
            assert.equal(f.state.playing, true);
        }
        await f.context.toggleReceiver();
        assert.equal(f.state.playing, false);
    }
});

test('Kein zusaetzlicher Tonschalter, Ton beim Aufheben von Stumm automatisch fortsetzen', () => {
    const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
    assert.doesNotMatch(html + main, /audio-unlock|Ton aktivieren/);
    const f = ui({ demo:true }), { audioPlayer } = f.context;
    let muted = false, calls = 0;
    audioPlayer.setMuted = value => { muted = value; };
    audioPlayer.getMuted = () => muted;
    audioPlayer.player = { context: { state:'suspended' } };
    audioPlayer.resume = async () => { calls++; audioPlayer.player.context.state = 'running'; };
    Object.assign(f.context, { manualMuted:false, rc28:null, adMute:{ active:false, release() {} } });
    vm.runInContext(section('function setMuted(', 'function currentReceiverControls('), f.context);
    f.context.setMuted(true);
    assert.equal(calls, 0);
    f.context.setMuted(false);
    assert.equal(calls, 1);
    f.context.renderMuteState();
    assert.equal(calls, 1);
    audioPlayer.player.context.state = 'interrupted';
    f.context.resumeReceiverAudio();
    assert.equal(calls, 2);
});
