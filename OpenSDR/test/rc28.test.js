import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as next } from 'node:timers/promises';
import { Rc28, rc28Settings, decodeReport, sensitivityDivisors } from '../src/rc28.js';
import { createRfZoom, resolutionForZoom } from '../src/plot-zoom.js';
import { dialQueue, dialTarget, initRc28 } from '../src/rc28-controls.js';

class Target extends EventTarget {
    emit(type, fields) { this.dispatchEvent(Object.assign(new Event(type), fields)); }
}

function report(speed, direction, buttons = 7, numbered = false) {
    const bytes = new Uint8Array(32);
    bytes.set([1, speed, 0, direction, 0, buttons]);
    return { reportId: Number(numbered), data: new DataView(bytes.buffer, Number(numbered)) };
}

class Device extends Target {
    vendorId = 0x0c26;
    productId = 0x001e;
    writes = [];
    async open() { this.opened = true; }
    async close() { this.opened = false; }
    async sendReport(id, data) { this.writes.push([id, data.length, data[0], data[1]]); }
    input(...args) { this.emit('inputreport', { device: this, ...report(...args) }); }
}

function fixture(input) {
    const hid = new Target(), device = new Device();
    const settings = rc28Settings(input), turns = [], actions = [], errors = [];
    hid.requestDevice = async ({ filters }) => {
        assert.deepEqual(filters, [{ vendorId: 0x0c26, productId: 0x001e }]);
        return [device];
    };
    hid.getDevices = async () => [device];
    const dial = new Rc28({ hid, settings, change() {}, action: name => actions.push(name),
        turn: steps => turns.push(steps), error: error => errors.push(error) });
    return { dial, settings, hid, device, turns, actions, errors };
}

test('RC-28 wertet Richtung, Beschleunigung und beide HID-Reportformen aus', () => {
    assert.equal(decodeReport(report(1, 1)).steps, 1);
    assert.equal(decodeReport(report(2, 2)).steps, -2);
    assert.equal(decodeReport(report(6, 1)).steps, 12);
    assert.deepEqual(decodeReport(report(14, 2, 6, true)), { steps: -56, pressed: 1 });
    assert.equal(decodeReport(report(6, 0)).steps, 0);
    assert.equal(decodeReport({ ...report(2, 2), reportId: 3 }), null);
    assert.equal(decodeReport({ reportId: 0, data: new DataView(new ArrayBuffer(4)) }), null);
    assert.equal(decodeReport({ reportId: 0, data: new DataView(new ArrayBuffer(32)) }), null);
});

test('RC-28 haelt Tasten ohne Wiederholung, dreht gleichzeitig und signalisiert Stumm', async () => {
    const { dial, settings, device, turns, actions, errors } = fixture();
    await dial.connect();
    assert.equal(settings.enabled, true);
    assert.deepEqual(device.writes[0], [0, 32, 1, 7]);
    device.input(0, 0, 5);
    device.input(1, 1, 5);
    device.input(2, 2, 3);
    device.input(0, 0, 6);
    device.input(0, 0, 6);
    device.input(0, 0, 7);
    dial.updateLeds(true);
    await next();
    assert.deepEqual(actions, ['smaller', 'larger', 'mute']);
    assert.deepEqual(turns, [1, -2]);
    assert.deepEqual(device.writes.at(-1), [0, 32, 1, 6]);
    await dial.close();
    assert.deepEqual(device.writes.at(-1), [0, 32, 1, 15]);
    device.input(1, 1);
    assert.equal(turns.length, 2);
    assert.equal(device.opened, false);
    assert.equal(settings.enabled, false);
    assert.deepEqual(errors, []);
});

test('RC-28 verbindet nur freigegebene passende Geraete und beachtet manuelles Trennen', async () => {
    const { dial, settings, device, hid, turns } = fixture({ enabled: true });
    hid.requestDevice = () => assert.fail('Kein Browserdialog bei Wiederherstellung');
    device.collections = [{ outputReports: [{ reportId: 1 }] }];
    await dial.restore();
    assert.deepEqual(device.writes.at(-1), [1, 31, 7, 0]);
    hid.emit('disconnect', { device });
    await next();
    assert.equal(settings.enabled, true);
    assert.equal(dial.device, null);
    hid.emit('connect', { device: { vendorId: 0x0c26, productId: 17 } });
    assert.equal(dial.device, null);
    hid.emit('connect', { device });
    await next();
    device.input(1, 1);
    assert.deepEqual(turns, [1]);
    await dial.close();
    hid.emit('connect', { device });
    assert.equal(dial.device, null);
});

