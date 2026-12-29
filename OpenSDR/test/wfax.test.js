import test from 'node:test';
import assert from 'node:assert/strict';
import { WfaxDecoder, speeds } from '../src/wfax/decoder.js';
import { cleanLine, filteredRows } from '../src/wfax/denoise.js';
import { AudioFilterProcessor } from '../src/audio-filter.js';
import { wfaxPassband } from '../src/audio-filter-presets.js';
import { faxPlan } from '../src/wfax/plans.js';
import { faxReception, faxPngName } from '../src/wfax/help.js';
import { WfaxDemo } from '../src/wfax/demo.js';
import { trackFrame } from '../src/wfax/slant.js';
import { inWfaxSpan, wfaxSpan } from '../src/wfax/channels.js';
import { dialLabels } from '../src/radio-dial.js';
import { stationCovers, inStationRange } from '../src/stations.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { draggedBandwidth, filterOffsets, passbandPosition } from '../src/rf-passband.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { normalizePreferences } from '../src/preferences.js';
import { receptionPanels } from '../src/layout.js';

test('DDK6 trennt USB-Abstimmung, Audiofilter und HF-Kanal in Liste, Skala und Kiwi',()=>{
    const hz = 13880600, row = {mode:'WFAX',khz:hz/1000,width:3000};
    const target = {mode:'WFAX',hz,width:3000};
    const entry = {hz,width:3000,name:'DDK6',target,rank:3,choices:[{target,name:'DDK6'}]};
    const bounds = {min:13880000,max:13885000};
    const [frame] = dialLabels([entry],bounds,hz,1000,3,s=>s.length*6);
    assert.deepEqual(wfaxSpan(hz),{low:13881000,high:13884000});
    assert.deepEqual([frame.left,frame.right,frame.active,frame.target.hz],[200,800,true,hz]);
    assert.deepEqual(wfaxSpan(4233100),{low:4233500,high:4236500});
    for (const f of [13874822,hz,hz+399,hz+400,hz+1199,hz+1200,hz+1475,hz+1900,hz+2325,hz+2400,hz+2600,hz+2601,hz+3400,hz+3401]) {
        assert.equal(stationCovers(row,f),inWfaxSpan(hz,f));
        assert.equal(inStationRange(row,{min:f,max:f}),f===hz || (f>=13881000 && f<=13884000));
    }
    const {highpass,lowpass} = wfaxPassband().filter;
    assert.deepEqual([highpass.frequency,lowpass.frequency],[1200,2600]);
    assert.equal(defaultFilterWidth('WFAX',hz),3000);
    for (const kiwi of [false,true]) {
        const {left,right} = passbandPosition({mode:'WFAX',hz,kiwi,bounds},3000);
        assert.deepEqual([left*1000,right*1000],[frame.left,frame.right]);
        assert.deepEqual(filterOffsets('WFAX',3000,kiwi),{low:400,high:3400});
        assert.deepEqual(filterOffsets('WFAX',1800,kiwi),{low:1000,high:2800});
        assert.deepEqual(filterOffsets('WFAX',4500,kiwi),{low:0,high:4500});
    }
    const drag = {mode:'WFAX',min:1,max:5999,initial:3000,pixelsPerHz:1,edge:1};
    assert.equal(draggedBandwidth(drag,100),3200);
    assert.equal(draggedBandwidth({...drag,edge:-1},100),2800);
    assert.equal(draggedBandwidth(drag,500),3900);
    assert.equal(draggedBandwidth({...drag,initial:3900},-500),3000);
    assert.equal(kiwiTuning(hz,'WFAX',3000),'SET mod=usb low_cut=400 high_cut=3400 freq=13880.600');
    assert.equal(receptionPanels('WFAX',true,false).wfax,true);
    assert.equal(receptionPanels('USB',true,false).wfax,false);
    assert.equal(receptionPanels('WFAX',false,false).wfax,false);
    const prefs = normalizePreferences({controls:{'wfax-autosave':true}});
    assert.equal(normalizePreferences(JSON.parse(JSON.stringify(prefs))).controls['wfax-autosave'],true);
    assert.equal(prefs.controls['sstv-autosave'],false);
});

