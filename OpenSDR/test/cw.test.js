import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../public/world-stations.json' with { type:'json' };
import { AudioFilterProcessor } from '../src/audio-filter.js';
import { fixedAudioFilterFavorites } from '../src/audio-filter-presets.js';
import { AnalogCore } from '../src/analog-core.js';
import { worldRows } from '../src/world-stations.js';
import { NdbIdentification } from '../src/cw/ndb.js';
import { initCw } from '../src/cw/view.js';
import { CwDecoder } from '../src/cw/decoder.js';
import { MorseTiming } from '../src/cw/timing.js';

// Unabhaengige, deterministische Testvektoren in kleinen PCM-Bloecken.
function keyed(pattern,{ rate=48000,wpm=20,hz=600,level=.32,noise=0,jitter=0,tail=1.1,block=757,
    space=1,letterSpace=3,wordSpace=7,restart=false,gain }={},send) {
    let seed=1, phase=0, offset=0, pos=0;
    const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2147483648-1);
    const samples=new Float32Array(block);
    const part=(seconds, on)=>{
        const n=Math.round(rate*seconds);
        if (on && restart) phase=0;
        for(let i=0;i<n;i++) {
            phase+=2*Math.PI*hz/rate;
            samples[offset++]=noise*random()+(on ? level*(gain ? gain(pos/rate) : 1)*Math.cos(phase) : 0);
            pos++;
            if(offset===block) {send(samples);offset=0;}
        }
    };
    const duration=units=>units*1.2/wpm*(1+jitter*random());
    part(.16,false);
    for(const [i,word] of pattern.split(' / ').entries()){
        if(i)part(duration(wordSpace),false);
        for(const [j,letter] of word.split(' ').entries()){
            if(j)part(duration(letterSpace),false);
            for(const [k,symbol] of [...letter].entries()){
                if(k)part(duration(space),false);
                part(duration(symbol==='.'?1:3),true);
            }
        }
    }
    part(tail,false);
    if(offset)send(samples.subarray(0,offset));
}

function decode(pattern,opts={}) {
    let text='';
    const words=[];
    const decoder=new CwDecoder(opts.rate??48000,{...opts,onText:s=>text+=s,onWord:w=>words.push(w)});
    keyed(pattern,opts,s=>decoder.push(s));
    return {text,words,quality:decoder.quality,wpm:decoder.wpm,frequency:decoder.frequency};
}

const lhr = '.-.. .... .-.';
const cq = '-.-. --.- / -.. . / ... .- --.-';

// Empfangskette von den I/Q-Werten ueber den AM- oder CW-Demodulator bis zum Decoder.
function throughReceiver({am=false,noise=.001,hz=1020,level=.32,tone=600,bandwidth=am?6000:250}={}) {
    const core = new AnalogCore();
    const config = {
        rate:240000,outputRate:48000,controls:{'cw-tone':tone},
        mode:{scheme:am?'AM':'CW',squelch:0,bandwidth},rdsEnabled:false
    };
    let text='';
    const decoder = new CwDecoder(config.outputRate,{tone,bandwidth,ndb:am,onText:s=>text+=s});
    keyed(am?lhr:cq,{rate:config.rate,hz:am?hz:0,wpm:am?7:20,level,noise,block:12000},I=>{
        if (am) for (let i=0;i<I.length;i++) I[i]+=.45;
        const Q = new Float32Array(I.length);
        const pcm = core.process({config,block:{I,Q,frequency:am?337000:17200}}).left;
        decoder.push(pcm);
    });
    return text;
}

const rows = worldRows({...data, air:[], sat:[]});

test('CW ermittelt Tempo, Punkte, Striche und Wortpausen auch bei unruhiger Tastung', () => {
    for (const wpm of [5,7,12,20,30,40,50]) {
        const result = decode(cq,{ wpm, hz:623, noise:.06, jitter:.06 });
        assert.equal(result.text,'CQ DE SAQ',String(wpm));
        assert.ok(Math.abs(result.wpm-wpm) <= 2);
        assert.ok(result.quality > 65 && result.quality <= 100);
    }
    assert.equal(decode('... --- ... / - . ... -',{wpm:7}).text,'SOS TEST');
});

