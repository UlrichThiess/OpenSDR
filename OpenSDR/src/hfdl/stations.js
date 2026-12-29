import { language, locale } from '../i18n.js';

// ARINC System Table 52, dumphfdl/etc/systable.conf. USB dial frequencies in kHz.
export const systemTableVersion = 52;
export const groundStations = {
    1: {"name": "San Francisco", "country": "US", "lat": 38.384587, "lon": -121.759647, "channels": [21934, 17919, 13276, 11327, 10081, 8927, 6559, 5508]},
    2: {"name": "Molokai", "country": "US", "lat": 21.184428, "lon": -157.186846, "channels": [21937, 17919, 13324, 13312, 13276, 11348, 11312, 10027, 8936, 8912, 6565, 5514]},
    3: {"name": "Reykjavik", "country": "IS", "lat": 63.847168, "lon": -22.455754, "channels": [17985, 15025, 11184, 8977, 6712, 5720, 3900]},
    4: {"name": "Riverhead", "country": "US", "lat": 40.881922, "lon": -72.63762, "channels": [21931, 17919, 13276, 11387, 8912, 6661, 5652]},
    5: {"name": "Auckland", "country": "NZ", "lat": -37.015757, "lon": 174.809637, "channels": [17916, 13351, 10084, 8921, 6535, 5583]},
    6: {"name": "Hat Yai", "country": "TH", "lat": 6.937536, "lon": 100.388451, "channels": [21949, 17928, 13270, 10066, 8825, 6535, 5655]},
    7: {"name": "Shannon", "country": "IE", "lat": 52.744089, "lon": -8.926752, "channels": [11384, 10081, 8942, 8843, 6532, 5547, 3455, 2998]},
    8: {"name": "Johannesburg", "country": "ZA", "lat": -26.129658, "lon": 28.206078, "channels": [21949, 17922, 13321, 11321, 8834, 5529, 4681, 3016]},
    9: {"name": "Barrow", "country": "US", "lat": 71.25849, "lon": -156.577447, "channels": [21937, 21928, 17934, 17919, 11354, 10093, 10027, 8936, 8927, 6646, 5544, 5538, 5529, 4687, 4654, 3497, 3007, 2992, 2944]},
    10: {"name": "Muan", "country": "KR", "lat": 35.032377, "lon": 126.238644, "channels": [21931, 17958, 13342, 10060, 8939, 6619, 5502, 2941]},
    11: {"name": "Albrook", "country": "PA", "lat": 9.084681, "lon": -79.373969, "channels": [17901, 13264, 10063, 8894, 6589, 5589]},
    13: {"name": "Santa Cruz", "country": "BO", "lat": -17.671199, "lon": -63.157088, "channels": [21997, 17916, 13315, 11318, 8957, 6628, 4660]},
    14: {"name": "Krasnoyarsk", "country": "RU", "lat": 56.152603, "lon": 92.583337, "channels": [21990, 17912, 13321, 10087, 8886, 6596, 5622]},
    15: {"name": "Al Muharraq", "country": "BH", "lat": 26.308529, "lon": 50.472318, "channels": [21982, 17967, 13312, 10030, 8885, 6646, 5544, 2986]},
    16: {"name": "Agana", "country": "GU", "lat": 13.488833, "lon": 144.828233, "channels": [21928, 17919, 13312, 11306, 8927, 6652, 5451]},
    17: {"name": "Canarias", "country": "ES", "lat": 27.960945, "lon": -15.405608, "channels": [21955, 17928, 13303, 11348, 8948, 6529]},
};

export function stationName(id) {
    const local=language==='de' && ({3:'Reykjavík',14:'Krasnojarsk',17:'Kanaren'})[id];
    return local || groundStations[id]?.name || 'GS '+id;
}

const countries = new Intl.DisplayNames(locale, {type:'region'});
export const hfdlRows = Object.entries(groundStations).flatMap(([id,gs]) => {
    const {country,lat,lon} = gs;
    const name=stationName(id);
    return gs.channels.map(khz => ({
        khz, station:'HFDL · '+name, aliases:gs.name+' HF ACARS HF-ACARS Flugfunk ID'+id, mode:'HFDL',
        world:true, local:true, band:'air', country, countryName:countries.of(country),
        language:'HFDL', format:'HFDL · USB · 1800 Bd', width:3000,
        sites:[{name,lat,lon}], hfdl:Number(id), info:'GS '+id+' · USB · 300–1800 bit/s'
    }));
});
export const hfdlFrequencies = [...new Set(hfdlRows.map(row=>row.khz*1000))].sort((a,b)=>a-b);

export function withHfdl(rows) {
    return rows.filter(row => {
        if (row.hfdl) return false;
        const id = row.station?.match(/\bHFDL\s*\(ID(\d+)\)/i)?.[1];
        return !groundStations[id]?.channels.includes(row.khz);
    }).concat(hfdlRows);
}