test('RC-28 ignoriert abgebrochene Auswahl und veraltete Verbindungsversuche', async () => {
    const { dial, hid, device, errors } = fixture();
    hid.requestDevice = async () => [];
    await dial.connect();
    assert.ok(!dial.busy && !dial.device);
    let resolve;
    hid.requestDevice = () => new Promise(done => { resolve = done; });
    const opening = dial.connect();
    await dial.close(true);
    resolve([device]);
    await opening;
    assert.ok(!device.opened);
    assert.deepEqual(errors, []);
});

test('RC-28 bleibt bei einem LED-Fehler bedienbar und meldet den Fehler nur einmal', async () => {
    const { dial, device, errors, actions } = fixture({ ptt: 'off', f1: 'up' });
    device.sendReport = async () => { throw Error('LED'); };
    await dial.connect();
    device.input(0, 0, 4);
    device.input(0, 0, 7);
    dial.updateLeds(true);
    await next();
    assert.deepEqual(actions, ['up']);
    assert.equal(errors.length, 1);
    assert.deepEqual(rc28Settings({ enabled: 'true', ptt: 'transmit' }), rc28Settings());
});

test('RC-28 sammelt Impulse, wahrt Schrittweite und Bandgrenzen und verwirft veraltete Ziele', () => {
    const state = { hz: 7100123, step: 10, source: 'usb' }, tuned = [];
    let run;
    const queue = dialQueue({ read: () => state, tune: hz => tuned.push(hz),
        schedule: fn => { run = fn; }, cancel: () => { run = null; } });
    queue.turn(3);
    state.step = 1;
    queue.turn(-5);
    run();
    assert.deepEqual(tuned, [7100145]);
    queue.turn(10);
    state.source = 'kiwi';
    run();
    queue.turn(1);
    state.hz++;
    run();
    queue.turn(1);
    queue.clear();
    assert.equal(run, null);
    assert.equal(tuned.length, 1);
    assert.equal(dialTarget(100002, -1000), 99002);
    assert.equal(dialTarget(1002, -1000), 1000);
    assert.equal(dialTarget(100002, -1000, [100000, 30e6]), 100000);
    assert.equal(dialTarget(1766000000, 1000, [1000,1766000000]), 1766000000);
    assert.equal(dialTarget(1999999999, 1000), 2000000000);
    assert.equal(dialTarget(29999999, 100, [100000, 30e6]), 30e6);
});