test('Andere Tonhoehe, Abtastraten und Blockgrenzen, Rufzeichen und Satzzeichen', () => {
    for (const rate of [12000,44100,48000]) {
        const result = decode('-.. -... ----- -.-- . -..-. .--. / ..... ----. ----. ..--..',
            { rate,hz:883,tone:850,noise:.08,jitter:.06,wpm:21 });
        assert.equal(result.text,'DB0YE/P 599?');
        assert.ok(Math.abs(result.frequency-883) < 4);
    }
});

test('Schmales CW-Filter, versetzter Ton, Fading und kurze Handtastpausen', () => {
    // Synthetisches Testsignal mit Versatz wie im Empfangsbeispiel auf 7,0019 MHz.
    // Die Testdaten enthalten weder die private Aufnahme noch deren Klartext.
    for (const hz of [507,693]) {
        const result = decode(cq+' / '+cq,{hz,tone:600,bandwidth:50,wpm:16,noise:.03,jitter:.06,
            space:.56,letterSpace:2.3,wordSpace:5.7,gain:t=>.15+.85*Math.cos(.92*t)**2});
        assert.equal(result.text,'CQ DE SAQ CQ DE SAQ');
        assert.ok(Math.abs(result.frequency-hz)<4);
    }
    assert.equal(decode(cq,{hz:930,bandwidth:50}).text,'');
});

test('Schnelle CW-Tastung mit neu einsetzender Phase bei jedem Zeichen', () => {
    for (const rate of [12000,44100,48000]) {
        const result = decode(cq,{rate,hz:693,bandwidth:50,wpm:40,restart:true,jitter:.06,noise:.07});
        assert.equal(result.text,'CQ DE SAQ');
    }
});

// Viele unabhaengige, dicht benachbarte Toene bilden Schmalbandrauschen.
// Der Pegel schwankt auch ohne Tastung. Das Rauschen laeuft in den Pausen weiter.
function bandNoise(rate, width, seconds) {
    let seed=1;
    const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2147483648-1);
    const audio=new Float32Array(seconds*rate);
    for (let j=0;j<96;j++) {
        const omega=2*Math.PI*(600+width*random()/2)/rate, phase=random()*Math.PI;
        const c=Math.cos(omega), s=Math.sin(omega);
        let x=Math.cos(phase), y=Math.sin(phase);
        for (let i=0;i<audio.length;i++) {
            audio[i]+=.01*x;
            const next=x*c-y*s;
            y=y*c+x*s;
            x=next;
        }
    }
    return audio;
}

test('CW gibt bei schmalbandigem Rauschen auch nach dem letzten Zeichen keinen Text aus', () => {
    const rate=12000;
    for (const width of [50,100,250,500]) {
        const audio=bandNoise(rate,width,8);
        let text='';
        const decoder=new CwDecoder(rate,{bandwidth:width,onText:s=>text+=s});
        decoder.push(audio);
        assert.equal(text,'',String(width));
        assert.equal(decoder.quality,0);
        let pos=0;
        keyed('... --- ...',{rate,level:.57,tail:0},block=>{
            for (const sample of block) audio[pos++]+=sample;
        });
        decoder.push(audio);
        assert.equal(text,'SOS',String(width));
        assert.equal(decoder.quality,0);
    }
});

test('Eine einzelne Tonspitze startet die CW-Ausgabe nicht, die folgende Rufzeichenfolge bleibt vollstaendig', () => {
    let text='';
    const decoder=new CwDecoder(48000,{onText:s=>text+=s});
    keyed('.',{tail:1.5},block=>decoder.push(block));
    assert.equal(text,'');
    assert.equal(decoder.quality,0);
    keyed(cq,{},block=>decoder.push(block));
    assert.equal(text,'CQ DE SAQ');
});

test('Unsichere CW-Folge einmal markieren und nicht als NDB bestaetigen', () => {
    let output='';
    const timing=new MorseTiming(false,s=>output+=s);
    const words=[];
    timing.onWord=w=>words.push(w);
    for (const [i,clarity] of [1,1,1,.15,.2,1].entries()) {
        const start=i*240;
        timing.mark(start,start+60,clarity);
        timing.silence(start+200);
    }
    timing.silence(1900);
    assert.equal(output,'EEE…E');
    assert.equal(words.length,1);
    assert.match(words[0],/�/);
});

