export const settingsStateKey = 'opensdr-settings-state-v1';
const keys = ['websdr-preferences-v1', 'websdr-layout-v3', 'websdr-presets', 'opensdr-rds-history-v1'];
const managed = new Set(keys);

function readState(storage) {
    const raw = storage.getItem(settingsStateKey);
    if (!raw) return null;
    let state;
    try { state = JSON.parse(raw); } catch { return null; }
    return state?.version === 1 && typeof state.revision === 'string' && state.revision
        && state.values && keys.every(key => Object.hasOwn(state.values, key)) ? state : null;
}

// Jede geladene Seite hat ihre eigene Revision. Nach einem Import darf eine
// noch offene alte Seite den neuen Stand nicht mit ihren alten Werten ersetzen.
export function createLocalSettings() {
    const revisions = new WeakMap();
    function remember(storage, state) {
        if (!revisions.has(storage)) revisions.set(storage, state?.revision ?? null);
    }
    return {
        readLocal(key, fallback = null, storage) {
            try {
                storage ??= globalThis.localStorage;
                if (managed.has(key)) {
                    const state = readState(storage); remember(storage, state);
                    if (state) return state.values[key] ?? fallback;
                }
                return JSON.parse(storage.getItem(key)) ?? fallback;
            } catch { return fallback; }
        },
        writeLocal(key, value, storage) {
            try {
                storage ??= globalThis.localStorage;
                if (managed.has(key)) {
                    const state = readState(storage); remember(storage, state);
                    if (revisions.get(storage) !== (state?.revision ?? null)) return false;
                    if (state) {
                        storage.setItem(settingsStateKey, JSON.stringify({ ...state, values: { ...state.values, [key]: value } }));
                        return true;
                    }
                }
                storage.setItem(key, JSON.stringify(value));
                return true;
            } catch { return false; }
        },
        storeLocalSettings(entries, storage = globalThis.localStorage) {
            const values = Object.fromEntries(entries);
            if (!keys.every(key => Object.hasOwn(values, key))) throw new Error('Incomplete settings');
            remember(storage, readState(storage));
            const revision = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
            // Ein einziger Schreibvorgang uebernimmt alle vier Bereiche zusammen.
            // Bei einem Speicherfehler bleibt der bisherige Stand unveraendert.
            storage.setItem(settingsStateKey, JSON.stringify({ version: 1, revision, values }));
            // Alte Programmstaende koennen diese Schluessel erneut schreiben;
            // sobald der gemeinsame Stand existiert, werden sie nicht mehr gelesen.
            for (const key of keys) { try { storage.removeItem(key); } catch { /* Der neue Stand hat bereits Vorrang. */ } }
        },
        hasNewLocalSettings(storage) {
            try {
                storage ??= globalThis.localStorage;
                return revisions.has(storage) && revisions.get(storage) !== (readState(storage)?.revision ?? null);
            } catch { return false; }
        }
    };
}

export const { readLocal, writeLocal, storeLocalSettings, hasNewLocalSettings } = createLocalSettings();