test('RC-28 integriert Auswahl, Tastenbelegung, Lautstaerke und Stumm im Einstellungsmenue', async t => {
    class Control extends Target {
        classList = { toggle() {} };
        options = [];
        add(option) { this.options.push(option); }
        click() { this.emit('click'); }
        setAttribute(name, value) { this[name] = value; }
    }
    const ids = ['rf-frequency','rc28-toggle','rc28-status','rc28-connect','rc28-sensitivity','rc28-sensitivity-label','rc28-panel','rc28-f1','rc28-f2','rc28-ptt','audio-mute','volume'];
    const ui = Object.fromEntries(ids.map(id => [id, new Control()]));
    const globals = { document: globalThis.document, Option: globalThis.Option };
    t.after(() => Object.assign(globalThis, globals));
    globalThis.document = Object.assign(new Target(), { getElementById: id => ui[id] });
    ui['rf-frequency'].toggleAttribute = (name, value) => { ui['rf-frequency'][name] = value; };
    globalThis.Option = class { constructor(text, value) { Object.assign(this, { text, value }); } };
    const { hid, device } = fixture();
    const settings = rc28Settings();
    let saves = 0, clicks = 0, delta = 0;
    ui['rc28-panel'].hidden = true;
    ui['audio-mute'].addEventListener('click', () => clicks++);
    ui.volume.value = '60';
    const tuned = [];
    const plot = { zoom: 1, frequencyOffset: 0 };
    const resolutions = new Set([1024]);
    const zoom = createRfZoom(plot, () => resolutions.add(resolutionForZoom(plot.zoom))).spectrum;
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const dial = initRc28({ settings, hid, muted: false, zoom, save: () => saves++, step: n => delta += n, report: assert.fail,
        read: () => ({ hz: 7100123, step: 10, source: 'usb' }), tune: hz => tuned.push(hz) });
    ui['rc28-toggle'].click();
    assert.equal(ui['rc28-panel'].hidden, false);
    assert.equal(ui['rc28-toggle']['aria-expanded'], 'true');
    ui['rc28-toggle'].click();
    assert.equal(ui['rc28-panel'].hidden, true);
    assert.equal(ui['rc28-toggle']['aria-expanded'], 'false');
    ui['rc28-toggle'].click();
    ui['rc28-connect'].click();
    await next();
    assert.equal(ui['rc28-status'].textContent, 'Verbunden');
    assert.equal(ui['rc28-connect'].hidden, true);
    assert.equal(ui['rc28-connect'].textContent, 'Verbinden …');
    const sensitivity = ui['rc28-sensitivity'];
    assert.equal(sensitivity.value, 'normal');
    assert.deepEqual(sensitivity.options.map(option => option.text), [
        'Sehr niedrig (64x)', 'Niedrig (32x)', 'Normal (16x)', 'Hoch (8x)', 'Sehr hoch (4x)'
    ]);
    device.input(1, 1);
    sensitivity.value = 'low';
    sensitivity.emit('change');
    assert.equal(settings.sensitivity, 'low');
    for (let i=0; i<31; i++) device.input(1, 1);
    t.mock.timers.tick(50);
    assert.deepEqual(tuned, [], 'Kein Restimpuls der alten Stufe');
    device.input(1, 1);
    t.mock.timers.tick(50);
    assert.deepEqual(tuned, [7100130]);
    device.input(0, 0, 5);
    device.input(0, 0, 7);
    assert.equal(delta, -1);
    device.input(0, 0, 6);
    device.input(0, 0, 7);
    assert.equal(clicks, 1);
    ui['rc28-f2'].value = 'louder';
    ui['rc28-f2'].emit('change');
    assert.equal(settings.f2, 'louder');
    device.input(0, 0, 3);
    device.input(0, 0, 7);
    assert.equal(ui.volume.value, 65);
    assert.equal(saves, 3);

    // F1 und F2 kommen getrennt an. Beim Halten nur einmal umschalten.
    const active = () => ui['rf-frequency']['data-rc28-zoom'];
    device.input(0, 0, 5);
    device.input(0, 0, 1);
    device.input(0, 0, 1);
    device.input(0, 0, 3);
    device.input(0, 0, 7);
    assert.equal(active(), true);
    assert.equal(delta, -1);
    assert.equal(ui.volume.value, 65);
    let time = 0;
    const finish = () => { for (let i = 0; i < 80 && zoom.moving; i++) zoom.advance(time += 16); };
    device.input(1, 1);
    zoom.advance(time += 16);
    assert.ok(zoom.getFactor() > 1 && zoom.getFactor() < 2 ** (1 / 64));
    device.input(8, 1); device.input(7, 1); device.input(1, 1); finish();
    assert.equal(zoom.getFactor(), Math.SQRT2);
    device.input(100, 1); finish(); assert.equal(zoom.getFactor(), 32);
    assert.deepEqual([...resolutions], [1024, 2048, 4096, 8192, 16384]);
    resolutions.clear();
    device.input(100, 2); finish(); assert.equal(zoom.getFactor(), 1);
    assert.equal([...resolutions].at(-1), 1024);
    document.emit('mousemove');
    assert.equal(active(), false);
    device.input(8, 1); device.input(8, 1);
    device.input(0, 0, 1); device.input(0, 0, 7);
    assert.equal(active(), true);
    t.mock.timers.tick(50);
    assert.deepEqual(tuned, [7100130], 'Kein nachlaufender Frequenzschritt im Zoommodus');
    device.input(0, 0, 1); device.input(0, 0, 7);
    assert.equal(active(), false);
    device.input(8, 2); device.input(8, 2); t.mock.timers.tick(50);
    assert.deepEqual(tuned, [7100130,7100120]);

    for (let n = 1; n <= 2; n++) {
        device.input(0, 0, 6); device.input(0, 0, 7);
        t.mock.timers.tick(180);
        device.input(0, 0, 6); device.input(0, 0, 6); device.input(0, 0, 7);
        t.mock.timers.tick(500);
        assert.equal(clicks, 1 + 2 * n);
    }
    device.input(0, 0, 1); device.input(0, 0, 7);
    device.input(0, 0, 6);
    await dial.close();
    t.mock.timers.tick(500);
    assert.equal(clicks, 6); assert.equal(active(), false);
    assert.equal(ui['rc28-connect'].hidden, false);
});