test('WFAX-Testsender liefert alle 32 Bildzeilen, keine APT-Streifen und korrekte Graustufen',()=>{
    const demo = new WfaxDemo(), rate = 48000, messages = [];
    const decoder = new WfaxDecoder(rate,m=>messages.push(m));
    const i = new Float32Array(4001), q = new Float32Array(i.length);
    for (let n=0; n<25*rate; n+=i.length) {
        i.fill(0);
        demo.read(i,q,rate);
        decoder.push(i);
    }
    const rows = messages.filter(m=>m.type==='row');
    assert.deepEqual(messages.find(m=>m.type==='start'),{type:'start',speed:120,ioc:576,width:1810,manual:false});
    assert.deepEqual(messages.at(-1),{type:'end',reason:'stop',rows:32});
    assert.equal(rows.length,32);
    for (const row of rows.slice(0,15)) {
        assert.ok(row.quality>95);
        for (let k=0;k<8;k++) assert.ok(Math.abs(row.pixels[110+k*225]-k*255/7)<4);
    }
    assert.ok(rows[20].pixels[100]>220 && rows[20].pixels[1700]<30);
});

test('Manueller WFAX-Einstieg mitten im Bild erkennt das Endsignal und wartet dann wieder auf APT',()=>{
    const rate=12000, messages=[], decoder=new WfaxDecoder(rate,filteredRows(m=>messages.push(m)));
    const samples=new Float32Array(25*rate);
    new WfaxDemo().read(samples,new Float32Array(samples.length),rate);
    decoder.push(samples.subarray(7*rate,8*rate));
    assert.deepEqual(messages,[]);
    decoder.startManual();
    decoder.startManual();
    assert.deepEqual(messages,[{type:'start',speed:120,ioc:576,width:1810,manual:true}]);
    decoder.push(samples.subarray(8*rate));
    assert.deepEqual(messages.at(-1),{type:'end',reason:'stop',rows:30});
    assert.equal(messages.filter(m=>m.type==='row').length,30);
    decoder.push(samples.subarray(8*rate,12*rate));
    assert.equal(messages.length,32);
    decoder.startManual();
    decoder.push(samples.subarray(12*rate,13*rate));
    decoder.stopManual();
    assert.equal(messages.at(-2).row,1);
    assert.deepEqual(messages.at(-1),{type:'end',reason:'manual',rows:2});
    decoder.push(samples.subarray(13*rate,15*rate));
    assert.equal(messages.length,36);
    decoder.push(samples.subarray(23*rate,24*rate));
    decoder.startManual();
    decoder.push(samples.subarray(24*rate));
    assert.deepEqual(messages.at(-1),{type:'end',reason:'stop',rows:0});
});

test('Verspätete manuelle Befehle unterbrechen weder WFAX-Synchronisation noch automatische Aufnahme',()=>{
    const rate=12000, messages=[], decoder=new WfaxDecoder(rate,m=>messages.push(m));
    const samples=new Float32Array(25*rate);
    new WfaxDemo().read(samples,new Float32Array(samples.length),rate);
    for (const [from,to] of [[0,2],[2,11],[11,25]]) {
        decoder.push(samples.subarray(from*rate,to*rate));
        if (to<25) decoder.startManual();
        decoder.stopManual();
    }
    assert.deepEqual(messages.filter(m=>m.type==='start').map(m=>m.manual),[false]);
    assert.deepEqual(messages.filter(m=>m.type==='end'),[{type:'end',reason:'stop',rows:32}]);
});

// Unabhaengig vom Testempfaenger, einschliesslich ungerader Blockgrenzen,
// Frequenzversatz, abweichendem Zeilentakt und eingestreutem Rauschen.
function signal(speed,ioc=576,apt=true) {
    const rate = 12000, messages = [], decoder = new WfaxDecoder(rate,m=>messages.push(m));
    const period = 60/speed*1.0003;
    let phase = 0, seed = 43;
    function noise() {
        seed = (Math.imul(seed,1664525)+1013904223)>>>0;
        return seed/2**32-.5;
    }
    function send(dur,levels) {
        const block = new Float32Array(971);
        for (let i=0, n=Math.round(dur*rate); i<n;) {
            const count = Math.min(n-i,block.length);
            for (let j=0; j<count; j++,i++) {
                phase += 2*Math.PI*(1550+800*levels(i/rate))/rate;
                block[j] = .45*Math.sin(phase)+.03*noise();
            }
            decoder.push(block.subarray(0,count));
        }
    }
    if (apt) send(1,t=>Number((t*(ioc===576?300:675))%1<.5));
    send(period*14,t=>Number((t/period+.025)%1<.05));
    send(period,()=>1);
    send(period*5,t=>Number(t/period%1>.5));
    send(1,t=>Number(t*450%1<.5));
    return messages;
}

test('IOC 576 und 288, Zeilentakt aus Phasensignal nach APT-Start',()=>{
    for (const speed of speeds) {
        const ioc = speed===240 ? 288 : 576;
        const messages = signal(speed,ioc);
        const start = messages.find(m=>m.type==='start');
        assert.equal(start?.speed,speed);
        assert.equal(start.ioc,ioc);
        assert.equal(start.width,Math.round(Math.PI*ioc));
        const first = messages.find(m=>m.type==='row');
        assert.ok(first.pixels[150]<16 && first.pixels.at(-150)>235);
        assert.deepEqual(messages.at(-1),{type:'end',reason:'stop',rows:5});
    }
});