test('AM-Kennung in beiden Tonbereichen einschliesslich der Toleranzen', () => {
    for (const hz of [375,400,425,970,1020,1070]) {
        const result = decode(lhr+' / '+lhr,{ndb:true,hz,noise:.07,jitter:.07,wpm:7});
        assert.deepEqual(result.words,['LHR','LHR'],String(hz));
        assert.ok(Math.abs(result.frequency-hz) < 3);
        assert.equal(result.wpm,7);
    }
    for (const hz of [600,1200]) assert.equal(decode(lhr,{ndb:true,hz,wpm:7}).text,'');
});

test('Ueber die echte AM- und CW-Demodulation, einschliesslich Rauschen vor dem ersten Zeichen', () => {
    for (const hz of [400,1020]) assert.equal(throughReceiver({am:true,hz}),'LHR');
    for (const bandwidth of [25,50,250,500]) {
        assert.equal(throughReceiver({tone:850,bandwidth,level:.01,noise:.05}),'CQ DE SAQ');
        assert.equal(throughReceiver({bandwidth,level:0,noise:.03}),'');
    }
    assert.equal(throughReceiver({am:true,level:0,noise:.05}),'');
});

test('Stille, Dauerton und unvollstaendige Kennungen', () => {
    assert.equal(decode(cq,{level:0}).text,'');
    assert.equal(decode(lhr,{ndb:true,wpm:7,tail:3}).quality,0);
    assert.equal(decode('-',{wpm:3,tail:3}).text,'');
    const invalid = decode('------ '+lhr,{ndb:true,wpm:7,hz:400});
    assert.ok(!invalid.words.includes('LHR'));
});

test('NDB nur aus empfangener Kennung und Frequenz, mehrere moegliche Standorte bleiben erhalten', () => {
    const ndb = new NdbIdentification(337000);
    assert.equal(ndb.accept('LH',2000,rows,true),undefined);
    assert.deepEqual(ndb.accept('LHR',8000,rows,true),{id:'LHR',confirmed:true,sites:['Lahr · DE']});
    assert.deepEqual(new NdbIdentification(392000).accept('LHR',1000,rows,true).sites,['Lockhart River · AU']);
    assert.equal(new NdbIdentification(338000).accept('LHR',1000,rows,true),undefined);
    const test = {nav:'NDB',khz:337,station:'Z9 NDB-DME',country:'AA'};
    assert.deepEqual(ndb.accept('Z9',13000,[test,{...test,country:'BB'}],true).sites,['AA','BB']);
    assert.equal(new NdbIdentification(7020000).accept('LHR',1000,rows,false),undefined);
});

test('Unbekannte AM-Kennung erst nach Wiederholung, keine beliebigen CW-Kurzwoerter', () => {
    const ndb = new NdbIdentification(337000);
    assert.equal(ndb.accept('XX',1000,[],true),undefined);
    assert.equal(ndb.accept('XX',45000,[],true),undefined);
    assert.deepEqual(ndb.accept('XX',55000,[],true),{id:'XX',confirmed:false,sites:[]});
    assert.equal(ndb.accept('XX',65000,[],false),undefined);
    const single = [{nav:'NDB',khz:337,station:'A NDB',country:'DE'}];
    assert.equal(ndb.accept('A',70000,single,true),undefined);
    assert.equal(ndb.accept('A',75000,single,true).confirmed,true);
});

function panel(t) {
    t.mock.timers.enable({apis:['setTimeout']});
    const nodes = {};
    const $ = id => nodes[id] ??= {
        id, hidden:true, dataset:{}, textContent:'', scrollTop:0,scrollHeight:1,clientHeight:1,
        style:{ setProperty(name,value) { this[name]=value; } },
        setAttribute(name,value) { this[name]=value; },
        addEventListener(name,fn) { this[name]=fn; },
        focus() {}, querySelector(){return null;}
    };
    globalThis.document = $('document');
    globalThis.window = $('window');
    t.after(()=>{delete globalThis.window;delete globalThis.document;});
    let opens=0;
    const view=initCw({$,stations:()=>rows,onFirstText:()=>opens++});
    return {view,$,send:(pattern,opts={})=>keyed(pattern,opts,block=>view.receive(block,48000,0)),opens:()=>opens};
}