test('RC-28 setzt entfallene und ungueltige Stufen auf Normal zurueck', () => {
    for (const sensitivity of [undefined, 'medium', 'unknown', 0, 'toString', null]) {
        const saved = rc28Settings({ enabled: true, f1: 'up', sensitivity });
        assert.equal(saved.sensitivity, 'normal');
        assert.equal(saved.enabled, true);
        assert.equal(saved.f1, 'up');
    }
});

test('Fuenf Empfindlichkeiten zaehlen Teilimpulse in beiden Richtungen und erhalten die Beschleunigung', () => {
    for (const [level, pulses] of [['veryLow', 64], ['low', 32], ['normal', 16], ['high', 8], ['veryHigh', 4]]) {
        const divisor = sensitivityDivisors[rc28Settings({ sensitivity: level }).sensitivity];
        const state = { hz: 7100120, step: 10, source: 'usb' };
        let run;
        const queue = dialQueue({ read: () => state, tune: hz => { state.hz = hz; },
            schedule: fn => { run = fn; }, cancel: () => { run = null; } });
        for (let i = 1; i < pulses; i++) queue.turn(1, divisor);
        assert.equal(run, undefined);
        queue.turn(1, divisor);
        run();
        assert.equal(state.hz, 7100130);
        queue.turn(-pulses, divisor);
        run();
        assert.equal(state.hz, 7100120);
        run = null;
        queue.turn(decodeReport(report(12, 1)).steps, divisor);
        if (pulses > 48) assert.equal(run, null);
        else run();
        assert.equal(state.hz, 7100120 + Math.trunc(48 / pulses) * 10);
        queue.turn(-1);
        run();
        assert.equal(state.hz, 7100110 + Math.trunc(48 / pulses) * 10);
    }
});

test('Richtungswechsel gleicht Teilimpulse aus, Quellen- und Schrittwechsel verwerfen Reste', () => {
    const state = { hz: 7100123, step: 10, source: 'usb' };
    let run;
    const queue = dialQueue({ read: () => state, tune: hz => { state.hz = hz; }, schedule: fn => { run = fn; } });
    queue.turn(3, 4);
    queue.turn(-3, 4);
    queue.turn(-2, 4);
    state.step = 100;
    queue.turn(-2, 4);
    state.source = 'demo';
    queue.turn(-2, 4);
    assert.equal(run, undefined);
    queue.turn(-2, 4);
    run();
    assert.equal(state.hz, 7100100);
});

test('RC-28 erreicht aus einer exakten Senderfrequenz den naechsten Rasterpunkt in Drehrichtung', () => {
    assert.equal(dialTarget(5209123, 10, undefined, 10), 5209130);
    assert.equal(dialTarget(5209123, -10, undefined, 10), 5209120);
    assert.equal(dialTarget(5209123, 300, undefined, 100), 5209400);
    assert.equal(dialTarget(5209123, -300, undefined, 100), 5208900);
    assert.equal(dialTarget(29999999, 100000000, [0,30000000], 100000000), 29999999);
    assert.equal(dialTarget(6000123, -1000, [6000123,7000000], 1000), 6000123);
});

test('Ein verspaeteter RC-28-Impuls stellt nach dem Schrittwechsel keine feinen Stellen wieder her', () => {
    const state = { hz: 5209120, step: 1, source: 'usb' };
    let run;
    const queue = dialQueue({ read: () => state, tune: hz => { state.hz = hz; }, schedule: fn => { run = fn; } });
    queue.turn(3);
    state.step = 10;
    queue.turn(1,16);
    run();
    assert.equal(state.hz,5209120);
});