test('Stille, Rauschen, Einzelton und kurzer APT-Impuls starten kein Bild',()=>{
    const events = [], decoder = new WfaxDecoder(12000,m=>events.push(m));
    const block = new Float32Array(12000);
    decoder.push(block);
    let seed = 51;
    for (let r=0; r<6; r++) {
        for (let j=0;j<block.length;j++) block[j] = ((seed=Math.imul(seed,16807)>>>0)/2**32-.5);
        decoder.push(block);
    }
    for (let j=0;j<block.length;j++) block[j] = Math.sin(j*2*Math.PI*2300/12000);
    decoder.push(block);
    const demo = new WfaxDemo();
    demo.read(block,new Float32Array(block.length),12000);
    decoder.push(block.subarray(0,3000));
    decoder.push(block.fill(0));
    assert.deepEqual(events,[]);
    decoder.gap(.8);
    assert.deepEqual(events,[]);
});

test('PNG und Autospeichern verwenden genau die empfangenen Zeilen und den gesetzten Bildrand',async t=>{
    const {initWfax} = await import('../src/wfax/view.js');
    t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-28T21:59:58Z')});
    const downloads = [], elements = new Map(), bitmaps = [];
    const doc = {
        body:{append(){}},
        createElement(tag) {
            if (tag==='a') return {click(){downloads.push(this.download);},remove(){}};
            const tile = {lines:[],getContext(){return {
                canvas:tile,
                createImageData:width=>({data:new Uint8ClampedArray(width*4)}),
                putImageData:({data},x,y)=>{tile.lines[y]=Array.from(data.filter((_,i)=>!(i%4)));},
                drawImage:canvas=>tile.lines.push(...canvas.lines)
            };},toBlob(fn,type){
                assert.equal(type,'image/png');
                bitmaps.push(tile);
                fn(new Blob());
            }};
            return tile;
        }
    };
    const previous = globalThis.document;
    globalThis.document = doc;
    t.after(()=>{if(previous) globalThis.document=previous; else delete globalThis.document;});
    t.mock.method(globalThis,'setTimeout',fn=>fn());
    const $ = id=>{
        if (!elements.has(id)) elements.set(id,{
            dataset:{},style:{setProperty(){}},setAttribute(){},addEventListener(key,fn){this[key]=fn;},
            ownerDocument:doc,append(){},replaceChildren(){},getBoundingClientRect:()=>({left:0,width:4}),
            parentElement:{scrollHeight:1,scrollTop:0,clientHeight:1}
        });
        return elements.get(id);
    };
    let worker;
    const view = initWfax({$,reveal(){},makeWorker:()=>worker={postMessage(){},terminate(){this.closed=true;}}});
    const state = {mode:'WFAX',playing:true,hz:13880600};
    view.sync(state,'kiwi');
    const label = $('wfax-program');
    const channel = {mode:'WFAX',station:'DDK6 · Hamburg/Pinneberg · Radiofax',faxCall:'DDK6',khz:13880.6,faxPlan:faxPlan('DDK6',13882.5)};
    view.setStations([channel,channel]);
    assert.equal($('wfax-caption').textContent,'DDK6');
    assert.match(label.textContent,/Nächste Aussendung · 22:00 UTC/);
    t.mock.timers.tick(2000);
    view.clock(new Date());
    assert.match(label.textContent,/22:00 UTC · Bodenanalyse · Nordatlantik und Europa/);
    view.receive(new Float32Array(512),12000,0);
    const emit = data=>worker.onmessage({data});
    const start = {type:'start',speed:120,ioc:576,width:4};
    const end = {type:'end',reason:'stop',rows:129};
    const toggle = $('wfax-start');
    assert.equal(toggle.textContent,'▶');
    assert.equal(toggle.disabled,false);
    emit({type:'sync',ioc:576});
    assert.ok(toggle.hidden && toggle.disabled);
    assert.equal($('wfax-caption').textContent,'DDK6');
    assert.equal($('wfax-info').textContent,'IOC 576');
    assert.equal($('wfax-status').textContent,'Startvorbereitung ...');
    emit(start);
    assert.ok(toggle.hidden && toggle.disabled);
    for (let row=0; row<129; row++) emit({type:'row',row,pixels:[0,1,2,row],quality:84});
    assert.equal($('wfax-quality').textContent,'84 %');
    assert.equal($('wfax-caption').textContent,'DDK6');
    assert.equal($('wfax-info').textContent,'120 LPM · IOC 576');
    $('wfax-save').click();
    assert.equal(downloads.length,1);
    assert.equal(downloads[0],'OpenSDR-WFAX-DDK6-13880600Hz-20261228T220000Z-120LPM-Bodenanalyse-Nordatlantik-und-Europa.png');
    assert.deepEqual(bitmaps[0].lines[128],[0,1,2,128]);
    $('wfax-image').click({clientX:2});
    $('wfax-autosave').checked=true;
    emit({...end,slope:1/128});
    assert.equal($('wfax-status').textContent,'Bildende erkannt');
    assert.ok(!toggle.hidden && !toggle.disabled);
    assert.equal(toggle.textContent,'▶');
    assert.match(label.textContent,/Nächste Aussendung · Di.*04:30 UTC/);
    emit(end);
    assert.equal(downloads.length,2);
    assert.equal(downloads[1],downloads[0]);
    assert.equal(bitmaps[1].height,129);
    assert.deepEqual(bitmaps[1].lines[0],[2,0,0,1]);
    assert.deepEqual(bitmaps[1].lines[128],[128,0,1,2]);
    t.mock.timers.tick(7*3600000+12*60000);
    view.clock(new Date());
    assert.match(label.textContent,/05:12 UTC · Bodendruckvorhersage/);
    $('wfax-save').click();
    assert.equal(downloads[2],downloads[0]);
    emit({...start,manual:true});
    assert.equal(toggle.textContent,'■');
    assert.ok(!toggle.hidden && !toggle.disabled);
    emit({type:'row',row:0,pixels:[1,2,3,4],quality:95});
    emit({type:'row',row:1,pixels:[5,6,7,8],quality:95,shift:1});
    emit({type:'row',row:2,pixels:[9,10,11,12],quality:95});
    t.mock.timers.tick(13*60000);
    view.clock(new Date());
    assert.match(label.textContent,/05:12 UTC · Bodendruckvorhersage/);
    emit(end);
    assert.match(label.textContent,/05:25 UTC · Bodenanalyse/);
    assert.equal(toggle.textContent,'▶');
    assert.match(downloads[3],/-Bodendruckvorhersage-\+36-h\.png$/);
    assert.deepEqual(bitmaps[3].lines,[[2,3,4,1],[6,7,8,5],[10,11,12,9]]);
    // Auch vor dem ersten automatischen Befund hat ein Klick Vorrang.
    for (const clicked of [true,false]) {
        emit({...start,manual:true});
        emit({type:'row',row:0,pixels:[1,2,3,4],quality:95});
        if (clicked) $('wfax-image').click({clientX:2});
        emit({...end,rows:1,shift:1});
        assert.deepEqual(bitmaps.at(-1).lines[0],clicked ? [3,4,1,2] : [2,3,4,1]);
    }
    view.sync({...state,mode:'USB'},'kiwi');
    assert.ok(worker.closed);
    assert.equal(label.hidden,true);
    assert.equal($('wfax-caption').textContent,'');
    emit(end);
    assert.equal(downloads.length,6);
});

