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
    const fields = new Map(), timers = new Set(), tuned = [], workers = [], decoders = [];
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
    const init = runInNewContext(source('view').replace('export function','function')+'\ninitDvb',{
        channels, DVB_RATE, DabPcm, locale, t, tr, console:{ warn() {}, error() {} },
        document:{ getElementById:$, createElement:make },
        Option:function(text,value) { this.text=text; this.value=String(value); },
        RfWorker:class extends Worker { constructor(){ super(); workers.push(this); } },
        DecoderWorker:class extends Worker { constructor(){ super(); decoders.push(this); } },
        OpenSDRDab:{codecs:{}}, MessageChannel:class { port1={}; port2={}; },
        setTimeout(fn,ms) { assert.ok(ms<=2000); timers.add(fn); return fn; },
        clearTimeout(fn) { timers.delete(fn); }
    });
    $('dvb-standard').value='auto';
    const view=init({ player:{sampleRate:48000,reset(){}}, source:()=>kind, found:{},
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
    return {view,$,timers,tuned,workers,decoders,search:()=>$('dvb-search').click()};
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
    $('dvb-standard').value='DVB-T2';
    $('dvb-standard').change();
    assert.equal(workers.at(-1).messages[0].standard,'DVB-T2');
    assert.equal($('dvb-channel').children,options);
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

test('Suchworker erkennt das DVB-T2-I/Q-Signal automatisch und gezielt, aber nicht als DVB-T',()=>{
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
        assert.deepEqual(messages.map(m=>m.detected),standard==='DVB-T'?[]:['DVB-T2']);
        assert.equal(normalizePreferences({controls:{'dvb-standard':standard}}).controls['dvb-standard'],standard);
    }
});
