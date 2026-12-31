import { language, locale } from '../i18n.js';
import { appWorker } from '../app-worker.js';
import { radioFrequency } from '../frequency.js';

const number = new Intl.NumberFormat(locale,{maximumFractionDigits:2});
const fmt = value => number.format(value);
const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    waiting:['Warte auf DRM-Signal …','Waiting for DRM …','Attente du signal DRM …','In attesa di DRM …',
        'Esperando señal DRM …','Wachten op DRM …','Oczekiwanie na DRM …','À espera de DRM …'],
    quality:['Anteil dekodierter Audioframes','Decoded audio frames','Trames audio décodées','Frame audio decodificati',
        'Tramas de audio decodificadas','Gedecodeerde audioframes','Zdekodowane ramki audio','Tramas de áudio descodificadas'],
    error:['DRM-Decoderfehler','DRM decoder error','Erreur du décodeur DRM','Errore del decoder DRM',
        'Error del decodificador DRM','DRM-decoderfout','Błąd dekodera DRM','Erro do descodificador DRM']
};
const text = key=>labels[key][lang] || labels[key][1];
const hex = id=>id.toString(16).padStart(6,'0').toUpperCase();

// Ausgabe ueber denselben NF-Filter und den zeitgesteuerten Audiopuffer wie DAB.
export function playDrm(player,{pcm,channels,rate}) {
    if (!pcm?.length || ![1,2].includes(channels) || rate<1) return;
    const length = pcm.length/channels, step = rate/player.sampleRate;
    const count = Math.round(length/step), size = Math.round(player.sampleRate*.04);
    for (let start=0;start<count;start+=size) {
        const left = new Float32Array(Math.min(size,count-start)), right = new Float32Array(left.length);
        for (let i=0;i<left.length;i++) {
            const p = (i+start)*step, a = Math.floor(p), f = p-a;
            const x = a*channels, y = Math.min(a+1,length-1)*channels;
            left[i] = ((1-f)*pcm[x]+f*pcm[y])/32768;
            right[i] = channels===1 ? left[i] : ((1-f)*pcm[x+1]+f*pcm[y+1])/32768;
        }
        player.play(left,right);
    }
}

export function initDrm({$,player,reveal,create=()=>appWorker('drm-worker.js')}) {
    const status = $('drm-status'), meter = $('drm-quality'), caption = $('drm-caption');
    const services = $('drm-services'), picture = $('drm-slide'), message = $('drm-message'), details = $('drm-details');
    let worker, epoch=0, queue=0, frequency, selected, signature, slide, last;
    meter.setAttribute('aria-label',text('quality'));
    function image(blob) {
        if (slide) URL.revokeObjectURL(slide);
        slide = blob && URL.createObjectURL(blob);
        picture.hidden = !slide;
        if (slide) picture.src = slide;
        else picture.removeAttribute('src');
    }
    function quality(r) {
        const percent = r?.quality ?? 0;
        meter.textContent = r?.quality == null ? '—' : percent+' %';
        meter.style.setProperty('--rate-fill',percent+'%');
        meter.setAttribute('aria-valuenow',percent);
        meter.dataset.help = [text('quality'),r?.locked && (r.decoded+' / '+(r.decoded+r.concealed)),
            r?.mer!=null && 'MER\u00a0'+fmt(r.mer)+'\u00a0dB',r?.locked && 'Δf '+r.offset+' Hz'].filter(Boolean).join('\n');
    }
    function clear() {
        image();
        quality();
        signature = last = null;
        services.replaceChildren();
        caption.textContent = frequency!=null ? radioFrequency(frequency) : '';
        status.textContent = frequency!=null ? text('waiting') : '—';
        message.textContent = details.textContent = '';
    }
    function update(r) {
        if (!r.locked) { clear(); return; }
        quality(r);
        const active = r.services.find(s=>s.id===r.selected);
        if (r.selected!==last) image();
        last = r.selected;
        caption.textContent = active?.name || radioFrequency(frequency);
        status.textContent = [r.mode+' · '+fmt(r.bandwidth/1000)+' kHz',r.qam+'-QAM',
            [r.fac && 'FAC',r.sdc && 'SDC',r.msc && 'MSC'].filter(Boolean).join(' / ')].filter(Boolean).join(' · ');
        const key = JSON.stringify([r.services,r.selected]);
        if (key!==signature) {
            signature = key;
            services.replaceChildren(...r.services.map(s=>{
                const doc = services.ownerDocument;
                const button = doc.createElement('button'), title = doc.createElement('span'), codec = doc.createElement('small');
                button.type = 'button';
                button.className = 'dab-service';
                button.disabled = !s.playable;
                button.setAttribute('aria-pressed',String(s.id===r.selected));
                title.textContent = s.name || hex(s.id);
                codec.textContent = s.restricted ? 'CA' : s.codec;
                button.dataset.help = ['ID '+hex(s.id),s.language,s.country,s.bitrate>0 && fmt(s.bitrate/1000)+' kbit/s'].filter(Boolean).join(' · ');
                button.append(title,codec);
                button.addEventListener('click',()=>{
                    if (!worker || s.id===r.selected) return;
                    selected = s.id;
                    player.reset();
                    image();
                    message.textContent = details.textContent = '';
                    quality();
                    worker.postMessage({select:selected,epoch:++epoch});
                });
                return button;
            }));
        }
        details.textContent = [active?.bitrate>0 && fmt(active.bitrate/1000)+'\u00a0kbit/s',
            r.rate && fmt(r.rate/1000)+' kHz',r.channels && (r.channels===1 ? 'Mono' : 'Stereo'),
            r.mer!=null && 'MER\u00a0'+fmt(r.mer)+'\u00a0dB'].filter(Boolean).join(' · ');
        message.textContent = r.message;
        if (r.picture) image(r.picture);
        playDrm(player,r);
    }
    function stop() {
        worker?.terminate();
        worker = null;
        epoch++;
        queue = 0;
        clear();
    }
    function failure(error) {
        console.error('[OpenSDR:DRM]',error);
        stop();
        status.textContent = text('error');
    }
    function start() {
        const current = worker = create();
        current.onerror = e=>{ if (worker===current) failure(e.message); };
        current.onmessage = ({data})=>{
            if (worker!==current) return;
            if (data.ack!=null) { queue -= data.ack; return; }
            if (epoch!==data.epoch) return;
            if (data.error) failure(data.error);
            else update(data.result);
        };
        if (selected!=null) current.postMessage({select:selected,epoch});
    }
    clear();
    return {
        sync(state,playing=state.playing) {
            const hz = playing && state.mode==='DRM' ? state.hz : null;
            if (frequency===hz) return;
            const opening = frequency==null;
            frequency = hz;
            selected = null;
            stop();
            if (hz!=null && opening) reveal();
        },
        receive(I,Q,rate,restart=false) {
            if (frequency==null || !I.length || !(rate>=8000 && rate<=48000)) return;
            if (queue>rate*3) stop();
            if (!worker) start();
            if (restart) { epoch++; clear(); }
            queue += I.length;
            worker.postMessage({I,Q,rate,restart,epoch},[I.buffer,Q.buffer]);
        }
    };
}