test('Start und Stop steuern nur manuelle WFAX-Bilder, schon 1 Hz Wechsel beendet beide Aufnahmearten',async()=>{
    const {initWfax} = await import('../src/wfax/view.js');
    const elements = new Map(), actions = [];
    const $ = id=>{
        if (!elements.has(id)) elements.set(id,{
            dataset:{},style:{setProperty(){}},setAttribute(key,value){this[key]=value;},addEventListener(key,fn){this[key]=fn;},
            replaceChildren(){}
        });
        return elements.get(id);
    };
    let worker;
    const view = initWfax({$,reveal(){},makeWorker:()=>worker={
        postMessage({action}){if (action) actions.push(action);},terminate(){this.closed=true;}
    }});
    const toggle = $('wfax-start'), samples = new Float32Array(512);
    const state = {mode:'WFAX',playing:true,hz:3853100};
    const emit = data=>worker.onmessage({data});
    const start = {type:'start',speed:120,ioc:576,width:1810};
    assert.ok(toggle.disabled);
    view.sync(state,'kiwi');
    view.receive(samples,12000,0);
    assert.equal(toggle['aria-label'],'Start');
    assert.match(toggle.dataset.help,/120 Zeilen/);
    toggle.click();
    toggle.click();
    assert.deepEqual(actions,['start']);
    emit({...start,manual:true});
    assert.equal(toggle.textContent,'■');
    assert.equal(toggle['aria-label'],'Stop');
    assert.match(toggle.dataset.help,/beenden/);
    toggle.click();
    assert.deepEqual(actions,['start','stop']);
    emit({type:'end',reason:'manual',rows:0});
    assert.equal(toggle.textContent,'▶');
    assert.ok(!toggle.hidden && !toggle.disabled && !worker.closed);
    for (const manual of [true,false]) {
        emit({...start,manual});
        view.sync(state,'kiwi');
        assert.ok(!worker.closed);
        assert.equal(toggle.hidden,!manual);
        const old = worker;
        state.hz++;
        view.sync(state,'kiwi');
        assert.ok(old.closed);
        view.receive(samples,12000,0);
        old.onmessage({data:{...start,manual:true}});
        assert.equal(toggle.textContent,'▶');
        assert.ok(!toggle.hidden && !toggle.disabled);
        assert.equal($('wfax-status').textContent,'Warte...');
    }
    view.sync({...state,playing:false},'kiwi');
    assert.ok(toggle.disabled && worker.closed);
});

