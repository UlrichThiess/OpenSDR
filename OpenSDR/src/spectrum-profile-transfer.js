// Profile sind nach der Erzeugung unveraenderlich. Pro Grafikauftrag nur neue
// Zeilen kopieren; die anderen Zeilen bleiben im begrenzten Cache des Workers.
export class SpectrumProfileTransfer {
    constructor() { this.serial = 0; this.known = new Map(); }
    reset() { this.known.clear(); }
    encode(profiles) {
        const known = new Map(), ids = [], updates = [];
        for (const profile of profiles) {
            let id = this.known.get(profile) ?? known.get(profile);
            if (id === undefined) { id = ++this.serial; updates.push({ id, values: profile.slice() }); }
            known.set(profile, id); ids.push(id);
        }
        this.known = known;
        return { ids, updates };
    }
}

export class SpectrumProfileStore {
    constructor() { this.known = new Map(); }
    decode({ ids, updates }) {
        for (const { id, values } of updates) this.known.set(id, values);
        const known = new Map();
        const profiles = ids.map(id => {
            const values = this.known.get(id);
            if (!values) throw new Error('3D-Profil fehlt im Grafik-Worker');
            known.set(id, values); return values;
        });
        this.known = known;
        return profiles;
    }
}
