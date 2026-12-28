import { distanceKm } from '../locator.js';
import { mt } from '../muf-text.js';
import { wireAdsbSort } from '../adsb/sort.js';
import { SymbolQuality } from '../adsb/quality.js';
import { Ships } from './messages.js';
import { shipInfo, text, value } from './text.js';

const name = row => row.name || row.call || row.id;
const columns = {ship:name,speed:r=>r.speed,track:r=>r.track,distance:r=>r.distance,age:r=>-r.last};
export function compareShips(a,b,key,direction) {
    const x = columns[key](a), y = columns[key](b);
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    return direction*(typeof x==='string' ? x.localeCompare(y) : x-y) || a.id.localeCompare(b.id);
}

export function initAis({$,sort,persist,makeWorker,home,updateMap,openMap,reveal}) {
    const model = new Ships(), elements = new Map(), list = $('ais-list'), jump = $('ais-map');
    const meter = $('ais-quality'), status = $('ais-status');
    let quality = new SymbolQuality(), worker, timer, frequency, failed, pending, gap, lastGap;
    let width = 100000;
    const counts = [0,0];
    meter.setAttribute('aria-label',text('quality'));
    jump.dataset.help = mt('title')+' · AIS';
    jump.setAttribute('aria-label',jump.dataset.help);
    jump.addEventListener('click',()=>openMap());
    for (const key of ['ship','track','age']) $('ais-'+key).textContent = text(key);
    $('ais-distance').textContent = 'km';
    sort.ships ??= {key:'ship',direction:1};
    wireAdsbSort($,'ships',sort,render,persist);

    function render() {
        const now = Date.now(), center = home(), rows = model.snapshot(now);
        const sample = quality.read(now);
        const label = sample.percent == null ? '—' : sample.percent+' %';
        meter.textContent = label;
        meter.setAttribute('aria-valuenow',String(sample.percent ?? 0));
        meter.setAttribute('aria-valuetext',label);
        meter.style.setProperty('--rate-fill',(sample.percent ?? 0)+'%');
        meter.dataset.help = text('quality')+'\nAIS 1 · 161,975 MHz · '+counts[0]+'\nAIS 2 · 162,025 MHz · '+counts[1];
        $('ais-channel').textContent = worker ? 'AIS 1 · '+counts[0]+' / AIS 2 · '+counts[1] : '';
        $('ais-count').textContent = worker ? String(rows.length) : '';
        status.textContent = failed ? text('error') : !frequency ? '' : !worker ? '162 MHz' :
            width < 70000 ? text('narrow') : rows.length ? '' : text('waiting');
        status.hidden = !status.textContent;
        jump.disabled = !rows.some(row=>row.lat!=null);
        for (const row of rows) row.distance = center && row.lat!=null ? distanceKm(center,row.lat,row.lon) : null;
        const {key,direction} = sort.ships;
        rows.sort((a,b)=>compareShips(a,b,key,direction));
        updateMap(rows,Boolean(worker));
        for (const [id,button] of elements) {
            if (!model.rows.has(id)) { button.remove(); elements.delete(id); }
        }
        let previous = null;
        for (const row of rows) {
            let button = elements.get(row.id);
            if (!button) {
                button = list.ownerDocument.createElement('button');
                button.type = 'button';
                button.className = 'adsb-row';
                button.addEventListener('click',()=>{ if (row.lat!=null) openMap(row); });
                for (let i=0; i<5; i++) button.append(list.ownerDocument.createElement('span'));
                elements.set(row.id,button);
            }
            const values = [name(row),value(row.speed),value(row.track,'°'),value(row.distance),Math.floor((now-row.last)/1000)+' s'];
            values.forEach((v,i)=>{ if (button.children[i].textContent!==v) button.children[i].textContent=v; });
            const help = shipInfo(row);
            if (button.dataset.help!==help) button.dataset.help = help;
            button.classList.toggle('has-position',row.lat!=null);
            button.setAttribute('aria-disabled',String(row.lat==null));
            const next = previous ? previous.nextElementSibling : list.firstElementChild;
            if (button!==next) list.insertBefore(button,next);
            previous = button;
        }
    }
    function stop() {
        clearInterval(timer);
        worker?.terminate();
        worker = lastGap = null;
        pending = counts[0] = counts[1] = 0;
        failed = gap = false;
        quality = new SymbolQuality();
        model.rows.clear();
    }
    function fail(error) {
        console.error('AIS',error);
        stop();
        failed = true;
        render();
    }
    return {
        set bandwidthHz(value) { width = value; },
        sync(state,active=state.playing) {
            const hz = active && state.mode==='AIS' ? state.hz : 0;
            if (hz===frequency) return;
            stop();
            if (hz && !frequency) reveal();
            frequency = hz;
            if (hz===162e6) {
                try { worker = makeWorker(); } catch(error) { fail(error); return; }
                const current = worker;
                worker.onmessage = ({data})=>{
                    if (worker!==current) return;
                    pending--;
                    const now = Date.now();
                    for (const item of data) {
                        counts[item.channel-1]++;
                        quality.add(item.quality,now);
                        model.receive(item,now);
                    }
                };
                worker.onerror = worker.onmessageerror = error=>{ if (current===worker) fail(error); };
                timer = setInterval(render,500);
            }
            render();
        },
        receiveSamples(block,rate) {
            if (!worker || block.frequency!==frequency || rate!==2400000 || pending>=6) {
                gap = true;
                return;
            }
            const I = block.I.slice(), Q = block.Q.slice(), gaps = block.data?.rspGaps;
            gap ||= lastGap!=null && gaps!==lastGap;
            lastGap = gaps;
            try {
                pending++;
                worker.postMessage({I,Q,gap,width},[I.buffer,Q.buffer]);
                gap = false;
            } catch(error) { fail(error); }
        }
    };
}