test('Testsignal durch I/Q, USB-Demodulator und Wetterfax-Audiofilter',async t=>{
    const { DemoSource } = await import('../src/demo.js');
    const { AnalogCore } = await import('../src/analog-core.js');
    t.mock.method(globalThis,'setTimeout',fn=>fn());
    const source = new DemoSource(()=>'WFAX');
    await source.setCenterFrequency(7878100);
    await source.setSampleRate(240000);
    await source.startReceiving();
    const events = [], decoder = new WfaxDecoder(48000,m=>events.push(m)), core = new AnalogCore();
    const config = {rate:240000,outputRate:48000,controls:{},mode:{scheme:'USB',wfax:true,bandwidth:3000,squelch:0},
        filter:wfaxPassband().filter,rdsEnabled:false};
    try {
        for (let i=0;i<490;i++) {
            const block = await source.readSamples(12000);
            decoder.push(core.process({block,config}).left);
        }
        assert.equal(events[0].type,'sync');
        assert.equal(events.find(m=>m.type==='start')?.speed,120);
        const row = events.find(m=>m.type==='row');
        assert.ok(row.pixels[105]<10 && row.pixels[1660]>245);
        assert.deepEqual(events.at(-1),{type:'end',reason:'stop',rows:32});
    } finally { await source.close(); }
});

test('Störimpulse entfernen, dünne Isobaren und leere Zeilen erhalten',()=>{
    const line = new Uint8ClampedArray(14).fill(255);
    const a = line.slice(), b = line.slice(), c = line.slice();
    a[2] = b[2] = c[2] = 0;
    a[5] = b[6] = c[7] = 0;
    b[10] = 0;
    const out = cleanLine(a,b,c);
    assert.deepEqual([out[2],out[6],out[10]],[0,0,255]);
    assert.ok(cleanLine(a,line.fill(0),c).every(x=>x===0));
});

test('Verrauschter WFAX-Empfang nach Audiofilter behält alle Graustufenzeilen und senkt den mittleren Fehler',()=>{
    const filter = new AudioFilterProcessor(12000,wfaxPassband().filter);
    const raw = [], clean = [], messages = [];
    const emit = filteredRows(m=>m.pixels ? clean.push(m.pixels) : messages.push(m));
    const decoder = new WfaxDecoder(12000,m=>{
        if (m.pixels) raw.push(m.pixels);
        emit(m);
    });
    const demo = new WfaxDemo();
    let seed = 139;
    for (let n=0; n<25*12000; n+=750) {
        const x = new Float32Array(750);
        demo.read(x,new Float32Array(750),12000);
        for (let i=0; i<x.length; i++) {
            seed = (Math.imul(seed,1664525)+1013904223)>>>0;
            x[i] += .75*(seed/4294967296-.5);
        }
        decoder.push(filter.process(x)[0]);
    }
    function error(rows) {
        let n = 0, sum = 0;
        for (const row of rows.slice(0,16)) for (let i=0; i<row.length; i++) {
            const k = i*8/row.length;
            if (k%1<.05 || k%1>.95) continue;
            sum += Math.abs(row[i]-Math.floor(k)*255/7);
            n++;
        }
        return sum/n;
    }
    assert.equal(clean.length,32);
    assert.deepEqual(messages.at(-1),{type:'end',reason:'stop',rows:32});
    assert.ok(error(clean)<.9*error(raw));
    assert.deepEqual(clean.at(-1),raw.at(-1));
});

test('APT-Start und -Stop tolerieren einen kurzen Tonausfall ohne zusätzliche Bildzeile',()=>{
    const messages = [], decoder = new WfaxDecoder(12000,m=>messages.push(m));
    const demo = new WfaxDemo(), samples = new Float32Array(25*12000);
    demo.read(samples,new Float32Array(samples.length),12000);
    for (const start of [.24,23.28]) samples.fill(0,Math.round(start*12000),Math.round((start+.08)*12000));
    decoder.push(samples.subarray(0,12000*.65));
    assert.equal(messages[0]?.type,'sync');
    decoder.push(samples.subarray(12000*.65));
    assert.deepEqual(messages.at(-1),{type:'end',reason:'stop',rows:32});
});

