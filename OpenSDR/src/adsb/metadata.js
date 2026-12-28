// Nur ICAO-Adressen gezielt nachschlagen. Keine Positionsdaten oder Rufzeichen senden.
const clean = value => typeof value === 'string' ? value.replace(/\s+/g,' ').trim().slice(0,80) : '';

export function createAircraftLookup({ request = fetch, now = Date.now } = {}) {
    const cache = new Map(), pending = new Map();
    let pauseUntil = 0;

    function remember(id, details, lifetime) {
        cache.set(id,{details,until:now()+lifetime});
        if (cache.size>512) cache.delete(cache.keys().next().value);
    }
    function peek(id) {
        const entry = cache.get(id);
        if (entry && entry.until<=now()) cache.delete(id);
        else return entry?.details;
    }
    async function load(id) {
        const controller = new AbortController();
        const timer = setTimeout(()=>controller.abort(),5000);
        try {
            const response = await request('https://api.adsbdb.com/v0/aircraft/'+id,{
                credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal
            });
            if (response.status===429) {
                const retry = response.headers.get('Retry-After');
                const delay = Number(retry)*1000 || Date.parse(retry)-now();
                pauseUntil = now()+Math.max(60000,delay || 0);
                return;
            }
            if (response.status===404) return remember(id,undefined,30*60000);
            if (!response.ok) throw new Error(String(response.status));
            const plane = (await response.json()).response?.aircraft;
            if (clean(plane?.mode_s).toUpperCase()!==id) return remember(id,undefined,60000);
            const details = {
                registration:clean(plane.registration), manufacturer:clean(plane.manufacturer),
                type:clean(plane.type), code:clean(plane.icao_type)
            };
            remember(id,details,24*3600000);
            return details;
        } catch {
            // Auch offline bleiben die lokal empfangenen Daten sichtbar.
            remember(id,undefined,60000);
        } finally {
            clearTimeout(timer);
        }
    }
    function lookup(id) {
        if (!/^[0-9A-F]{6}$/.test(id) || id==='000000' || id==='FFFFFF') return;
        const details = peek(id);
        if (cache.has(id) || now()<pauseUntil) return details;
        if (!pending.has(id)) pending.set(id,load(id).finally(()=>pending.delete(id)));
        return pending.get(id);
    }
    return {lookup,peek};
}
