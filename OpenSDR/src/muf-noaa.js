import { ipeStamp, readIpe, readMufPlot } from './muf-ipe.js';

const origin = 'https://services.swpc.noaa.gov';
const hour = 3600000, step = 600000;
const options = { credentials:'omit', referrerPolicy:'no-referrer' };

// Nur die vom SWPC publizierten Termine verwenden. Die beiden Vorhersagelaeufe
// ueberlappen sich, der neueste kann noch im Aufbau sein.
export function noaaFrames(rows, series, now) {
    const frames = [];
    const kind = series.startsWith('wrs') ? 'wrs' : 'wfs';
    const prefix = '/images/animations/wam-ipe/'+series+'/'+kind.toUpperCase()+'_IPE05_GLOBAL_TEC-MUF-TEC-MUF_';
    for (const { url, time_tag } of rows) {
        const time = Date.parse(time_tag);
        if (!Number.isFinite(time) || time % step || time > now + 48*hour || time < now-hour) continue;
        const stamp = url?.slice(prefix.length,prefix.length+13);
        if (!/^\d{8}T\d{4}$/.test(stamp) || url !== prefix + stamp + '_' + ipeStamp(time) + '.png') continue;
        const run = Date.UTC(+stamp.slice(0,4), +stamp.slice(4,6)-1, +stamp.slice(6,8), +stamp.slice(9,11));
        if (ipeStamp(run) !== stamp || run > now || time < run || time-run > 48*hour) continue;
        frames.push({ time, run, kind, url });
    }
    return frames;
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

export function noaaMaps({ clock = Date.now, request = fetch, local = ['127.0.0.1','localhost'].includes(globalThis.location?.hostname),
    decodePlot = plotValues } = {}) {
    const lists = new Map(), maps = new Map();
    async function get(url, type, signal) {
        const controller = new AbortController();
        const abort = () => controller.abort();
        signal?.throwIfAborted();
        signal?.addEventListener('abort',abort,{ once:true });
        const timer = setTimeout(abort,10000);
        try {
            const response = await request(url,{ ...options, signal:controller.signal });
            if (!response.ok) throw Error('NOAA '+response.status);
            return await response[type]();
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort',abort);
        }
    }
    async function index(series) {
        const now = clock(), saved = lists.get(series);
        if (saved && now < saved.until) return saved.rows;
        try {
            const rows = noaaFrames(await get(origin+'/products/animations/wam-ipe/'+series+'.json','json'),series,now);
            if (rows.length) {
                lists.set(series,{ rows, until:now+step });
                return rows;
            }
        } catch { /* Den anderen Modelllauf und bereits bekannte Termine weiter nutzen. */ }
        return saved?.rows ?? [];
    }
    async function load(frame, signal) {
        const { kind, run, time, url } = frame;
        if (maps.has(url)) return maps.get(url);
        const model = { model:true, time, run };
        if (local) {
            const cycle = ipeStamp(run).replace('T','').slice(0,10);
            const target = ipeStamp(time).replace('T','');
            try {
                const bytes = await get('/api/wam-ipe/'+kind+'/'+cycle+'/'+target+'.nc','arrayBuffer',signal);
                model.values = readIpe(bytes,frame);
            } catch { signal?.throwIfAborted(); }
        }
        if (!model.values) {
            model.values = await decodePlot(await get(origin+url,'blob',signal));
            model.plot = true;
        }
        signal?.throwIfAborted();
        if (maps.size >= 24) maps.delete(maps.keys().next().value);
        maps.set(url,model);
        return model;
    }
    async function forecast() {
        const runs = await Promise.all(['wfs_ionosphere_new','wfs_ionosphere_old'].map(index));
        const byTime = new Map();
        for (const row of runs.flat()) {
            const old = byTime.get(row.time);
            if (!old || old.run < row.run) byTime.set(row.time,row);
        }
        return byTime;
    }
    async function current() {
        const frames = await index('wrs_ionosphere');
        const now = clock();
        const latest = rows => rows.filter(f=>f.time<=now && f.time>=now-hour).sort((a,b)=>b.time-a.time)[0];
        const frame = latest(frames);
        if (frame) {
            try { return await load(frame); } catch { /* Geeignete Kurzfristprognose versuchen. */ }
        }
        const backup = latest([...(await forecast()).values()]);
        return backup ? load(backup) : null;
    }
    return { current, forecast, load };
}

// Stundenschritte ab dem aktuellen 10-Minuten-Raster, unabhaengig von UTC-Mitternacht.
export function forecastHours(byTime, now) {
    const anchor = Math.floor(now/step)*step;
    const hours = [null];
    for (let h=1;h<=48;h++) {
        const frame = byTime.get(anchor+h*hour);
        if (!frame) break;
        hours.push(frame);
    }
    return hours;
}