test('WFAX übernimmt die gewählte Gleichwellenstation und ignoriert den Wetterplan beim Testsender',()=>{
    const station = (call,khz)=>({station:call,faxCall:call,khz:khz-1.9,faxPlan:faxPlan(call,khz)});
    const channels = [station('CBV',17146.4),station('NMG',17146.4),station('DDH3',3855)];
    const now = new Date('2026-12-28T16:30Z');
    assert.equal(faxReception(channels,17144500,'CBV',now).call,'CBV');
    assert.equal(faxReception(channels,17144500,'NMG',now).call,'NMG');
    assert.equal(faxReception(channels,3853100,null,now,true).call,undefined);
    assert.equal(faxReception(channels,17144500,'CBV',now).title,'Bodendruckvorhersage · +24 h');
    assert.notEqual(faxReception(channels,17144500,'NMG',now).title,'Bodendruckvorhersage · +24 h');
    assert.equal(faxReception(channels,3853100,null,now,true).title,'Testbild');
    assert.match(faxReception(channels,3853170,null,now).next,/16:36 UTC/);
    const unknown = faxReception(channels,1234567,null,now);
    assert.equal(unknown.title,undefined);
    assert.equal(faxPngName({hz:1234567,stamp:'stamp',speed:120,program:unknown}),'OpenSDR-WFAX-1234567Hz-stamp-120LPM.png');
});

test('WFAX-Dateinamen enthalten die Kartenbezeichnung ohne Pfadtrenner',()=>{
    const row = {station:'DDK3',khz:7878.1,faxPlan:faxPlan('DDK3',7880)};
    const program = faxReception([row],7878100,null,new Date('2026-12-29T07:05Z'));
    const name = faxPngName({hz:7878100,stamp:'20261229T070500Z',speed:120,program});
    assert.match(name,/-Höhenwetterkarte-850-700-hPa-\+12-24-h\.png$/);
});

test('Ohne APT-Start lösen weder regelmäßige Bildmuster noch Phasenimpulse eine Aufnahme aus',()=>{
    assert.deepEqual(signal(120,576,false),[]);
    for (const speed of speeds) {
        const rate = 12000, period = rate*60/speed;
        const audio = new Float32Array(10*period+rate);
        let phase = 0;
        for (let i=0; i<audio.length; i++) {
            const x = (i/period+.17)%1;
            const white = i>=10*period ? i*450/rate%1<.5 : x>.18 && (x<.58 || x>.66);
            phase += 2*Math.PI*(white ? 2325 : 1475)/rate;
            audio[i] = Math.sin(phase);
        }
        const events = [], decoder = new WfaxDecoder(rate,filteredRows(m=>events.push(m)),425);
        for (let i=0; i<audio.length; i+=791) decoder.push(audio.subarray(i,i+791));
        assert.deepEqual(events,[]);
    }
});

test('Schwebungen fester Träger im DDH3-Audiofilter starten keine Karte',()=>{
    const rate=12000;
    for (const tones of [[[1475,1],[1477,.52],[2325,.9]],[[2300,1],[2600,.88]]]) {
        const events=[], decoder=new WfaxDecoder(rate,m=>events.push(m),425);
        const filter=new AudioFilterProcessor(rate,wfaxPassband().filter);
        for (let i=0;i<60;i++) {
            const audio=new Float32Array(960);
            for (let j=0;j<audio.length;j++) {
                const t=2*Math.PI*(i*audio.length+j)/rate;
                for (const [freq,level] of tones) audio[j]+=.2*level*Math.cos(freq*t);
            }
            decoder.push(filter.process(audio)[0]);
        }
        assert.deepEqual(events,[]);
    }
});

test('Ein Start ohne Zeilensynchronisation verfällt und nach Bildende ist ein neuer Start nötig',()=>{
    const rate=12000, messages=[], decoder=new WfaxDecoder(rate,m=>messages.push(m));
    const demo=new WfaxDemo(), samples=new Float32Array(rate*25);
    demo.read(samples,new Float32Array(samples.length),rate);
    decoder.push(samples.subarray(0,rate*2));
    decoder.push(samples.subarray(rate*7,rate*12));
    decoder.push(new Float32Array(21*rate));
    assert.deepEqual(messages.map(m=>m.type),['sync','end']);
    assert.equal(messages.at(-1).reason,'timeout');
    decoder.push(samples.subarray(2*rate));
    assert.equal(messages.length,2);
    decoder.push(samples);
    decoder.push(samples.subarray(2*rate));
    assert.equal(messages.filter(m=>m.type==='start').length,1);
    assert.deepEqual(messages.at(-1),{type:'end',reason:'stop',rows:32});
});

