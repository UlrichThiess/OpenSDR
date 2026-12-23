import { ipeStamp, readIpe, readMufPlot } from './muf-ipe.js';

const origin = 'https://services.swpc.noaa.gov';
const hour = 3600000, step = 600000;
const options = { credentials:'omit', referrerPolicy:'no-referrer' };

// Nur veroeffentlichte Istwerte des NOAA-Echtzeitmodells (WRS) nutzen.
export function currentFrame(rows, now) {
    const prefix = '/images/animations/wam-ipe/wrs_ionosphere/WRS_IPE05_GLOBAL_TEC-MUF-TEC-MUF_';
    let latest = null;
    for (const row of rows) {
        const url = row?.url, time = Date.parse(row?.time_tag);
        if (typeof url !== 'string' || !Number.isFinite(time) || time % step || time > now || time < now-hour) continue;
        const stamp = url.slice(prefix.length,prefix.length+13);
        if (!/^\d{8}T\d{4}$/.test(stamp) || url !== prefix + stamp + '_' + ipeStamp(time) + '.png') continue;
        const run = Date.UTC(+stamp.slice(0,4), +stamp.slice(4,6)-1, +stamp.slice(6,8), +stamp.slice(9,11));
        if (ipeStamp(run) !== stamp || run > time || run < now-24*hour || new Date(run).getUTCHours()%6 !== 3) continue;
        if (!latest || time > latest.time || (time === latest.time && run > latest.run)) latest = { time, run, url };
    }
    return latest;
}

async function plotValues(blob) {
    const bitmap = await createImageBitmap(blob,{ colorSpaceConversion:'none' });
    try {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap,0,0);
        const { data,width,height } = ctx.getImageData(0,0,canvas.width,canvas.height);
        return readMufPlot(data,width,height);
    } finally { bitmap.close(); }
}

export function noaaCurrent({ clock = Date.now, request = fetch, local = ['127.0.0.1','localhost'].includes(globalThis.location?.hostname),
    decodePlot = plotValues } = {}) {
    let saved, next = 0;
    async function get(url, type) {
        const controller = new AbortController();
        const timer = setTimeout(()=>controller.abort(),10000);
        try {
            const response = await request(url,{ ...options, signal:controller.signal });
            if (!response.ok) throw Error('NOAA '+response.status);
            return await response[type]();
        } finally { clearTimeout(timer); }
    }
    return async () => {
        const now = clock();
        if (saved && now < next && saved.time <= now && saved.time >= now-hour) return saved;
        const rows = await get(origin+'/products/animations/wam-ipe/wrs_ionosphere.json','json');
        const frame = currentFrame(rows,now);
        if (!frame) return null;
        const { run, time, url } = frame;
        if (saved?.time === time && saved.run === run) return saved;
        const model = { model:true, time, run };
        if (local) {
            const cycle = ipeStamp(run).replace('T','').slice(0,10);
            const target = ipeStamp(time).replace('T','');
            try {
                const bytes = await get('/api/wam-ipe/wrs/'+cycle+'/'+target+'.nc','arrayBuffer');
                model.values = readIpe(bytes,frame);
            } catch { /* Bei fehlenden Rohdaten die veroeffentlichte Karte nutzen. */ }
        }
        if (!model.values) {
            model.values = await decodePlot(await get(origin+url,'blob'));
            model.plot = true;
        }
        saved = model;
        next = time + step;
        return model;
    };
}
