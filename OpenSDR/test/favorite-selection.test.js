import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { isFavoriteActive } from '../src/favorites.js';
import { initDabView } from '../src/dab-view.js';
import { nearestDabChannel } from '../src/dab.js';
import { dabStationRows } from '../src/stations.js';
import { element } from './helpers/element.js';

const hz = 178352000;
const favorites = [
    { hz, mode: 'DAB', service: 1, name: 'Mein Sender A' },
    { hz, mode: 'DAB', service: 2, name: 'Mein Sender B' },
    { hz, mode: 'DAB', name: '  SENDER   B  ' },
    { hz: 220352000, mode: 'DAB', service: 2, name: 'Sender B anderer Kanal' },
    { hz, mode: 'AM', name: 'Analog' }
];

test('DAB-Favoriten vergleichen nach Sendererkennung Programm-ID oder alten Sendernamen', () => {
    const active = selected => favorites.map(preset => isFavoriteActive(preset, { hz, mode: 'DAB', ...selected }));
    assert.deepEqual(active({}), [true, true, true, false, false]);
    assert.deepEqual(active({ service: 2, name: ' ' }), [true, true, true, false, false]);
    assert.deepEqual(active({ service: 1, name: 'Sender A' }), [true, false, false, false, false]);
    assert.deepEqual(active({ service: 2, name: 'Sender B' }), [false, true, true, false, false]);
    assert.deepEqual(active({ service: 3, name: 'Sender C' }), [false, false, false, false, false]);
    assert.equal(isFavoriteActive({ hz, mode: 'DAB', service: 1, name: 'Sender B' }, { hz, mode: 'DAB', service: 2, name: 'Sender B' }), false);
    assert.equal(isFavoriteActive({ hz, mode: 'DAB', service: 0, name: 'Eigener Name' }, { hz, mode: 'DAB', service: 0, name: 'Sender Null' }), true);
    assert.deepEqual(favorites.map(preset => isFavoriteActive(preset, { hz, mode: 'AM' })), [false, false, false, false, true]);
    assert.equal(isFavoriteActive(undefined, { hz, mode: 'DAB' }), false);
});

test('Empfangene Namen, automatische Auswahl, Sender- und Kanalwechsel aktualisieren die Favoriten', t => {
    const previous = { document: globalThis.document, Option: globalThis.Option };
    t.after(() => Object.assign(globalThis, previous));
    const make = () => ({ ...element(), value: '', addEventListener() {}, append(...children) { this.children.push(...children); } });
    const fields = new Map(), $ = id => { if (!fields.has(id)) fields.set(id, make()); return fields.get(id); };
    globalThis.document = { getElementById: $, createElement: make };
    globalThis.Option = function (text, value) { this.textContent = text; this.value = value; };
    const state = { hz, mode: 'DAB', custom: favorites };
    const noop = () => {};
    let api, active = [], refreshes = 0;
    const view = initDabView({ onChannel: noop, onSearch: noop,
        getSelected: () => $('dab-service').value === '' ? null : Number($('dab-service').value),
        onSelect: sid => api.selectDabService(sid) });
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const code = main.slice(main.indexOf('function updateDab('), main.indexOf('const favoriteBandPlan ='))
        + main.slice(main.indexOf('const renderPresets ='), main.indexOf('initFavoriteSortMenu('))
        + '\n({ updateDab, selectDabService, renderPresets });';
    api = runInNewContext(code, { $, state, dabView: view, isFavoriteActive, nearestDabChannel, dabStationRows,
        dabScanner: { receive: noop }, dab: { select: noop }, audioPlayer: { reset: noop },
        dlsHistory: { receive: noop, select: noop }, tpegTraffic: { reset: noop }, tpegStatus: () => '',
        receiverSource: () => 'usb', cancelDabSearch: noop, renderStations: noop, persistPreferences: noop,
        favoriteBandPlan: () => [],
        initFavorites: (_list, options) => ({ refreshActive() {
            active = favorites.map(preset => options.isActive(preset)); refreshes++;
        } })
    });
    api.updateDab({ reset: true });
    assert.deepEqual(active, [true, true, true, false, false]);
    api.updateDab({ stations: [{ sid: 1, label: '', format: 'DAB+', start: 0 }] });
    assert.equal($('dab-service').value, '1');
    assert.deepEqual(active, [true, true, true, false, false]);
    const stations = [{ sid: 1, label: 'Sender A', format: 'DAB+', start: 0 }, { sid: 2, label: 'Sender B', format: 'DAB', start: 36 }];
    api.updateDab({ stations });
    assert.deepEqual(active, [true, false, false, false, false]);
    api.selectDabService(2);
    assert.deepEqual(active, [false, true, true, false, false]);
    const before = refreshes;
    api.updateDab({ quality: { locked: true } });
    assert.equal(refreshes, before, 'Reine Qualitaetsmeldungen zeichnen Favoriten nicht neu');
    state.hz = 220352000;
    api.updateDab({ reset: true });
    assert.equal(view.selectedName(), '');
    assert.deepEqual(active, [false, false, false, true, false]);
    state.hz = hz; $('dab-service').value = '';
    api.updateDab({ reset: true });
    assert.deepEqual(active, [true, true, true, false, false]);
    api.updateDab({ stations });
    assert.deepEqual(active, [true, false, false, false, false]);
});
