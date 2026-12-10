import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { RspProvider } from '../src/rsp-source.js';
const device = serialNumber => ({ vendorId: 0x1df7, productId: 0x3020, serialNumber });
const deferred = () => { let resolve, reject; const promise = new Promise((ok, no) => { resolve = ok; reject = no; }); return { promise, resolve, reject }; };
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const toggle = main.slice(main.indexOf('async function toggleReceiver()'), main.indexOf('function loadPresets()'));

test('Empfang starten oeffnet USB-Auswahl im Klick, bevor Radio-Warteschlange und Audio asynchron fortfahren', async () => {
    let gesture = true, prompts = 0, playing = false, audioGesture = false;
    const chosen = device('A'), picker = deferred(), queue = deferred(), events = [];
    const usb = { requestDevice: () => { assert.equal(gesture, true); prompts++; events.push('picker'); return picker.promise; },
        getDevices: async () => [chosen] };
    const rspProvider = new RspProvider(() => ({}), () => {}, usb);
    const state = { busy: false, playing: false, mode: 'WBFM' }, errors = [];
    const context = vm.createContext({ state, rspProvider, navigator: { usb }, window: { isSecureContext: true },
        $: () => ({ value: 'sdrplay' }), t: x => x, tr: (strings, ...values) => strings.reduce((s, part, i) => s + (values[i-1] ?? '') + part),
        status: () => {}, clearCharts: () => {}, clearRds: () => {}, rds: { reset: () => {} },
        radio: { start: async () => { events.push('radio'); await queue.promise; assert.equal(await rspProvider.getDevice(), chosen); playing = true; },
            isPlaying: () => playing, stop: async () => { playing = false; } },
        audioPlayer: { start: async () => { audioGesture = gesture; events.push('audio'); }, stop: async () => {} },
        dab: { setRunning: () => {} }, dabView: null, setRdsStatus: () => {}, showMessage: (message, error) => { if (error) errors.push(message); }
    });
    vm.runInContext(toggle, context);
    const starting = context.toggleReceiver();
    assert.equal(prompts, 1); assert.equal(audioGesture, true); assert.deepEqual(events, ['picker', 'radio', 'audio']);
    gesture = false; picker.resolve(chosen); queue.resolve(); await starting;
    assert.deepEqual(errors, []); assert.equal(state.playing, true); assert.equal(state.busy, false);
});

test('Jeder Start oeffnet auch bei gespeichertem RSPduo die Auswahl unmittelbar', async () => {
    const chosen = device('A'); let prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => [device('B'), chosen], requestDevice: () => { prompts++; return Promise.resolve(chosen); } });
    provider.identity = { ...chosen }; await provider.restore();
    for (let n = 0; n < 2; n++) {
        const selected = provider.selectForStart(); assert.equal(prompts, n + 1);
        await selected; assert.equal(await provider.getDevice(), chosen);
    }
});

test('Fehlende gespeicherte Berechtigung und laufende Wiederherstellung verzoegern den Klickdialog nicht', async () => {
    const chosen = device('A'), lookup = deferred(), selection = deferred(); let prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: () => lookup.promise, requestDevice: () => { prompts++; return selection.promise; } });
    provider.identity = { ...chosen };
    const restoring = provider.restore(), selecting = provider.selectForStart();
    assert.equal(prompts, 1);
    selection.resolve(chosen); await selecting;
    lookup.resolve([]); await restoring;
    assert.equal(provider.device, chosen, 'Spaete Wiederherstellung darf Klickauswahl nicht ersetzen');
});

test('USB-Neuanmeldung nach Firmware verwendet das neue USBDevice ohne weiteren Dialog', async () => {
    const boot = device('A'), ready = device('A'); let current = boot, prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => [current], requestDevice: async () => { prompts++; return boot; } });
    await provider.select(); current = ready;
    assert.equal(await provider.getDevice(), ready);
    assert.equal(await provider.getDevice(), ready); assert.equal(prompts, 1);
});

test('Get ohne Freigabe und abgezogenes Geraet oeffnen niemals einen nachtraeglichen Dialog', async () => {
    const chosen = device('A'); let connected = true, prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => connected ? [chosen] : [], requestDevice: async () => { prompts++; return chosen; } });
    await assert.rejects(provider.get(), /Gerät auswählen/); assert.equal(prompts, 0);
    await provider.select(); connected = false;
    await assert.rejects(provider.getDevice(), /Gerät auswählen/); assert.equal(prompts, 1); assert.equal(provider.device, null);
    connected = true; await provider.selectForStart(); assert.equal(prompts, 2);
});

test('Abbruch verwirft den Start und der naechste Klick kann erneut auswaehlen', async () => {
    const cancelled = new Error('cancelled'); cancelled.name = 'NotFoundError';
    const chosen = device('A'); let prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => [chosen], requestDevice: () => ++prompts === 1 ? Promise.reject(cancelled) : Promise.resolve(chosen) });
    await assert.rejects(provider.selectForStart(), { name: 'NotFoundError' });
    await assert.rejects(provider.get(), { name: 'NotFoundError' });
    await provider.selectForStart(); assert.equal(await provider.getDevice(), chosen); assert.equal(prompts, 2);
});

test('Gespeicherte Seriennummer waehlt keinen anderen oder mehrdeutigen Empfaenger aus', async () => {
    for (const devices of [[device('B')], [device('A'), device('A')]]) {
        const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => devices, requestDevice: () => assert.fail('Hintergrunddialog') });
        provider.identity = { ...device('A') }; await provider.restore(); assert.equal(provider.device, null);
        await assert.rejects(provider.get(), /Gerät auswählen/);
    }
});
