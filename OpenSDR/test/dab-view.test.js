import { channelScheme } from '../src/channel-span.js';
import { selectBandwidth } from '../src/bandwidth.js';
import { isFtMode } from '../src/ft8/modes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { initDabView } from '../src/dab-view.js';
import { element } from './helpers/element.js';

test('DAB-Zaehler und Senderauswahl folgen der Programmliste und leeren sich beim Kanalwechsel', t => {
    const oldDocument = globalThis.document, oldOption = globalThis.Option;
    t.after(() => { globalThis.document = oldDocument; globalThis.Option = oldOption; });
    const make = () => ({ ...element(), addEventListener(type,fn) { this[type]=fn; }, append(...children) { this.children.push(...children); } });
    const fields = new Map();
    const $ = id => { if (!fields.has(id)) fields.set(id, make()); return fields.get(id); };
    globalThis.document = { getElementById: $, createElement: make };
    globalThis.Option = function (text, value) { this.textContent = text; this.value = value; };
    let selected = 2;
    const view = initDabView({ onChannel() {}, onSearch() {}, getSelected: () => selected, onSelect: sid => { selected = sid; view.selectionChanged(); } });
    assert.equal($('dab-count').hidden, true);
    view.setMode(false, false);
    assert.equal($('dab-status').textContent, ''); assert.equal($('dab-status').hidden, true);
    view.setMode(true, true);
    view.update({ stations: [{ sid: 1, label: 'Sender A', format: 'DAB+', start: 0 }, { sid: 2, label: ' Sender B ', format: 'DAB', start: 36 }] });
    assert.equal($('dab-count').textContent, '2'); assert.equal($('dab-count').hidden, false);
    assert.equal(view.selectedName().trim(), 'Sender B');
    selected = 1; view.selectionChanged();
    assert.equal(view.selectedName(), 'Sender A');
    view.update({ stations: [{ sid: 1, label: 'Sender A neu', format: 'DAB+', start: 0 }] });
    assert.equal($('dab-count').textContent, '1'); assert.equal(view.selectedName(), 'Sender A neu');
    const picker=$('dab-channel'), hz=Number(picker.children[1].value);
    view.setChannels([hz]); view.setFrequency(hz);
    assert.equal(picker.children.length,3);
    picker.value='all'; picker.change();
    assert.ok(picker.children.length>3);
    assert.equal(picker.children.at(-1).value,'found');
    picker.value='found'; picker.change();
    assert.equal(picker.children.length,3);
    assert.equal(picker.value,String(hz));
    view.setFrequency(99500000);
    assert.equal($('dab-channel').value, '');
    view.update({ reset: true });
    assert.equal($('dab-count').hidden, true); assert.equal($('dab-count').textContent, '');
    assert.equal(view.selectedName(), '');
});

test('Tatsaechlicher DAB-Moduswechsel erhaelt Frequenzen auch ausserhalb von Band III', () => {
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const sourceStart = main.indexOf('function receiverSource()');
    const code = main.slice(sourceStart, main.indexOf('\n}', sourceStart) + 2)
        + main.slice(main.indexOf('const autoPassband ='), main.indexOf('\nfunction clearRds('));
    for (const receiver of ['rtl', 'sdrplay']) for (const hz of [7100000, 99500000, 178352000, 220352000, 433500000]) {
        const fields = new Map();
        const $ = id => { if (!fields.has(id)) fields.set(id, { value: id === 'dab-service' ? '' : '0', ownerDocument:{createElement:()=>({})},replaceChildren() {} }); return fields.get(id); };
        $('source').value = 'usb'; $('usb-receiver').value = receiver;
        let resetHz, tunings = 0;
        const parameters = [];
        const state = { hz, mode: 'AM', playing: true, rf: { refresh() {}, followRate() {} } };
        const noop = () => {};
        runInNewContext(code + '\nchangeMode("DAB");', {
            isFtMode, channelScheme, $, state, updateReceptionPanels:noop, updateModeSettings:noop, isKiwi: () => false, kiwi: null, cancelDabSearch: noop, levels: { reset: noop }, lastSpectrumTime: 0,
            modeButtons: [], audioPlayer: { setDigital: noop, reset: noop },
            dab: { setEnabled: noop, reset: frequency => { resetHz = frequency; } }, dabView: { setMode: noop }, renderStations: noop,
            DAB_RATE: 2048000, DirectSampling: { Off: 0 },
            radio: { setSampleRate: async () => {}, setDirectSamplingMethod: async () => {}, setParameter: async (...args) => { parameters.push(args); } },
            tune: frequency => { tunings++; state.hz = frequency; }, setAxes: noop, showMessage: noop,
            getMode: mode => mode, modeParameters: () => ({ hasSquelch: () => false, hasBandwidth: () => false }),
            selectBandwidth, Option: function () {}, locale: 'de-DE',
            rds: { setEnabled: noop }, clearRds: noop, renderPresets: { refreshActive: noop }, t: text => text, persistPreferences: noop,
            tpegStatus: () => '', tpegTraffic: { reset: noop }
        });
        assert.equal(state.hz, hz); assert.equal(resetHz, hz); assert.equal(tunings, 0);
        assert.equal($('sample-rate').value, '2048000'); assert.equal($('direct-sampling').value, 'off');
        assert.deepEqual(parameters, receiver === 'sdrplay' ? [['iq_offset_mode', true]] : []);
    }
});
