import { locatorCenter, greatCircleRoute } from './locator.js';
import { radioFrequency } from './frequency.js';
import { mt, mufNumber } from './muf-text.js';

// Nur Zeit und Baender filtern. Weder Locator noch Empfangsfrequenz gehen an den Dienst.
const query = 'SELECT toUnixTimestamp(time),tx_sign,tx_loc,rx_sign,rx_loc,frequency,snr FROM wspr.rx WHERE time >= now() - INTERVAL 15 MINUTE AND band IN (1,3,5,7,10,14,18,21,24,28,50,144,432) AND distance > 0 ORDER BY time DESC, cityHash64(tx_sign,rx_sign) LIMIT 1 BY tx_loc,rx_loc LIMIT 120 FORMAT JSONCompact';
const lifetime = 15 * 60000, interval = 5 * 60000;

export async function fetchWspr(signal) {
    const response = await fetch('https://db1.wspr.live/?query=' + encodeURIComponent(query),
        { signal, credentials:'omit', referrerPolicy:'no-referrer' });
    if (!response.ok) throw new Error('HTTP '+response.status);
    const result = await response.json();
    if (!Array.isArray(result?.data)) throw new Error('WSPR JSON');
    return result.data;
}

export function wsprPaths(rows, now) {
    const paths = [], seen = new Set();
    for (const row of rows.slice(0,120)) {
        if (!Array.isArray(row)) continue;
        const [seconds,tx,src,rx,dst,hz,snr] = row;
        const time = Number(seconds)*1000, frequency = Number(hz);
        if (!(time <= now+60000 && time > now-lifetime && frequency > 0 && frequency < 1e9) ||
            ![tx,rx].every(s => typeof s === 'string' && /^[A-Z0-9/<>._-]{1,24}$/i.test(s)) || !Number.isFinite(snr)) continue;
        const a = locatorCenter(src), b = locatorCenter(dst);
        const key = (src+'>'+dst).toUpperCase();
        if (!a || !b || seen.has(key)) continue;
        const {points,km} = greatCircleRoute(a,b);
        if (!points.length) continue;
        seen.add(key);
        paths.push({ time,tx,src,rx,dst,frequency,snr,points,km });
    }
    return paths;
}

export function wsprFeed(change, load = fetchWspr, clock = Date.now) {
    let active = false, timer, request, next = 0, paths = [], error = false;
    function update() {
        paths = paths.filter(path => path.time > clock()-lifetime);
        change(paths, error, Boolean(request));
    }
    async function check() {
        if (!active || request) return;
        clearTimeout(timer);
        if (clock() >= next) {
            const controller = request = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 12000);
            error = false;
            update();
            try {
                const data = await load(controller.signal);
                if (controller !== request) return;
                paths = wsprPaths(data,clock());
            } catch (e) {
                if (controller !== request) return;
                error = true;
                console.warn('[OpenSDR] WSPR',e);
            } finally { clearTimeout(timeout); }
            request = null;
            next = clock()+interval;
        }
        update();
        const expiry = Math.min(next, ...paths.map(p => p.time+lifetime));
        timer = setTimeout(check,Math.max(1,expiry-clock()));
    }
    return enabled => {
        if (active === enabled) return;
        active = enabled;
        if (enabled) check();
        else {
            clearTimeout(timer);
            request?.abort();
            request = null;
        }
    };
}

// Grosskreise am Rand der verschobenen Weltkarte teilen. Die Segmente auch
// fuer die Trefferpruefung verwenden, ohne auf Mausbewegung neu zu projizieren.
export function wsprSegments(view, points) {
    const lines = [];
    let last;
    function add(x,y,a,b) {
        if (Math.max(x,a) < -5 || Math.min(x,a) > view.width+5 ||
            Math.max(y,b) < -5 || Math.min(y,b) > view.height+5) return;
        lines.push([x,y,a,b]);
    }
    for (const point of points) {
        const [x,y] = view.project(point.lat,point.lon);
        if (last) {
            const [a,b] = last, shift = Math.round((x-a)/view.w)*view.w;
            if (Math.abs(x-a-shift) > view.w/4) {
                const pole = view.project(point.lat < 0 ? -90 : 90,0)[1];
                add(a,b,a,pole);
                add(x,pole,x,y);
            } else {
                add(a,b,x-shift,y);
                if (shift) add(a+shift,b,x,y);
            }
        }
        last = [x,y];
    }
    return lines;
}

function separation(x,y,[a,b,c,d]) {
    const u = c-a, v = d-b;
    const t = Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v || 1)));
    return (x-a-u*t)**2 + (y-b-v*t)**2;
}

export function mapWspr(canvas, status, tip, clock, load) {
    let paths = [], visible = [], current, view, ratio, enabled = false;
    const feed = wsprFeed((rows, error, loading) => {
        paths = rows;
        status.textContent = 'WSPR · ' + (error ? mt('failed') : loading ? mt('wsprLoading') : rows.length ? '' : mt('wsprEmpty'));
        status.hidden = !error && !loading && rows.length > 0;
        draw(view,ratio);
    },load,clock);

    function draw(nextView, scale) {
        view = nextView;
        ratio = scale;
        visible = [];
        current = null;
        tip.hidden = true;
        if (!enabled || !view) return;
        canvas.width = Math.round(view.width*ratio);
        canvas.height = Math.round(view.height*ratio);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.strokeStyle = '#ffb36fcc';
        ctx.lineWidth = 1.15;
        ctx.fillStyle = '#fff2d8';
        for (const path of paths) {
            const lines = wsprSegments(view,path.points);
            if (!lines.length) continue;
            visible.push({path,lines});
            ctx.beginPath();
            for (const [x,y,a,b] of lines) {
                ctx.moveTo(x,y);
                ctx.lineTo(a,b);
            }
            ctx.stroke();
            const rx = path.points.at(-1), [x,y] = view.project(rx.lat,rx.lon);
            ctx.beginPath();
            ctx.arc(x,y,2.1,0,2*Math.PI);
            ctx.fill();
        }
    }

    function inspect(cursor) {
        let best = 20, hit;
        if (enabled && cursor) {
            for (const {path,lines} of visible) for (const segment of lines) {
                const dist = separation(cursor.x,cursor.y,segment);
                if (dist < best) { best = dist; hit = path; }
            }
        }
        if (hit === current) return;
        current = hit;
        tip.hidden = !hit;
        if (!hit) return;
        tip.textContent = 'WSPR · '+new Date(hit.time).toISOString().slice(11,16)+' UTC\n'+
            hit.tx+' ('+hit.src+') → '+hit.rx+' ('+hit.dst+')\n'+radioFrequency(hit.frequency)+' · '+
            hit.snr+' dB · '+mufNumber(Math.round(hit.km))+' km';
        tip.style.left = cursor.x > view.width/2 ? '10px' : 'auto';
        tip.style.right = cursor.x > view.width/2 ? 'auto' : '10px';
    }

    function setActive(active) {
        enabled = active;
        canvas.hidden = !active;
        if (!active) {
            view = current = null;
            status.hidden = tip.hidden = true;
        }
        feed(active);
    }
    return {setActive,draw,inspect};
}
