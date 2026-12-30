// Die Listenansicht ist von der Abstimmung und den Hardwareparametern unabhaengig.
export const stationDefaults = {
    'station-search':'', 'station-area':'all', 'station-band':'all', 'band-search':'',
    'station-spectrum':false, 'station-radius':true, 'station-now':false,
    'station-date':'', 'station-time':''
};

const choice = (value, values, fallback) => values.includes(value) ? value : fallback;
function selection(input) {
    const controls = {};
    controls['station-band'] = typeof input['station-band'] === 'string' && /^[a-z0-9-]{1,60}$/.test(input['station-band']) ? input['station-band'] : 'all';
    if (['sw-60a','sw-60b'].includes(controls['station-band'])) controls['station-band'] = 'sw-60';
    if (controls['station-band'] === 'adsb-uat') controls['station-band'] = 'adsb';
    const area = input['station-area'] ?? input['band-group'];
    if (area === 'beacons') controls['station-band'] = controls['station-band'].replace(/^beacons-/, 'ham-');
    const migratedArea = area === 'beacons' ? 'ham' : area === 'longwave' ? 'frequency' : area;
    controls['station-area'] = choice(migratedArea, ['all', 'ham', 'dx', 'sat', 'fax', 'drm', 'sw', 'frequency', 'broadcast', 'bos', 'air', 'marine', 'personal', 'utility', 'pirate'], 'all');
    return controls;
}

export function stationControls(input, followNow, now) {
    const controls = { ...stationDefaults, ...selection(input) };
    for (const id of ['station-spectrum','station-radius','station-now']) {
        if (typeof input[id]==='boolean') controls[id] = input[id];
    }
    const query = input['station-search'] || input['radio-dial-search'];
    controls['station-search'] = typeof query === 'string' ? query.slice(0, 500) : '';
    controls['band-search'] = typeof input['band-search'] === 'string' ? input['band-search'].slice(0, 100) : '';
    const iso = now.toISOString();
    const date = input['station-date'];
    const validDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
    controls['station-date'] = !followNow && validDate ? date : iso.slice(0, 10);
    // Der Sendeplan arbeitet minutengenau. Nur manuell gesetzte Sekunden gehoeren in die Sicherung.
    controls['station-time'] = !followNow && typeof input['station-time'] === 'string' && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(input['station-time']) ? input['station-time'] : iso.slice(11, 16);
    return controls;
}

export function stationProfile(input = {}, now = new Date()) {
    const followNow = input.followNow !== false;
    const controls = stationControls(input.controls || {}, followNow, now);
    const sort = {
        key: input.sort?.key==='language' ? 'mode' : choice(input.sort?.key,['frequency','name','mode','country'],'frequency'),
        direction: input.sort?.direction===-1 ? -1 : 1
    };
    const result = {controls, followNow, sort};
    if (input.automatic===true) result.automatic = true;
    if (input.pendingArea) result.pendingArea = selection({'station-area':input.pendingArea})['station-area'];
    if (Number.isFinite(input.scrollTop) && input.scrollTop>=0) result.scrollTop = Math.round(input.scrollTop);
    // Bei einer laufenden Suche braucht Esc auch die vorherige Auswahl und Filter.
    const before = input.before;
    if (controls['station-search'].trim() && before && typeof before==='object') {
        const previous = selection({'station-area':before.area,'station-band':before.band});
        const saved = result.before = {
            area:previous['station-area'], band:previous['station-band'], alternatives:before.alternatives===true,
            filters:{'station-spectrum':before.filters?.['station-spectrum']===true,
                'station-radius':before.filters?.['station-radius']!==false}
        };
        if (Number.isFinite(before.hit?.hz)) {
            saved.hit = {hz:before.hit.hz};
            if (typeof before.hit.kind==='string') saved.hit.kind = before.hit.kind.slice(0,60);
        }
    }
    return result;
}

export function normalizeStationProfiles(value, receivers, usb, now) {
    const devices = {};
    const keys = new Set(['demo','rtl','sdrplay',...Object.keys(usb.devices),...receivers.map(row=>'kiwi:'+row.url)]);
    for (const key of keys) {
        const view = value?.devices?.[key];
        if (view?.controls && typeof view.controls==='object') devices[key] = stationProfile(view,now);
    }
    const lastKiwi = value?.lastKiwi?.controls ? stationProfile(value.lastKiwi,now) : null;
    return {devices,lastKiwi};
}

export function stationReceiverKey(controls, selected) {
    if (controls.source!=='usb') return controls.source;
    const kind = controls['usb-receiver'];
    return selected?.startsWith(kind+':') ? selected : kind;
}

export class StationProfiles {
    constructor(value) {
        this.value = value;
        this.active = null;
    }
    remember(view, nextKey = this.active) {
        if (!this.active) return;
        const saved = stationProfile(view);
        this.value.devices[this.active] = saved;
        // Beim Wechsel die laufende Ansicht auch fuer den naechsten Start
        // mit dem neuen Empfaenger sichern. Alte Sicherungen bleiben lesbar.
        if (nextKey !== this.active) this.value.devices[nextKey] = saved;
        if (this.active.startsWith('kiwi:') || nextKey.startsWith('kiwi:')) this.value.lastKiwi = saved;
        this.active = nextKey;
    }
    select(key, legacy) {
        const {devices,lastKiwi} = this.value;
        const fallback = key.startsWith('kiwi:') ? lastKiwi : devices[key.split(':')[0]];
        this.active = key;
        // Beim ersten Anschluss eines USB-Geraets die vorab gesetzten Filter uebernehmen.
        return stationProfile(devices[key] ?? fallback ?? legacy);
    }
}
