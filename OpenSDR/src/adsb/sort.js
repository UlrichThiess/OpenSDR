// Gemeinsame Sortierlogik fuer die drei unabhaengigen Verkehrstabellen.
const columns = {
    ships: ['ship','speed','track','distance','age'],
    flights: ['flight','altitude','speed','track','messages','age'],
    companies: ['icao','iata','name','country']
};

export function normalizeAdsbSort(value) {
    const result = {};
    for (const [table, keys] of Object.entries(columns)) {
        const sort = value?.[table];
        if (keys.includes(sort?.key)) result[table] = {key:sort.key,direction:sort.direction===-1 ? -1 : 1};
    }
    return result;
}

export function wireAdsbSort($, table, sort, refresh, persist) {
    const prefix = table==='ships' ? 'ais-' : table==='flights' ? 'adsb-' : 'adsb-company-';
    const keys = columns[table];
    function headers() {
        for (const key of keys) {
            const button = $(prefix+key), selected = key===sort[table]?.key;
            button.dataset.sort = !selected ? '' : sort[table].direction===1 ? 'asc' : 'desc';
            button.parentElement?.setAttribute('aria-sort',!selected ? 'none' :
                sort[table].direction===1 ? 'ascending' : 'descending');
        }
    }
    for (const key of keys) {
        $(prefix+key).addEventListener('click',()=>{
            const previous = sort[table];
            sort[table] = {key,direction:previous?.key===key ? -previous.direction : 1};
            headers();
            refresh();
            persist();
        });
    }
    headers();
}
