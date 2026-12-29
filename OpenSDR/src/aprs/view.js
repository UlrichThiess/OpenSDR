import { mt } from '../muf-text.js';
import { language, t } from '../i18n.js';
import { aprsScheme, aprsBaud } from './channels.js';
import { AprsDecoder } from './decoder.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const help = ['Tontrennung im letzten gültigen AX.25-Paket.','Tone separation in the last valid AX.25 packet.',
    'Séparation des tons du dernier paquet AX.25 valide.','Separazione dei toni dell’ultimo pacchetto AX.25 valido.',
    'Separación de tonos del último paquete AX.25 válido.','Toonscheiding in het laatste geldige AX.25-pakket.',
    'Separacja tonów ostatniego poprawnego pakietu AX.25.','Separação dos tons do último pacote AX.25 válido.'][lang];
const utc = row => new Date(row.at).toISOString().slice(11,19);
const position = row => row.lat==null ? '' : (row.approx?'≈ ':'')+row.lat.toFixed(4)+'°, '+row.lon.toFixed(4)+'°';
const detail = row => [row.name,position(row),row.speed!=null && Math.round(row.speed)+' km/h',
    row.track!=null && row.track+'°',row.altitude!=null && Math.round(row.altitude)+' m',
    row.message || row.comment].filter(Boolean).join(' · ') || row.raw;

export function aprsInfo(row) {
    return [row.source+' > '+row.dest+(row.path?' · '+row.path:''),utc(row)+' UTC · '+row.quality+' %',
        detail(row),row.raw].filter((s,i,a)=>s && a.indexOf(s)===i).join('\n');
}

// Ein Statuspaket ersetzt keine Position. Objekte und Items haben einen
// eigenen Lebenszyklus und koennen vom Absender zurueckgezogen werden.
export class AprsPositions {
    stations = new Map();
    add(row) {
        if (row.removed) return this.stations.delete(row.id);
        if (!Number.isFinite(row.lat) || !Number.isFinite(row.lon)) return false;
        const old = this.stations.get(row.id);
        const trail = old?.trail || [];
        if (old?.lat!==row.lat || old?.lon!==row.lon) {
            trail.push({lat:row.lat,lon:row.lon,at:row.at});
            if (trail.length>128) trail.shift();
        } else trail.at(-1).at=row.at;
        this.stations.delete(row.id);
        this.stations.set(row.id,{...row,trail});
        if (this.stations.size>500) this.stations.delete(this.stations.keys().next().value);
        return true;
    }
    expire(now) {
        const cutoff=now-3600000;
        let changed=false;
        for (const [id,row] of this.stations) {
            if (row.at<cutoff) {
                this.stations.delete(id);
                changed=true;
            } else while (row.trail[0]?.at<cutoff) {
                row.trail.shift();
                changed=true;
            }
        }
        return changed;
    }
    rows() { return [...this.stations.values()].reverse(); }
}

export function initAprs({$,reveal,updateMap,openMap}) {
    const list=$('aprs-list'), meter=$('aprs-quality'), jump=$('aprs-map');
    const positions=new AprsPositions();
    let running=false, source, hz, gaps, decoder, timer, last=0;
    meter.dataset.help=help;
    meter.setAttribute('aria-label',help);
    jump.setAttribute('aria-label',mt('title')+' · APRS');
    jump.dataset.help=mt('title')+' · APRS';
    jump.addEventListener('click',()=>openMap());
    function quality(q) {
        meter.textContent=q==null?'—':q+' %';
        meter.style.setProperty('--rate-fill',(q || 0)+'%');
        meter.setAttribute('aria-valuenow',String(q || 0));
    }
    function refresh() {
        const now=Date.now();
        if (last && now-last>10000) { quality(); last=0; }
        if (positions.expire(now)) updateMap(positions.rows(),running);
    }
    function packet(data) {
        last=Date.now();
        const row={...data,at:last};
        quality(row.quality);
        if (positions.add(row)) updateMap(positions.rows(),running);
        const doc=list.ownerDocument;
        const item=doc.createElement(row.lat!=null?'button':'div');
        if (row.lat!=null) {
            item.type='button';
            item.addEventListener('click',()=>openMap(positions.stations.get(row.id)));
        }
        item.dataset.help=aprsInfo(row);
        for (const text of [utc(row),row.source,detail(row)]) {
            const field=doc.createElement('span');
            field.textContent=text;
            item.append(field);
        }
        list.prepend(item);
        if (list.childElementCount>500) list.lastElementChild.remove();
        $('aprs-count').textContent=String(list.childElementCount);
    }
    return {
        sync(state,receiver,playing=state.playing) {
            const active=playing && state.mode==='APRS';
            if (!active && !running) return;
            if (active===running && state.hz===hz && receiver===source) return;
            const opening=active && !running;
            clearInterval(timer);
            running=active;
            decoder=gaps=undefined;
            last=0;
            quality();
            if (active) {
                if (state.hz!==hz || source!==receiver || (opening && source==='demo')) {
                    positions.stations.clear();
                    list.replaceChildren();
                    $('aprs-count').textContent='';
                }
                hz=state.hz;
                source=receiver;
                positions.expire(Date.now());
                timer=setInterval(refresh,1000);
            }
            const scheme=aprsScheme(hz);
            $('aprs-channel').textContent=active ? (scheme==='NBFM'?'FM':scheme)+' · '+aprsBaud(hz)+' Bd' : '—';
            $('aprs-status').textContent=(source==='demo'?t('Testsignal')+' · ':'')+'UTC';
            // Beim Wechsel zum echten Empfang keine Testpositionen auf der Karte lassen.
            if (!active && source==='demo') positions.stations.clear();
            updateMap(positions.rows(),running);
            if (opening) reveal();
        },
        receive(samples,rate,gapCount) {
            if (!running || !samples?.length) return;
            const gap=typeof gapCount==='boolean' ? gapCount : gaps!=null && gapCount>gaps;
            if (gap || decoder?.rate!==rate) decoder=new AprsDecoder(rate,aprsBaud(hz),packet);
            gaps=gapCount;
            decoder.push(samples);
        }
    };
}
