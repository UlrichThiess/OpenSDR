import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { initDabView } from '../src/dab-view.js';
import { element } from './helpers/element.js';

test('DAB-Kopfzeile folgt Programmliste und Auswahl und leert sich beim Kanalwechsel', t => {
    const oldDocument = globalThis.document, oldOption = globalThis.Option;
    t.after(() => { globalThis.document = oldDocument; globalThis.Option = oldOption; });
    const make = () => ({ ...element(), addEventListener() {}, append(...children) { this.children.push(...children); } });
    const fields = new Map();
    const $ = id => { if (!fields.has(id)) fields.set(id, make()); return fields.get(id); };
    globalThis.document = { getElementById: $, createElement: make };
    globalThis.Option = function (text, value) { this.textContent = text; this.value = value; };
    let selected = 2;
    const view = initDabView({ onChannel() {}, onSearch() {}, getSelected: () => selected, onSelect: sid => { selected = sid; view.selectionChanged(); } });
    assert.equal($('dab-count').hidden, true); assert.equal($('dab-station').hidden, true);
    view.setMode(true, true);
    view.update({ stations: [{ sid: 1, label: 'Sender A', format: 'DAB+', start: 0 }, { sid: 2, label: ' Sender B ', format: 'DAB', start: 36 }] });
    assert.equal($('dab-count').textContent, '2'); assert.equal($('dab-count').hidden, false);
    assert.equal($('dab-station').textContent, 'Sender B'); assert.equal($('dab-station').title, 'Sender B');
    selected = 1; view.selectionChanged();
    assert.equal($('dab-station').textContent, 'Sender A');
    view.update({ stations: [{ sid: 1, label: 'Sender A neu', format: 'DAB+', start: 0 }] });
    assert.equal($('dab-count').textContent, '1'); assert.equal($('dab-station').textContent, 'Sender A neu');
    view.setFrequency(99500000);
    assert.equal($('dab-channel').value, '');
    view.update({ reset: true });
    assert.equal($('dab-count').hidden, true); assert.equal($('dab-count').textContent, '');
    assert.equal($('dab-station').hidden, true); assert.equal($('dab-station').textContent, '');
    assert.equal($('dab-station').title, '');
});

test('Tatsaechlicher DAB-Moduswechsel erhaelt Frequenzen auch ausserhalb von Band III', () => {
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const code = main.slice(main.indexOf('function receiverSource()'), main.indexOf('const radio ='))
        + main.slice(main.indexOf('function changeMode('), main.indexOf('\nfunction setRdsStatus('));
    for (const receiver of ['rtl', 'sdrplay']) for (const hz of [7100000, 99500000, 178352000, 220352000, 433500000]) {
        const fields = new Map();
        const $ = id => { if (!fields.has(id)) fields.set(id, { value: id === 'dab-service' ? '' : '0', replaceChildren() {} }); return fields.get(id); };
        $('source').value = 'usb'; $('usb-receiver').value = receiver;
        let resetHz, tunings = 0;
        const parameters = [];
        const state = { hz, mode: 'AM', playing: true };
        const noop = () => {};
        runInNewContext(code + '\nchangeMode("DAB");', {
            $, state, cancelDabSearch: noop, levels: { reset: noop }, lastSpectrumTime: 0,
            document: { querySelectorAll: () => [] }, audioPlayer: { setDigital: noop, reset: noop },
            dab: { setEnabled: noop, reset: frequency => { resetHz = frequency; } }, dabView: { setMode: noop }, renderStations: noop,
            DAB_RATE: 2048000, DirectSampling: { Off: 0 },
            radio: { setSampleRate: async () => {}, setDirectSamplingMethod: async () => {}, setParameter: async (...args) => { parameters.push(args); } },
            tune: frequency => { tunings++; state.hz = frequency; }, setAxes: noop, showMessage: noop,
            getMode: mode => mode, modeParameters: () => ({ hasSquelch: () => false, hasBandwidth: () => false }),
            bandwidthOptions: { DAB: [1536000] }, Option: function () {}, locale: 'de-DE',
            rds: { setEnabled: noop }, clearRds: noop, setRdsStatus: noop, t: text => text, persistPreferences: noop,
            tpegStatus: () => '', tpegTraffic: { reset: noop }
        });
        assert.equal(state.hz, hz); assert.equal(resetHz, hz); assert.equal(tunings, 0);
        assert.equal($('sample-rate').value, '2048000'); assert.equal($('direct-sampling').value, 'off');
        assert.deepEqual(parameters, receiver === 'sdrplay' ? [['iq_offset_mode', true]] : []);
    }
});