test('Nach APT-Start bleibt ein Aussetzer leer und ein neues Startsignal trennt die Karten',()=>{
    const messages = [], rate = 12000, decoder = new WfaxDecoder(rate,m=>messages.push(m));
    const demo = new WfaxDemo(), samples = new Float32Array(rate*25);
    demo.read(samples,new Float32Array(samples.length),rate);
    decoder.push(samples.subarray(0,11*rate));
    decoder.gap(1);
    decoder.push(samples.subarray(12*rate,13*rate));
    decoder.push(samples);
    const rows = messages.filter(m=>m.pixels);
    assert.ok(rows[8].pixels.every(v=>v===0));
    assert.deepEqual(messages.filter(m=>m.type==='end'),[
        {type:'end',reason:'restart',rows:12},{type:'end',reason:'stop',rows:32}]);
});

test('Kein Bild bei gefiltertem Rauschen, periodischem Zweitonwechsel oder isoliertem APT-Ende',()=>{
    const rate = 12000;
    let seed=127;
    for (const hz of [0,25,450]) {
        const messages = [], decoder = new WfaxDecoder(rate,m=>messages.push(m));
        const filter = new AudioFilterProcessor(rate,wfaxPassband().filter);
        let phase = 0;
        for (let block=0; block<100; block++) {
            const audio = new Float32Array(720);
            for (let i=0; i<audio.length; i++) {
                phase += 2*Math.PI*((block*720+i)*hz/rate%1<.5 ? 1500 : 2300)/rate;
                seed=(Math.imul(seed,1664525)+1013904223)>>>0;
                audio[i] = hz ? Math.sin(phase) : seed/2**32-.5;
            }
            decoder.push(filter.process(audio)[0]);
        }
        assert.deepEqual(messages,[]);
    }
});

test('WFAX-Rahmen korrigiert beide Schräglaufrichtungen, ignoriert Isobaren und kurze Linien',()=>{
    const width=1810, height=1295;
    for (const slope of [.0985,-.08,0,null]) {
        let detected, first;
        const send = trackFrame(m=>{
            if (m.slope!=null) {
                detected=m.slope;
                first??=m.row;
            }
        });
        send({type:'start',width});
        for (let row=0;row<height;row++) {
            const pixels = new Uint8ClampedArray(width).fill(251);
            if (row>=140 && row%17) {
                if (slope!==null) {
                    const x=(width+50+Math.round(row*slope))%width;
                    pixels.fill(52,x,x+3);
                }
                if (row<275) pixels.fill(0,600,604);
                for (let i=0;i<5;i++) {
                    const x=Math.round(360+i*260+110*Math.sin(row/110+i));
                    pixels.fill(0,x,x+2);
                }
            }
            send({type:'row',row,pixels});
        }
        send({type:'end'});
        if (slope==null) assert.equal(detected,undefined);
        else {
            assert.ok(first<=640);
            assert.ok(Math.abs(detected-slope)*height<1);
        }
    }
});

test('WFAX prüft eindeutige Rahmen alle 32 Zeilen und erneut am Bildende',()=>{
    const width=1810;
    for (const [slope,first] of [[.125,32],[-.125,32],[.625,128]]) {
        const corrections=[];
        const send=trackFrame(m=>{ if (m.slope!=null) corrections.push(m); });
        send({type:'start',width});
        for (let row=0; row<173; row++) {
            const pixels=new Uint8ClampedArray(width).fill(248);
            const dx=Math.round(row*slope);
            for (let x=235; x<=1535; x+=260) pixels.fill(15,x+dx,x+dx+13);
            send({type:'row',row,pixels});
        }
        send({type:'end'});
        assert.deepEqual(corrections.map(m=>m.type==='end' ? 'end' : m.row+1),
            [32,64,96,128,160].filter(n=>n>=first).concat('end'));
        for (const m of corrections) assert.ok(Math.abs(m.slope-slope)*(m.row+1 || 173)<1);
    }
});

test('WFAX verwirft eine frühe Schätzung bei einem kurzen Rahmen im Kopftext',()=>{
    const width=1810, corrections=[];
    const send=trackFrame(m=>{ if (m.slope!=null) corrections.push([m.row+1,m.slope]); });
    send({type:'start',width});
    for (let row=0; row<160; row++) {
        const pixels=new Uint8ClampedArray(width).fill(255);
        if (row<32) {
            const dx=Math.round(row/8);
            for (let x=235; x<=1535; x+=260) pixels.fill(15,x+dx,x+dx+13);
        }
        send({type:'row',row,pixels});
    }
    send({type:'end'});
    assert.equal(corrections[0][0],32);
    assert.ok(corrections[0][1]>.1);
    assert.deepEqual(corrections.slice(1),[[64,0]]);
});