test('CW-Fenster und Qualitaetsbalken bleiben bei Rauschen im 100-Hz-Audiofilter inaktiv', t => {
    const {view,$,opens}=panel(t);
    const preset=fixedAudioFilterFavorites().find(item=>item.name==='CW 600 Hz (100 Hz)');
    const filter=new AudioFilterProcessor(48000,preset.filter);
    view.sync({playing:true,mode:'CW',hz:7020930,bandwidth:500},'kiwi');
    const audio=bandNoise(48000,500,4);
    for (let i=0;i<audio.length;i+=512) {
        const block=audio.subarray(i,i+512);
        view.receive(filter.process(block,block)[0],48000,0);
    }
    assert.equal(opens(),0);
    assert.equal($('cw-text').textContent,'');
    assert.equal($('cw-quality').textContent,'0 %');
});

test('CW-Fenster oeffnet einmal pro Empfang, abgelaufene Qualitaet, Leeren, Luecke, Stopp und Frequenzwechsel', t => {
    const {view,$,send,opens}=panel(t);
    const state={playing:true,mode:'CW',hz:17200};
    const meter=$('cw-quality'), text=$('cw-text');
    view.sync(state,'usb');
    send(cq);
    assert.equal(text.textContent,'CQ DE SAQ');
    assert.ok(Number(meter['aria-valuenow'])>75);
    assert.equal(meter.style['--rate-fill'],meter['aria-valuenow']+'%');
    assert.match($('cw-status').textContent,/20 WPM · 600 Hz/);
    t.mock.timers.tick(2600);
    assert.equal(meter.textContent,'0 %');
    send(cq);
    assert.equal(opens(),1);
    assert.equal(text.textContent,'CQ DE SAQ\nCQ DE SAQ');
    view.receive(new Float32Array(400),48000,1);
    assert.equal(meter.textContent,'0 %');
    $('cw-menu').hidden=false;
    $('cw-clear').click({});
    assert.equal(text.textContent,'');
    assert.ok($('cw-copy').disabled);
    send(cq);
    view.sync({...state,playing:false},'usb');
    send(cq);
    assert.equal(text.textContent,'CQ DE SAQ');
    assert.equal(meter.textContent,'0 %');
    view.sync({...state,hz:7010000},'usb');
    assert.equal(text.textContent,'');
});

test('NDB in AM bei manueller Abstimmung und expliziter Auswahl, kein Erraten aus dem Listeneintrag', t => {
    const {view,$,send,opens}=panel(t);
    const state={playing:true,mode:'AM',hz:337000};
    view.sync(state,'kiwi');
    assert.equal(view.ndb,false);
    send(lhr,{wpm:7,hz:600});
    assert.equal(opens(),0);
    send(lhr,{wpm:7,hz:1020});
    assert.equal(opens(),1);
    assert.equal(view.ndb,true);
    assert.equal($('cw-text').textContent,'LHR');
    assert.equal($('cw-caption').textContent,'NDB · LHR');
    assert.equal($('cw-site').textContent,'Lahr · DE');
    view.sync({...state,hz:392000,tunedStation:{nav:'NDB',station:'ZZ NDB'}},'kiwi');
    assert.equal(view.ndb,true);
    assert.equal($('cw-text').textContent,'');
    assert.equal($('cw-site').hidden,true);
    send(lhr+' / '+lhr,{wpm:7,hz:400});
    assert.equal($('cw-text').textContent,'LHR\nLHR');
    assert.equal($('cw-site').textContent,'Lockhart River · AU');
    assert.equal(opens(),2);
    view.sync({...state,mode:'RTTY'},'kiwi');
    assert.equal(view.ndb,false);
});

test('NDB mit getastetem Traeger im CW-Modus, Empfangswechsel trennt die Ausgaben', t => {
    const {view,$,send}=panel(t);
    const state={playing:true,mode:'CW',hz:337000};
    view.sync(state,'usb');
    send(lhr,{wpm:7,hz:600});
    assert.equal($('cw-caption').textContent,'NDB · LHR');
    assert.equal($('cw-text').textContent,'LHR');
    view.sync(state,'kiwi');
    assert.equal($('cw-text').textContent,'');
    assert.equal($('cw-site').hidden,true);
    assert.equal($('cw-quality').textContent,'0 %');
});
