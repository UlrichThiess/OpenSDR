// OpenSDR, GPL-3.0-or-later.
import RfWorker from './rf-worker.js?worker&inline';
import DecoderWorker from './decoder-worker.js?worker&inline';
import { t, tr, locale } from '../i18n.js';
import { DabPcm } from '../dab.js';
import { channels, DVB_RATE } from './channels.js';

export function initDvb({ player, layout, source, tune, start, activate, persist, refresh, found }) {
    const $ = id => document.getElementById(id);
    const canvas = $('dvb-video'), ctx = canvas.getContext('2d'), pcm = new DabPcm(player.sampleRate);
    const picker = $('dvb-channel'), search = $('dvb-search'), list = $('dvb-services');
    let active = false, running = false, hz = 0, rate = 0, selected = null, rows = [], lock = null;
    let rf, decoder, scan, pending = 0, previousLoss, lastPacket = 0, lastCount = 0;
    const plp = $('dvb-plp');
    const preferredPlp = new Map();
    let unsupported = '', epoch = null, timers = new Map(), statsAt = 0;
    const message = s => { $('dvb-status').textContent = s; $('dvb-status').hidden = !s; };
    const station = () => rows.find(r => r.id === selected);
    const service = () => $('dvb-service').value === '' ? null : Number($('dvb-service').value);
    const preview = () => source() === 'demo';

    function choices() {
        const saved = found[source()];
        const options = !scan && saved?.length ? channels.filter(c => saved.includes(c.hz) || c.hz === hz) : channels;
        picker.replaceChildren(new Option('—',''), ...options.map(c =>
            new Option(c.number + ' · ' + (c.hz/1e6).toLocaleString(locale,{ minimumFractionDigits:3 }) + ' MHz', c.hz)));
        if (options.length < channels.length) picker.add(new Option(t('Alle Kanäle'),'all'));
        picker.value = options.some(c => c.hz === hz) ? String(hz) : '';
        plp.disabled = !!scan;
        picker.disabled = !!scan || source() === 'kiwi';
        search.disabled = source() === 'kiwi';
        search.textContent = t(scan ? 'Abbrechen' : 'Suchen');
    }
    function clearVideo() {
        for (const [timer,frame] of timers) { clearTimeout(timer); frame.close(); }
        timers.clear(); epoch = null;
        ctx.clearRect(0,0,canvas.width,canvas.height);
        $('dvb-video-title').textContent = '';
        $('dvb-video-info').textContent = '';
    }
    function picture(frame) {
        if (scan || timers.size > 24) { frame.close(); return; }
        const now = performance.now(), at = frame.timestamp / 1000;
        if (epoch === null || epoch+at < now-200 || epoch+at > now+800) epoch = now+280-at;
        const timer = setTimeout(() => {
            timers.delete(timer);
            try {
                const w = frame.displayWidth, h = frame.displayHeight;
                if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
                ctx.drawImage(frame,0,0,w,h);
                const info = [w+' × '+h,station()?.video,station()?.audio].filter(Boolean).join(' · ');
                if ($('dvb-video-info').textContent !== info) $('dvb-video-info').textContent = info;
            } finally { frame.close(); }
        },Math.max(0,epoch+at-now));
        timers.set(timer,frame);
    }
    function programs(next,id) {
        if (selected !== id) { unsupported = ''; clearVideo(); pcm.reset(); if (active) player.reset(); }
        rows = next; selected = id;
        $('dvb-count').hidden = !next.length;
        $('dvb-count').textContent = next.length ? String(next.length) : '';
        $('dvb-video-title').textContent = station()?.label || '';
        list.replaceChildren(...rows.map(row => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'dab-service';
            b.disabled = !!scan || row.locked || !row.video;
            b.setAttribute('aria-pressed',String(row.id === id));
            b.dataset.help = [row.label, 'ID ' + row.id, row.video, row.audio, row.locked ? t('Verschlüsselt') : ''].filter(Boolean).join('\n');
            const name = document.createElement('span'); name.textContent = row.label;
            b.append(name);
            b.addEventListener('click',() => { select(row.id); layout.showPanel('video', true); });
            return b;
        }));
        if (active) refresh();
    }
    function select(id) {
        $('dvb-service').value = String(id);
        decoder?.postMessage({ select:id });
        persist();
    }
    function close() {
        rf?.terminate(); decoder?.terminate(); rf = decoder = null;
        pending = lastPacket = lastCount = 0; previousLoss = undefined; lock = null;
        $('dvb-plp-row').hidden = true;
        clearVideo(); programs([],null); $('dvb-quality').textContent = '';
    }
    function fail(error) {
        console.error('DVB',error);
        cancel(); close(); message(t('DVB-Decoder angehalten'));
    }
    function handle({ data }) {
        if (data.frame) picture(data.frame);
        if (data.pcm && !scan) {
            const {left,right} = pcm.convert(data.pcm,data.rate);
            if (left.length) player.play(left,right);
        }
        if (data.rows) {
            programs(data.rows,data.id);
            if (data.rows.length) {
                if (scan) scan.hit = true;
                else message(unsupported || (data.id === null ? t('Kein freies TV-Programm') : preview() ? t('Testsignal') : ''));
            }
        }
        if (data.unsupported && !scan) {
            unsupported = t('Codec nicht verfügbar') + ' · ' + data.unsupported;
            message(unsupported);
        }
        if ('lock' in data) {
            lock = data.lock;
            lastCount = lastPacket = statsAt = 0;
            if (scan && lock?.standard === 'DVB-T2') scan.hit = true;
            if (!scan) message(lock ? '' : t('Suche DVB-T oder DVB-T2 …'));
            $('dvb-plp-row').hidden = !lock?.plps || lock.plps.length < 2;
            if (lock?.plps) {
                plp.replaceChildren(...lock.plps.map(id => new Option(String(id),id)));
                plp.value = String(lock.plp);
                plp.disabled = !!scan;
            }
            if (!lock) $('dvb-quality').textContent = '';
        }
        if (data.consumed) {
            pending -= data.consumed;
            const now = performance.now();
            if (data.packets !== lastCount) { lastPacket = now; lastCount = data.packets; }
            if (lastPacket && now-lastPacket > 1600 && rows.length) { reset(); return; }
            if (lock && (!statsAt || now-statsAt > 400)) {
                const info = [lock.standard,lock.fft/1024+'K'+(lock.ext?' ext':''),lock.qam,lock.rate,'GI '+lock.guard];
                if (lock.pp) info.push('PP'+lock.pp,'PLP '+lock.plp);
                info.push('TS '+data.packets,(lock.pp?'BB':'RS')+' × '+data.errors);
                $('dvb-quality').textContent = info.join(' · ');
                statsAt = now;
            }
        }
    }
    function reset() {
        close(); choices();
        if (!active || !running) { message(t('DVB-T / T2 · RSPduo mit 8 MS/s oder Testsignal')); return; }
        if (!preview() && source() !== 'sdrplay') { message(t('DVB-T / T2 · RSPduo mit 8 MS/s oder Testsignal')); return; }
        message(t('Suche DVB-T oder DVB-T2 …'));
        if (preview() && hz !== channels[0].hz) return;
        try {
            const worker = decoder = new DecoderWorker();
            worker.onmessage = event => { if (worker === decoder) handle(event); else event.data.frame?.close(); };
            worker.onerror = worker.onmessageerror = e => { if (worker === decoder) fail(e); };
            const init = { preferred:service(), mp2:globalThis.OpenSDRDab.codecs.mp2wasm,
                faad:preview() ? null : globalThis.OpenSDRDab.codecs.faadwasm, demo:preview() };
            if (init.demo) { worker.postMessage(init); return; }
            const { port1, port2 } = new MessageChannel();
            rf = new RfWorker();
            rf.onerror = rf.onmessageerror = worker.onerror;
            rf.onmessage = worker.onmessage;
            worker.postMessage({ ...init, port:port2 },[port2]);
            rf.postMessage({ port:port1, plp:preferredPlp.get(hz) },[port1]);
        } catch (e) { fail(e); }
    }
    function cancel() {
        if (!scan) return;
        scan.resolve?.(); scan = null;
        $('dvb-progress').hidden = true; choices();
        programs(rows,selected);
    }
    async function searchChannels() {
        if (scan) {
            const { origin, sid } = scan;
            cancel(); await tune(origin);
            if (active && sid != null) select(sid);
            return;
        }
        if (!active) activate();
        if (!running) await start();
        if (!active || !running || (!preview() && source() !== 'sdrplay')) return;
        const run = scan = { origin:hz, sid:service() };
        const results = [], all = preview() ? channels.slice(0,1) : channels;
        choices(); programs(rows,selected);
        try {
            for (const [index,c] of all.entries()) {
                run.hit = hz === c.hz && (rows.length > 0 || lock?.standard === 'DVB-T2');
                $('dvb-progress').hidden = false;
                $('dvb-progress').textContent = tr`Suche ${c.number} · ${index+1}/${all.length} · ${results.length} gefunden`;
                await tune(c.hz);
                if (scan !== run) return;
                const end = performance.now()+1400;
                do {
                    await new Promise(resolve => { run.resolve = resolve; setTimeout(resolve,100); });
                    if (scan !== run) return;
                } while (!run.hit && performance.now()<end);
                if (run.hit || rows.length) results.push(c.hz);
            }
            found[source()] = results;
            cancel();
            message('');
            const target = results.includes(run.origin) ? run.origin : results[0] ?? run.origin;
            await tune(target);
            if (active && hz === target && target === run.origin && run.sid != null) select(run.sid);
            if (!results.length && active) message(t('Keine Kanäle gefunden'));
            persist();
        } catch (error) { if (scan === run) fail(error); }
    }
    plp.addEventListener('change',() => {
        if (!lock?.plps?.includes(Number(plp.value)) || scan) return;
        preferredPlp.set(hz,Number(plp.value));
        $('dvb-service').value = '';
        reset();
    });
    picker.addEventListener('change',() => {
        if (picker.value === 'all') { delete found[source()]; choices(); persist(); return; }
        const target = Number(picker.value);
        if (target) { if (!active) activate(); tune(target); }
    });
    search.addEventListener('click',searchChannels);
    canvas.addEventListener('dblclick',() => {
        if (document.fullscreenElement) document.exitFullscreen();
        else canvas.requestFullscreen?.().catch(console.warn);
    });
    choices();
    return {
        setMode(value, frequency, show) {
            const entering = value && !active;
            cancel(); active = value; hz = frequency;
            if (entering && show) { layout.showPanel('dvb'); layout.showPanel('video', true); }
            reset();
        },
        setFrequency(value, scanning) {
            if (!scanning) cancel();
            if (hz === value) { choices(); return; }
            hz = value; $('dvb-service').value = '';
            if (active) reset(); else choices();
        },
        setRunning(value) { running = value; if (!value) cancel(); if (active) reset(); },
        setSampleRate(value) { rate = value; },
        receiveSamples(block) {
            if (!rf || block.frequency !== hz || rate !== DVB_RATE) return;
            const loss = [block.data?.rspGaps,block.data?.rspDroppedBytes].join('/');
            if (previousLoss !== undefined && loss !== previousLoss) reset();
            previousLoss = loss;
            if (pending > DVB_RATE) { fail(Error('DVB backlog')); return; }
            if (!rf) return;
            const re = block.I.slice(), im = block.Q.slice();
            pending += re.length;
            rf.postMessage({ re,im },[re.buffer,im.buffer]);
        },
        standard:() => lock?.standard || (preview() ? t('Testsignal') : 'DVB-T / T2'),
        select, station, services:() => scan ? [] : rows, choices, found, origin:() => scan?.origin, savedService:() => scan?.sid
    };
}