test('WFAX richtet breite Rahmen trotz schmaler Meridiane, Rauschen und langem Fußtext aus',()=>{
    const width=1810, height=2351, span=1316, gap=width-span;
    for (const [slope,left,manual] of [[.0585,256,false],[-.0585,36,true],[0,1805,true]]) {
        const corrections=[], shifts=[];
        const send=trackFrame(m=>{
            if (m.slope!=null) corrections.push(m);
            if (m.shift!=null) shifts.push(m.shift);
        });
        send({type:'start',width,manual});
        for (let row=0; row<height; row++) {
            const pixels=new Uint8ClampedArray(width).fill(246);
            if (row>=185 && row<1750 && row%19) {
                const origin=left+Math.round(row*slope);
                const bar=(offset,size)=>{
                    for (let i=0; i<size; i++) pixels[(origin+offset+i+width)%width]=20;
                };
                bar(0,12+row%3);
                bar(span-13,13);
                // Innere Linien haben andere Steigungen als der Rahmen.
                for (let x=160; x<span; x+=170) bar(x-Math.round(slope*row*.5),7);
                if (row%137<12) bar(-90,48);
                if (row%99<4) bar(0,span);
                bar(-164,2);
            } else if (row>1800 && row%13) pixels.fill(40,700,706);
            send({type:'row',row,pixels});
        }
        send({type:'end'});
        assert.ok(corrections.some(m=>m.row<640 && Math.abs(m.slope-slope)*height<1));
        assert.ok(Math.abs(corrections.at(-1).slope-slope)*height<1);
        assert.equal(shifts.length,manual ? 1 : 0);
        if (manual) assert.ok(Math.abs((left-shifts[0]+width)%width-gap/2)<2);
    }
});

test('Manuelle WFAX-Karte findet den linken Rahmen auch am Zeilenumbruch und bei Schräglauf',()=>{
    const width=1810;
    for (const [base,slope,count] of [[820,.1,288],[2,-.08,160],[1809,0,64],[425,0,53]]) {
        const corrections = [];
        const send = trackFrame(m=>{ if (m.shift!=null) corrections.push(m); });
        send({type:'start',width,manual:true});
        for (let row=0; row<count; row++) {
            const pixels = new Uint8ClampedArray(width).fill(247);
            const left = (base+Math.round(row*slope)+width)%width;
            if (row%11) {
                for (const x of [-146,-145,-144,-68,0,1,2,26,27,28,29,30]) pixels[(left+x+width)%width]=25;
            }
            send({type:'row',row,pixels});
        }
        send({type:'end'});
        assert.equal(corrections.length,1);
        const [result] = corrections;
        assert.equal(result.type,count<64 ? 'end' : 'row');
        const margin = (base-result.shift+width)%width;
        assert.ok(margin>=32 && margin<=40);
        assert.ok(Math.abs(result.slope-slope)<.01);
    }
});

test('Automatischer Start, kurze, leere und mehrdeutige WFAX-Bilder behalten den Bildrand',()=>{
    const width=1810, shifts=[];
    const send = trackFrame(m=>{ if (m.shift!=null) shifts.push(m.shift); });
    for (const kind of ['auto','kurz','leer','einzeln','doppelt','rechts','raster','flaeche','rauschen']) {
        send({type:'start',width,manual:kind!=='auto'});
        let seed=341;
        for (let row=0; row<160; row++) {
            const pixels=new Uint8ClampedArray(width).fill(254);
            if (kind==='rauschen') {
                for (let i=0; i<width; i++) pixels[i]=(seed=Math.imul(seed,16807)>>>0)>>>24;
            } else if (kind==='raster') {
                pixels.fill(12,100,114);
                pixels.fill(12,100+width/2,114+width/2);
            } else if (kind==='flaeche') {
                pixels.fill(12,100,1100);
            } else if (kind!=='leer' && (kind!=='kurz' || row<20)) {
                pixels.fill(15,600,604);
                if (kind==='rechts') pixels.fill(20,565,579);
                else if (kind!=='einzeln') pixels.fill(20,630,644);
                if (kind==='doppelt') {
                    pixels.fill(15,1200,1204);
                    pixels.fill(20,1230,1244);
                }
            }
            send({type:'row',row,pixels});
        }
        send({type:'end'});
        assert.deepEqual(shifts,[],kind);
    }
});
