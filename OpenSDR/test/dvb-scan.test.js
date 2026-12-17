import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DabPcm } from '../src/dab.js';
import { t, tr, locale } from '../src/i18n.js';
import { channels, DVB_RATE } from '../src/dvb/channels.js';
import { DvbReceiver } from '../src/dvb/terrestrial.js';
import { normalizePreferences } from '../src/preferences.js';
import { element } from './helpers/element.js';

const source = name => readFileSync(new URL('../src/dvb/'+name+'.js',import.meta.url),'utf8').replace(/^import .*$/gm,'');

function fixture(origin=474e6,kind='sdrplay') {
    const recordings = [], fields = new Map(), timers = new Set(), tuned = [], workers = [], decoders = [];
    const make = () => Object.assign(element(), {
        value:'', addEventListener(type,fn) { this[type]=fn; },
        add(item) { this.children.push(item); }, append(item) { this.children.push(item); },
        getContext:()=>({ clearRect() {} })
    });
    const $ = id => { if (!fields.has(id)) fields.set(id,make()); return fields.get(id); };
    class Worker {
        messages=[];
        postMessage(data) { this.messages.push(data); }
        terminate() { this.closed=true; }
        send(data) { this.onmessage({data}); }
    }
    const DvbDiagnostic = runInNewContext(source('diagnostic').replace('export class','class')+'\nDvbDiagnostic',{
        channels, DVB_RATE:4, setTimeout, clearTimeout, console
    });
    const init = runInNewContext(source('view').replace('export function','function')+'\ninitDvb',{
        channels, DVB_RATE, DvbDiagnostic, performance, DabPcm, locale, t, tr, console:{ warn() {}, error() {} },
        document:{ getElementById:$, createElement:make },
        Option:function(text,value) { this.text=text; this.value=String(value); },
        DiagnosticWorker:class extends Worker { constructor(){ super(); recordings.push(this); } },
        RfWorker:class extends Worker { constructor(){ super(); workers.push(this); } },
        DecoderWorker:class extends Worker { constructor(){ super(); decoders.push(this); } },
        OpenSDRDab:{codecs:{}}, MessageChannel:class { port1={}; port2={}; },
        setTimeout(fn,ms) { assert.ok(ms<=2000); timers.add(fn); return fn; },
        clearTimeout(fn) { timers.delete(fn); }
    });
    const view=init({ version:'test', receiver:()=>({model:'RSPduo'}), player:{sampleRate:48000,reset(){}}, source:()=>kind, found:{},
        persist(){}, refresh(){}, tune:async hz=>{
            tuned.push(hz);
            view.setFrequency(hz,true);
            if (hz===482e6) return new Promise(()=>{});
            if (hz===490e6) throw Error('USB');
        }
    });
    view.setMode(true,origin,false);
    view.setSampleRate(DVB_RATE);
    view.setRunning(true);
    return {view,$,timers,tuned,workers,decoders,recordings,search:()=>$('dvb-search').click()};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('DVB-Suchlauf erreicht K48 trotz Rueckstau, haengender Abstimmung, Ablehnung und Workerfehler',async()=>{
    const {view,$,timers,tuned,workers,decoders,search}=fixture();
    const done=search();
    for (const [i,c] of channels.entries()) {
        assert.equal(tuned[i],c.hz);
        assert.equal(timers.size,1);
        assert.equal(decoders.length,1);
        const worker=workers.at(-1);
        assert.equal(worker.messages[0].scan,true);
        assert.equal($('dvb-channel').disabled,true);
        if (!i) {
            const I=new Float32Array(400000);
            for (let j=0;j<20;j++) view.receiveSamples({frequency:c.hz,I,Q:I});
            assert.equal(worker.messages.length,11);
            worker.send({consumed:4000000});
            view.receiveSamples({frequency:c.hz,I,Q:I});
            assert.equal(worker.messages.at(-1).discontinuity,true);
        }
        if (i) workers.at(-2).send({detected:'DVB-T'});
        if (i===3) worker.onerror(Error('Worker'));
        else if (i===4 || i===27) worker.send({detected:i===4?'DVB-T':'DVB-T2'});
        else if (i!==2) [...timers][0]();
        await tick();
    }
    await done;
    assert.equal(timers.size,0);
    assert.deepEqual(tuned,[...channels.map(c=>c.hz),506e6]);
    assert.deepEqual(Array.from(view.found.sdrplay),[506e6,690e6]);
    assert.match($('dvb-channel').children[2].text,/DVB-T2$/);
    assert.equal($('dvb-channel').disabled,false);
    assert.equal($('dvb-progress').hidden,true);
    assert.equal(decoders.length,2);
    assert.ok(workers.slice(0,-1).every(w=>w.closed));
});

test('Abbruch stellt Kanal und Programm wieder her, spaete Treffer bleiben wirkungslos',async()=>{
    const {view,$,timers,tuned,workers,search}=fixture(690e6);
    view.select(31);
    view.found.sdrplay=[690e6];
    const done=search();
    workers.at(-1).send({detected:'DVB-T'});
    await tick();
    const old=workers.at(-1);
    await search();
    old.send({detected:'DVB-T2'});
    await done;
    assert.deepEqual(tuned,[474e6,482e6,690e6]);
    assert.equal($('dvb-service').value,'31');
    assert.deepEqual(view.found.sdrplay,[690e6]);
    assert.equal(timers.size,0);
    assert.equal(view.origin(),undefined);
});

test('USB-Luecken lassen die geoeffnete Kanalauswahl und Worker bestehen',()=>{
    const {view,$,workers}=fixture();
    const options=$('dvb-channel').children;
    const I=new Float32Array(128);
    for (let n=0;n<12;n++) {
        view.receiveSamples({frequency:474e6,I,Q:I,data:{rspGaps:n}});
        view.choices();
        assert.equal(workers.at(-1).messages.at(-1).discontinuity,n!==0);
        assert.equal($('dvb-channel').children,options);
        assert.equal($('dvb-channel').value,'474000000');
    }
    assert.equal(workers.length,1);
});

test('DVB-Testsignal startet die Wiedergabe auch auf demselben Kanal erneut',async()=>{
    const {view,decoders,search}=fixture(474e6,'demo');
    const done=search();
    decoders.at(-1).send({rows:[{id:1,label:'Test',video:'MPEG-2'}],id:1});
    await done;
    assert.deepEqual(Array.from(view.found.demo),[474e6]);
    assert.equal(decoders.length,3);
    assert.equal(decoders.at(-1).messages[0].demo,true);
});

test('Suchworker erkennt das DVB-T2-I/Q-Signal automatisch trotz alter manueller Standardwahl',()=>{
    const bytes=readFileSync(new URL('./fixtures/dvbt2-16k.iq8',import.meta.url));
    const re=new Float32Array(3400+bytes.length/2), im=re.slice();
    for (let k=0;k<bytes.length/2;k++) {
        re[3373+k]=bytes.readInt8(2*k)/32;
        im[3373+k]=bytes.readInt8(2*k+1)/32;
    }
    for (const standard of ['auto','DVB-T','DVB-T2']) {
        const messages=[], self={postMessage:m=>messages.push(m)};
        runInNewContext(source('rf-worker'),{self,DvbReceiver});
        self.onmessage({data:{scan:true,standard}});
        self.onmessage({data:{re,im,discontinuity:true}});
        assert.equal(messages.pop().consumed,re.length);
        assert.deepEqual(messages.map(m=>m.detected),['DVB-T2']);
        assert.equal(normalizePreferences({controls:{'dvb-standard':standard}}).controls['dvb-standard'],undefined);
    }
});

test('DVB-Diagnose bei TS 0 erfasst USB-Luecken und trennt den letzten Block an der Aufzeichnungsgrenze',()=>{
    const {view,$,workers,decoders,recordings}=fixture();
    const button=$('dvb-record'), rf=workers[0], decoder=decoders[0];
    const lock={standard:'DVB-T2',fft:32768,plp:0,pp:4,rate:'2/3',qam:'64-QAM',guard:'1/16'};
    decoder.send({lock});
    assert.equal(button.disabled,false);
    button.click();
    assert.equal(view.captureRaw({frequency:474e6,rate:DVB_RATE}),true);
    assert.equal(view.captureRaw({frequency:482e6,rate:DVB_RATE}),false);
    const I=Float32Array.of(1,2,3,4,5), Q=I.slice();
    const block={frequency:474e6,I,Q,rawIq:{I:I.slice(),Q:Q.slice()},data:{rspGaps:1,rspDroppedBytes:0}};
    view.receiveSamples(block);
    const id=rf.messages[1].checkpoint;
    decoder.send({checkpoint:id,counters:{packets:0,fecFailures:251,bbHeaderErrors:0}});
    decoder.send({lock:null,counters:{packets:0,fecFailures:255,bbHeaderErrors:1}});
    decoder.send({lock,counters:{packets:0,fecFailures:0,bbHeaderErrors:0}});
    view.receiveSamples({...block,data:{rspGaps:2,rspDroppedBytes:100}});
    assert.deepEqual(rf.messages.slice(1).map(m=>m.checkpoint ?? m.re.length),[id,5,3,-id,2]);
    assert.deepEqual(Array.from(rf.messages.at(-1).re),[4,5]);
    assert.equal(rf.messages.at(-2).checkpoint,-id);
    assert.equal(view.captureRaw({frequency:474e6,rate:DVB_RATE}),false);
    decoder.send({checkpoint:-id,counters:{packets:0,fecFailures:7,bbHeaderErrors:0}});
    const [a,b,{statistics,decoder:metadata}]=recordings[0].messages;
    assert.equal(a.count,5);
    assert.equal(b.count,3);
    assert.equal(metadata.channel,21);
    assert.equal(metadata.initial.lock.plp,0);
    assert.equal(statistics.decoderComplete,true);
    assert.equal(statistics.totals.fecFailures,11);
    assert.equal(statistics.totals.bbHeaderErrors,1);
    assert.equal(statistics.usb[1].sample,5);
    assert.equal(statistics.lockLosses,1);
    button.click();
    assert.equal(recordings[0].closed,true);
});

test('DVB-Diagnose nur bei Live-Empfang, Abbruch bei Stopp, Kanalwechsel, anderer Rate oder Suchlauf',async()=>{
    assert.equal(fixture(474e6,'demo').$('dvb-record').disabled,true);
    const {view,$,recordings,search}=fixture();
    const button=$('dvb-record');
    button.click();
    view.setRunning(false);
    assert.ok(recordings[0].closed && button.disabled);
    view.setRunning(true);
    button.click();
    view.setFrequency(490e6,false);
    assert.ok(recordings[1].closed && !button.disabled);
    button.click();
    view.setSampleRate(2048000);
    assert.ok(recordings[2].closed && button.disabled);
    view.setSampleRate(DVB_RATE);
    button.click();
    const done=search();
    assert.ok(recordings[3].closed && button.disabled);
    await search();
    await done;
    assert.equal(button.disabled,false);
});

test('DVB zeigt bei rein verschluesseltem Multiplex den Grund und sperrt die Programmtasten',()=>{
    const {$,decoders}=fixture();
    const row={id:1,label:'TV',locked:true,video:'HEVC'};
    decoders[0].send({rows:[row],id:null});
    assert.equal($('dvb-status').textContent,'Alle Programme sind verschlüsselt');
    const button=$('dvb-services').children[0];
    assert.equal(button.disabled,true);
    assert.equal(button.textContent,'🔒 TV');
    decoders[0].send({rows:[row,{...row,id:2,locked:false}],id:2});
    assert.equal($('dvb-status').hidden,true);
    assert.equal($('dvb-services').children[1].disabled,false);
});
