// OpenSDR, GPL-3.0-or-later.
import DiagnosticWorker from './diagnostic-worker.js?worker&inline';
import { DvbHistory } from './history.js';
import { DvbDiagnostic } from './diagnostic.js';
import RfWorker from './rf-worker.js?worker&inline';
import DecoderWorker from './decoder-worker.js?worker&inline';
import { t, tr, locale } from '../i18n.js';
import { DvbPlayback } from './playback.js';
import { DabPcm } from '../dab.js';
import { channels, DVB_RATE } from './channels.js';

export function initDvb({ version, receiver, player, layout, source, tune, start, activate, persist, refresh, found }) {
    const $ = id => document.getElementById(id);
    const canvas = $('dvb-video'), ctx = canvas.getContext('2d'), pcm = new DabPcm(player.sampleRate);
    const picker = $('dvb-channel'), search = $('dvb-search'), list = $('dvb-services');
    let active = false, running = false, hz = 0, rate = 0, selected = null, rows = [], lock = null;
    let rf, decoder, scan, pending = 0, fecPending = 0, previousLoss, silentSamples = 0, lastCount = 0, lastErrors = 0;
    const plp = $('dvb-plp');
    let channelKey, displayedLock = null, dropped = false;
    const byService = new Map(), showAll = new Set();
    let unsupported = '';
    const history = new DvbHistory(() => ({
        source:source(), frequencyHz:hz, standard:lock?.standard, plp:lock?.plp,
        service:selected, name:station()?.label, video:station()?.video, audio:station()?.audio, hidden:!!document.hidden
    }), now => playback.sample(now),globalThis);
    const playback = new DvbPlayback(player, draw, (frame, stream) => {
        frame.close();
        if (stream != null) decoder?.postMessage({ presented:stream });
    },history);
    const station = () => rows.find(r => r.id === selected);
    const service = () => $('dvb-service').value === '' ? null : Number($('dvb-service').value);
    const preview = () => source() === 'demo';

    const record = $('dvb-record'), recordingStatus = $('dvb-record-status');
    let diagnostic, saving = false;
    function recordButton() {
        record.disabled = saving || !!scan || !history.rows.length;
    }
    function recordingMessage(text) {
        recordingStatus.hidden = !text;
        recordingStatus.textContent = text;
    }
    function download(name,blob) {
        const link = document.createElement('a');
        link.download = name;
        const url = link.href = URL.createObjectURL(blob);
        setTimeout(()=>URL.revokeObjectURL(url),60000);
        link.click();
    }
    function finishDiagnostic(blob,report,decoder,statistics) {
        saving = false;
        recordButton();
        try {
            const stamp = report.triggerUtc.replace(/[:.]/g,'-');
            const frequency = decoder?.frequencyHz ?? report.seconds.at(-1).context.frequencyHz;
            const name = 'OpenSDR-DVB-'+frequency+'Hz-'+stamp;
            if (blob) download(name+'.zip',blob);
            else {
                const json = JSON.stringify({ ...report, decoder, statistics },null,2);
                download(name+'.json',new Blob([json],{ type:'application/json' }));
            }
            recordingMessage(t(blob ? 'ZIP-Download gestartet' : 'Messwerte ohne I/Q gespeichert'));
        } catch (e) { console.error('DVB download',e); recordingMessage(t('Aufzeichnung fehlgeschlagen')); }
    }
    record.addEventListener('click',event => {
        if (record.disabled) return;
        const now = performance.now();
        const at = event?.timeStamp > 0 && event.timeStamp <= now ? event.timeStamp : now;
        try {
            if (!diagnostic) {
                history.event('dropout',{},at);
                finishDiagnostic(null,{ ...history.report(version), triggerUtc:new Date(performance.timeOrigin+at).toISOString() });
                return;
            }
            saving = true;
            recordButton();
            recordingMessage(t('Aussetzer markiert …'));
            diagnostic.mark({
                version, hz, receiver:receiver(hz), preferredPlp:found.plp?.[hz], history, at,
                state:()=>({ lock, selected, services:rows, unsupported, pendingSamples:pending, packets:lastCount, errors:lastErrors,
                    displayedPtsUs:playback.displayed, videoFrames:playback.frames.length, audioBlocks:playback.blocks.length,
                    audioClock:player.playbackState?.(performance.now()) }),
                createWorker:()=>{ recordingMessage(t('ZIP wird erstellt …')); return new DiagnosticWorker(); },
                finish:finishDiagnostic
            });
        } catch (e) {
            saving = false;
            recordButton();
            console.error('DVB diagnostic',e);
            recordingMessage(t('Aufzeichnung fehlgeschlagen'));
        }
    });

    function choices() {
        recordButton();
        const kind = source(), saved = found[kind];
        const filtered = !scan && saved?.length && !showAll.has(kind);
        const options = filtered ? channels.filter(c => saved.includes(c.hz) || c.hz === hz) : channels;
        // Ein offenes natives Auswahlmenue darf bei Signalverlust nicht neu entstehen.
        const suffix = c => kind === 'sdrplay' && found.standards?.[c.hz] ? ' · '+found.standards[c.hz] : '';
        const toggle = !scan && saved?.length && saved.length < channels.length ? (filtered ? 'all' : 'found') : '';
        const key = toggle + options.map(c => c.hz + suffix(c)).join('/');
        if (key !== channelKey) {
            channelKey = key;
            picker.replaceChildren(new Option('—',''), ...options.map(c =>
                new Option(c.number + ' · ' + (c.hz/1e6).toLocaleString(locale,{ minimumFractionDigits:3 }) + ' MHz' + suffix(c), c.hz)));
            if (toggle) picker.add(new Option(toggle === 'all' ? t('Alle Kanäle') : t('Suchergebnis'),toggle));
        }
        const value = options.some(c => c.hz === hz) ? String(hz) : '';
        if (picker.value !== value) picker.value = value;
        plp.disabled = !!scan;
        const disabled = !!scan || source() === 'kiwi';
        if (picker.disabled !== disabled) picker.disabled = disabled;
        search.disabled = source() === 'kiwi';
        search.textContent = t(scan ? 'Abbrechen' : 'Suchen');
    }
    function clearVideo() {
        playback.reset();
        ctx.clearRect(0,0,canvas.width,canvas.height);
        $('dvb-video-title').textContent = '';
        delete canvas.dataset.help;
    }
    function draw(frame) {
        if (unsupported.endsWith(' · '+station()?.video)) unsupported = '';
        const w = frame.displayWidth, h = frame.displayHeight;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        ctx.drawImage(frame,0,0,w,h);
        const info = [w+' × '+h,station()?.video,station()?.audio].filter(Boolean).join(' · ');
        if (canvas.dataset.help !== info) canvas.dataset.help = info;
    }
    function programs(next,id) {
        if (selected !== id) history.event('service',{ id, name:next.find(r=>r.id===id)?.label });
        if (selected !== id) { unsupported = ''; clearVideo(); pcm.reset(); if (active) player.reset(); }
        rows = next; selected = id;
        $('dvb-count').hidden = !next.length;
        $('dvb-count').textContent = next.length ? String(next.length) : '';
        $('dvb-video-title').textContent = station()?.label || '';
        const buttons = rows.map(row => {
            let b = byService.get(row.id);
            if (!b) {
                b = document.createElement('button');
                b.type = 'button'; b.className = 'dab-service';
                b.append(document.createElement('span'));
                b.addEventListener('click',() => { select(row.id); layout.showPanel('video', true); });
            }
            b.disabled = !!scan || row.locked || row.internet || !row.video;
            b.setAttribute('aria-pressed',String(row.id === id));
            b.dataset.help = [row.label, 'ID ' + row.id, row.internet ? t('Internetprogramm über HbbTV') : row.video, row.audio, row.locked ? t('Verschlüsselt') : ''].filter(Boolean).join('\n');
            const name = (row.locked ? '🔒 ' : row.internet ? 'HbbTV · ' : '') + row.label;
            if (b.children[0].textContent !== name) b.children[0].textContent = name;
            return b;
        });
        if (buttons.length !== list.children.length || buttons.some((b,i) => list.children[i] !== b)) {
            list.replaceChildren(...buttons);
            byService.clear();
            rows.forEach((row,i) => byService.set(row.id,buttons[i]));
        }
        if (active) refresh();
    }
    function select(id) {
        $('dvb-service').value = String(id);
        decoder?.postMessage({ select:id });
        persist();
    }
    function close() {
        history.stop();
        diagnostic?.save();
        diagnostic = null;
        rf?.terminate(); decoder?.terminate(); rf = decoder = null;
        recordButton();
        pending = fecPending = silentSamples = lastCount = lastErrors = 0; previousLoss = undefined; dropped = false; lock = null;
        displayedLock = null;
        $('dvb-plp-row').hidden = true;
        clearVideo(); programs([],null);
    }
    function fail(error) {
        console.error('DVB',error);
        if (scan) {
            close();
            scan.finish?.(null);
            return;
        }
        close(); console.error(t('DVB-Decoder angehalten'));
    }
    function handle({ data }) {
        if (data.fecPending != null) {
            fecPending = data.fecPending;
            return;
        }
        if (data.consumed) diagnostic?.consumed(data);
        history.decoder(data);
        if (data.frame) {
            if (scan) data.frame.close();
            else playback.video(data.frame, data.stream);
        }
        if (data.pcm && !scan) {
            const {left,right} = pcm.convert(data.pcm,data.rate);
            if (left.length) playback.audio(data.timestamp, player.play(left,right));
        }
        if (data.rows) {
            programs(data.rows,data.id);
            if (scan && data.rows.length) scan.finish?.('demo');
        }
        if (data.unsupported && !scan) {
            unsupported = t('Codec nicht verfügbar') + ' · ' + data.unsupported;
            console.warn(unsupported);
        }
        if ('lock' in data) {
            lock = data.lock;
            lastCount = lastErrors = silentSamples = 0;
            // Bei einer Empfangsluecke nur die Messung unterbrechen. Die
            // PLP-Zeile bleibt stehen, damit die Sendertasten nicht springen.
            if (lock) {
                const ids = lock.plps || [], old = displayedLock?.plps || [];
                if (ids.length !== old.length || ids.some((id,i)=>id!==old[i])) {
                    plp.replaceChildren(...ids.map(id => new Option(String(id),id)));
                }
                if (ids.length && plp.value !== String(lock.plp)) plp.value = String(lock.plp);
                $('dvb-plp-row').hidden = ids.length < 2;
                plp.disabled = !!scan;
                displayedLock = lock;
            }
        }
        if (data.consumed) {
            pending -= data.consumed;
            fecPending = Math.max(0, fecPending - data.consumed);
            lastErrors = data.errors;
            // Nur verarbeitete Signalzeit zaehlen. Wartezeit auf die FEC
            // ist kein Signalverlust und darf die Worker nicht beenden.
            if (lock && data.packets === lastCount) silentSamples += data.consumed;
            else silentSamples = 0;
            lastCount = data.packets;
            if (silentSamples >= 2*DVB_RATE) {
                rf.postMessage({ resync:true });
                silentSamples = 0;
            }
        }
    }
    function reset() {
        close(); choices();
        if (!active || !running || (!preview() && source() !== 'sdrplay')) return;
        if (preview() && hz !== channels[0].hz) return;
        try {
            if (scan && !preview()) {
                const run = scan, worker = rf = new RfWorker();
                worker.onmessage = ({ data }) => {
                    if (worker !== rf || scan !== run) return;
                    if (data.consumed) pending -= data.consumed;
                    if (data.detected) run.finish?.(data.detected);
                };
                worker.onerror = worker.onmessageerror = e => { if (worker === rf) fail(e); };
                worker.postMessage({ scan:true });
                return;
            }
            const worker = decoder = new DecoderWorker();
            if (!scan) {
                history.start();
                if (!preview() && rate === DVB_RATE) diagnostic = new DvbDiagnostic();
                if (!saving) recordingMessage('');
                recordButton();
            }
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
            rf.postMessage({ port:port1, plp:found.plp?.[hz] },[port1]);
            recordButton();
        } catch (e) { fail(e); }
    }
    function cancel() {
        if (!scan) return;
        scan.finish?.(null);
        scan = null;
        close();
        $('dvb-progress').hidden = true;
        choices();
    }
    function probe(run, channel) {
        // Das Zeitlimit umfasst auch die USB-Abstimmung. LatestTuner serialisiert
        // die Auftraege, receiveSamples nimmt nur die passende Frequenz an.
        return new Promise(resolve => {
            const finish = result => {
                if (run.finish !== finish) return;
                clearTimeout(timer);
                run.finish = null;
                resolve(result);
            };
            run.finish = finish;
            const timer = setTimeout(() => finish(null), 1600);
            const error = e => {
                if (run.finish !== finish) return;
                console.warn('DVB', channel.number, e);
                finish(null);
            };
            try { Promise.resolve(tune(channel.hz)).catch(error); }
            catch (e) { error(e); }
        });
    }
    function restore(run, target) {
        cancel();
        // tune setzt die Frequenz synchron vor dem ersten USB-await.
        // Ein spaeter USB-Abschluss darf keine neuere Auswahl ueberschreiben.
        const tuning = tune(target);
        if (active && hz === target && target === run.origin && run.sid != null) select(run.sid);
        Promise.resolve(tuning).catch(e => console.error('DVB',e));
    }
    async function searchChannels() {
        if (scan) { restore(scan,scan.origin); return; }
        if (!active) activate();
        if (!running) await start();
        if (scan || !active || !running || (!preview() && source() !== 'sdrplay')) return;
        const run = scan = { origin:hz, sid:service(), source:source() };
        const results = new Map(), all = preview() ? channels.slice(0,1) : channels;
        close(); choices();
        for (const [index,c] of all.entries()) {
            $('dvb-progress').hidden = false;
            $('dvb-progress').textContent = tr`Suche ${c.number} · ${index+1}/${all.length} · ${results.size} gefunden`;
            const result = await probe(run,c);
            if (scan !== run) return;
            if (result) results.set(c.hz,result);
        }
        found[run.source] = [...results.keys()];
        showAll.delete(run.source);
        if (!preview()) found.standards = Object.fromEntries(results);
        const target = results.has(run.origin) ? run.origin : found[run.source][0] ?? run.origin;
        restore(run,target);
        if (!results.size && active) console.info(t('Keine Kanäle gefunden'));
        persist();
    }
    plp.addEventListener('change',() => {
        if (!displayedLock?.plps?.includes(Number(plp.value)) || scan) return;
        (found.plp ??= {})[hz] = Number(plp.value);
        $('dvb-service').value = '';
        reset(); persist();
    });
    picker.addEventListener('change',() => {
        if (picker.value === 'all') { showAll.add(source()); choices(); return; }
        if (picker.value === 'found') { showAll.delete(source()); choices(); return; }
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
            if (hz === value) {
                if (active && running && !rf && !decoder) reset();
                else choices();
                return;
            }
            hz = value; $('dvb-service').value = '';
            if (active) reset(); else choices();
        },
        setRunning(value) { running = value; if (!value) cancel(); if (active) reset(); },
        setSampleRate(value) {
            if (rate === value) return;
            diagnostic?.save();
            rate = value;
            diagnostic = rf && !scan && rate === DVB_RATE ? new DvbDiagnostic() : null;
            recordButton();
        },
        usbThroughput({ at, frequencyHz, actual, expected, warning, timeout, elapsedMs }) {
            if (!history.active || frequencyHz !== hz || preview()) return;
            const now = at - performance.timeOrigin;
            if (actual != null) history.measure('usbBytesPerSecond', actual, now);
            if (expected != null) history.measure('usbTargetBytesPerSecond', expected, now);
            if (warning) history.event('usbThroughput', { actual, expected, timeout, elapsedMs }, now);
        },
        usbRecovery({ at, frequencyHz, ...details }) {
            if (history.active && frequencyHz === hz && !preview())
                history.event('usbRecovery',details,at-performance.timeOrigin);
        },
        receiverError(message) {
            if (history.active) history.event('receiverError',{ message });
        },
        captureRaw(tuning,block,correction) {
            if (diagnostic && tuning.frequency===hz && tuning.rate===DVB_RATE) {
                return diagnostic.raw(block,correction);
            }
        },
        receiveSamples(block) {
            if (!rf || block.frequency !== hz || rate !== DVB_RATE) return;
            const {rspGapOffsets=[],rspGaps,rspDroppedBytes,rspRestarts}=block.data || {};
            const loss = {rspGaps,rspDroppedBytes,rspRestarts};
            history.input(block.data || {},previousLoss,pending,rate);
            history.measure('fecPendingMs',1000*fecPending/rate);
            history.measure('rfPendingMs',1000*(pending-fecPending)/rate);
            // Die FEC begrenzt ihre Warteschlange separat. Bereits demodulierte
            // Daten sollen keinen unnoetigen Verlust der RF-Synchronisation
            // ausloesen. Bei komplett haengendem Decoder bleibt die Grenze 3 s.
            const limit = scan ? DVB_RATE / 2 : 1.5*DVB_RATE;
            const backlog = pending - Math.min(fecPending,limit);
            const discard = backlog >= limit || (dropped && backlog > limit - DVB_RATE/4);
            diagnostic?.input(block,pending,discard);
            if (discard) {
                history.count('discardedSamples',block.I.length);
                if (!dropped) console.warn('DVB backlog', hz, pending);
                dropped = true;
                // Auch verworfene Bloecke wurden von history.input gezaehlt.
                previousLoss = loss;
                return;
            }
            // Nur ohne genauere Position am Blockanfang neu synchronisieren.
            // Der Rohpuffer meldet verworfene Bytes schon vor der Ausgabe
            // des betroffenen Pakets. Bei vorhandenen Paketmarken darauf warten.
            const changed = previousLoss && (rspRestarts!==previousLoss.rspRestarts ||
                (!rspGapOffsets.length && rspGaps!==previousLoss.rspGaps) ||
                (!block.data?.rspGapOffsets && rspDroppedBytes!==previousLoss.rspDroppedBytes));
            const discontinuity = dropped || !!changed;
            dropped = false;
            previousLoss = loss;
            // Letzter Verbraucher nach Spektrum und Pegelmesser.
            const re = block.I, im = re.buffer===block.Q.buffer ? block.Q.slice() : block.Q;
            pending += re.length;
            const breaks = rspGapOffsets.filter(p=>p.at>=0 && p.at<re.length).map(p=>p.at);
            rf.postMessage({ re,im,discontinuity,breaks, gain:block.data?.rspGain,
                receivedMs:block.data?.rspSentAt ?? performance.timeOrigin+performance.now(),sentAt:performance.timeOrigin+performance.now() },[re.buffer,im.buffer]);
        },
        standard:() => displayedLock?.standard || (preview() ? t('Testsignal') : 'DVB-T / T2'),
        select, station, services:() => scan ? [] : rows, choices, found, origin:() => scan?.origin, savedService:() => scan?.sid
    };
}
