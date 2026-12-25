import test from 'node:test';
import assert from 'node:assert/strict';
import { RttyDecoder, rttyProfiles, rttyProfile, dwdSignal, rttyTones, Ita2 } from '../src/rtty.js';
import { dxRows } from '../src/dx-cluster.js';
import { stationMode } from '../src/stations.js';
import { initRtty } from '../src/rtty-view.js';
import { AnalogCore } from '../src/analog-core.js';
import { DemoSource } from '../src/demo.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { AudioFilterProcessor, audioFilterSections, filterResponseDb } from '../src/audio-filter.js';
import { fixedAudioFilterFavorites, audioFilterFavoriteDetails, rttyPassband } from '../src/audio-filter-presets.js';
import { normalizePreferences } from '../src/preferences.js';

// Unabhaengige ITA2-Prueffolge mit Buchstaben- und Ziffernumschaltung.
const codes = [31,17,14,17,14,4,9,19,9,4,27,19,31,4,22,6,12,12,1,25,1,10,26,8,8,2,
    9,9,20,27,10,7,4,23,10,7,12,1,31,4,15,20,17,8,2,12,12,12,12,8,2];
const expected = 'ZCZC DWD 2 PINNEBERG\nDDH47 147,3 KHZ\nNNNN\n';
function samples(profile,rate,sign=1,offset=0,noise=0,stop=3,sequence=codes) {
    const bits = [1,1,1,1,1,1];
    for (const code of sequence) {
        bits.push(0,0);
        for (let i=0;i<5;i++) bits.push((code>>i)&1,(code>>i)&1);
        for (let i=0;i<stop;i++) bits.push(1);
    }
    bits.push(1,1,1,1);
    let phase = .2, seed = 41;
    return Float32Array.from({length:Math.floor(bits.length*rate/(2*profile.baud))},(_,n)=>{
        const bit = bits[Math.floor(n*2*profile.baud/rate)];
        phase += 2*Math.PI*(600+offset+sign*(bit-.5)*profile.shiftHz)/rate;
        seed = (1664525*seed+1013904223)>>>0;
        return .5*Math.sin(phase)+noise*(seed/4294967296-.5);
    });
}

test('ITA2 mit CR CR LF, FIGS und LTRS, Ziffern und Satzzeichen',()=>{
    const ita = new Ita2();
    assert.equal(codes.map(n=>ita.read(n)).join(''),expected);
    assert.equal([27,23,19,1,10,16,21,7,6,24,22,28,29,30,31,1].map(n=>ita.read(n)).join(''),'1234567890./=E');
});

test('RTTY erkennt beide Polaritaeten, abweichenden Takt, Blockgrenzen und 1,5 oder 2 Stoppbits',()=>{
    for (const p of rttyProfiles) for (const sign of [-1,1]) {
        const rate = sign>0 ? 11999.9375 : 48000;
        const signal = samples(p,rate,sign,sign*6,.16,sign>0 ? 3 : 4);
        const decoder = new RttyDecoder(rate,p);
        let text = '';
        for (let i=0;i<signal.length;i+=509) text += decoder.push(signal.subarray(i,i+509));
        assert.equal(text,expected,JSON.stringify({p,sign,text}));
        assert.equal(decoder.lock,sign);
    }
});

test('Amateurfunk-RTTY aus einem DX-Spot mit 45,45 Bd, normaler und invertierter Lage und versetztem Traeger',()=>{
    const now = Date.parse('2026-12-23T07:00:00Z');
    const [spot] = dxRows([{id:1,source:'cluster',callsign:'DL1ABC',frequency_mhz:14.085,mode:'RTTY',
        spotted_utc:new Date(now).toISOString()}],now);
    assert.equal(stationMode(spot),'RTTY');
    const profile = rttyProfile(spot.khz*1000);
    assert.equal(profile.baud,500/11);
    assert.equal(profile.shiftHz,170);
    // ITA2-Prueftext mit Wechsel zwischen Buchstaben und Ziffern im Rufzeichen.
    const call = [9,18,27,23,31,3,25,14,4];
    const payload = [31,14,23,4,14,23,4,9,1,4,...call,...call,27,16,24,24,4,22,22,23,31,4,15,8,2];
    const expected = 'CQ CQ DE DL1ABC DL1ABC 599 001 K\n';
    const preamble = [31,10,21,10,21,10,21,4];
    for (const [offset,shiftHz] of [[0,170],[85,170],[-85,170],[42,174]]) for (const sign of [-1,1]) {
        const rate = sign===1 ? 48000 : 11999.9375;
        const decoder = new RttyDecoder(rate,profile);
        const input = samples({baud:45.45,shiftHz},rate,sign,offset,.21,3,[...preamble,...payload,...payload]);
        const [audio] = new AudioFilterProcessor(rate,rttyPassband(profile).filter).process(input);
        let text = '';
        for (let i=Math.floor(.177*rate);i<audio.length;i+=509) text+=decoder.push(audio.subarray(i,i+509));
        assert.ok(text.endsWith(expected.repeat(2)),JSON.stringify({offset,shiftHz,sign,text}));
        assert.equal(decoder.lock,sign);
        assert.ok(Math.abs(decoder.meter.low-(600+offset-shiftHz/2))<.6);
        assert.ok(Math.abs(decoder.meter.high-(600+offset+shiftHz/2))<.6);
    }
});

test('Tonmessung zeigt nur empfangene Frequenzen und verwirft Stille, Rauschen und alte Werte',()=>{
    const rate=12000, profile=rttyProfiles[1], decoder=new RttyDecoder(rate,profile);
    const tones=()=>[decoder.meter.low,decoder.meter.high];
    const single=hz=>Float32Array.from({length:rate},(_,i)=>.3*Math.sin(2*Math.PI*i*hz/rate));
    assert.deepEqual(tones(),[null,null]);
    decoder.push(single(693.25));
    assert.equal(decoder.meter.low,null);
    assert.ok(Math.abs(decoder.meter.high-693.25)<.1);
    decoder.push(single(520.75));
    assert.equal(decoder.meter.high,null);
    assert.ok(Math.abs(decoder.meter.low-520.75)<.1);
    decoder.push(new Float32Array(rate));
    assert.deepEqual(tones(),[null,null]);
    let seed=5;
    const noise=Float32Array.from({length:rate*3},()=>((seed=(seed*16807)%2147483647)/2147483647)-.5);
    const [filtered]=new AudioFilterProcessor(rate,rttyPassband(profile).filter).process(noise);
    for(let i=0;i<filtered.length;i+=1200) {
        decoder.push(filtered.subarray(i,i+1200));
        assert.deepEqual(tones(),[null,null]);
    }
});

test('RTTY-Qualitaet folgt der Tontrennung und sinkt bei ausbleibenden Zeichen bis auf null',()=>{
    for (const sign of [-1,1]) {
        const profile = dwdSignal(147300);
        const decoder = new RttyDecoder(12000,profile);
        assert.equal(decoder.quality,0);
        decoder.push(samples(profile,12000,sign));
        const strong = decoder.quality;
        assert.ok(strong>85 && strong<=100,String(strong));
        decoder.push(samples(profile,12000,sign,6,.7));
        const weak = decoder.quality;
        assert.ok(weak>0 && weak<strong,String(weak));
        decoder.push(new Float32Array(6600));
        assert.ok(decoder.quality>0 && decoder.quality<weak);
        decoder.push(new Float32Array(12000));
        assert.equal(decoder.quality,0);
        decoder.push(samples(profile,12000,-sign));
        assert.ok(decoder.quality>85);
    }
});

test('Lissajous zeigt die gemessene Drehung beider Toene bereits vor der Synchronisation',()=>{
    for (const profile of rttyProfiles) {
        for (const [index,hz] of rttyTones(profile).entries()) {
            for (const offset of [-10,0,10]) {
                const rate = index ? 11999.9375 : 48000;
                const decoder = new RttyDecoder(rate,profile);
                const tone = Float32Array.from({length:Math.floor(rate*.7)},(_,i)=>.45*Math.cos(2*Math.PI*(hz+offset)*i/rate));
                for (let i=0;i<tone.length;i+=509) decoder.push(tone.subarray(i,i+509));
                assert.equal(decoder.lock,0);
                for (const sign of [-1,1]) {
                    let xx=0, xy=0, yy=0, count=0;
                    decoder.scope.trace(sign,(x,y,dx,dy)=>{
                        assert.ok([x,y,dx,dy].every(Number.isFinite));
                        // Space ist senkrecht. Fuer die Winkelmessung zurueckdrehen.
                        if (index === (sign>0 ? 0 : 1)) [x,y]=[y,-x];
                        xx+=x*x; xy+=x*y; yy+=y*y; count++;
                    });
                    assert.ok(count>200);
                    const degrees = Math.atan2(2*xy,xx-yy)*90/Math.PI;
                    assert.ok(Math.abs(degrees-90*offset/profile.baud)<2,JSON.stringify({profile,hz,offset,degrees}));
                    if (!offset) assert.ok(yy/xx>.005 && yy/xx<.06);
                }
            }
        }
    }
});

test('Lissajous folgt beiden Symbolen und loescht alte Spuren bei Stille und Rauschen',()=>{
    const profile=dwdSignal(147300), decoder=new RttyDecoder(12000,profile);
    const axes = ()=>{
        let horizontal=0, vertical=0;
        decoder.scope.trace(1,(x,y)=>{
            if (Math.abs(x)>Math.abs(y)) horizontal++;
            else vertical++;
        });
        return [horizontal,vertical];
    };
    assert.deepEqual(axes(),[0,0]);
    decoder.push(samples(profile,12000));
    assert.ok(axes().every(count=>count>20));
    decoder.push(new Float32Array(12000));
    assert.deepEqual(axes(),[0,0]);
    let seed=5;
    decoder.push(Float32Array.from({length:12000},()=>((seed=(seed*16807)%2147483647)/2147483647)-.5));
    assert.deepEqual(axes(),[0,0]);
});

test('RTTY-Ausgabe zeigt Auto und Qualitaet, kopiert und leert per Kontextmenue',async t=>{
    const globals = {document:globalThis.document,window:globalThis.window,Option:globalThis.Option};
    const previous = Object.getOwnPropertyDescriptor(navigator,'clipboard');
    t.after(()=>{
        Object.assign(globalThis,globals);
        if (previous) Object.defineProperty(navigator,'clipboard',previous);
        else delete navigator.clipboard;
    });
    let copied, feedback, strokes = 0;
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{copied=text;}}});
    class Element extends EventTarget {
        dataset = {};
        labels = [{}];
        style = {setProperty(key,value){this[key]=value;}};
        setAttribute(key,value) { this[key]=value; }
        replaceChildren(...options) { this.options=options; this.value=options[0].value; }
        querySelector() { return null; }
        closest() { return null; }
        getContext() { return { setTransform(){}, clearRect(){strokes=0;}, beginPath(){}, moveTo(){}, lineTo(){strokes++;}, stroke(){} }; }
        getBoundingClientRect() { return {left:15,top:25}; }
        focus() { document.activeElement=this; }
        fire(type) { this.dispatchEvent(new Event(type)); }
    }
    globalThis.document = new Element();
    globalThis.window = Object.assign(new Element(),{innerWidth:600,innerHeight:500});
    globalThis.Option = function (textContent,value) { Object.assign(this,{textContent,value}); };
    const nodes = {}, $ = id=>nodes[id] ??= new Element();
    const menu = $('rtty-menu'), output = $('rtty-text'), meter = $('rtty-quality');
    Object.assign(menu,{hidden:true,offsetWidth:150,offsetHeight:64});
    $('rtty-scope').width = $('rtty-scope').height = 224;
    const readout = () => ['status','mark','space'].map(id=>$('rtty-'+id).textContent);
    const ticker = [];
    const profiles = [];
    let openings = 0;
    const view = initRtty({$,onFirstText(){openings++;},onProfile(p,saved){profiles.push({p,saved});},onText(text){ticker.push(text);},onReset(){ticker.length=0;},onCopy:(_,ok)=>{feedback=ok;}});
    const state = {mode:'RTTY',hz:147300,playing:true};
    view.sync(state,'usb');
    assert.equal($('rtty-profile').options[0].textContent,'Auto (50 Bd / 85 Hz)');
    assert.equal($('rtty-polarity').options[0].textContent,'Auto');
    assert.equal(meter.textContent,'0 %');
    assert.equal($('rtty-profile').labels[0].textContent,'Baud / Shift');
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    assert.equal(strokes,0);
    assert.equal($('rtty-polarity').labels[0].textContent,'Polarität');
    assert.match(meter.dataset.helpDetail,/Warte auf RTTY\nMark —\nSpace —/);
    view.receive(samples(view.profile,12000,-1),12000,0);
    assert.equal(output.textContent,'');
    assert.equal(meter.textContent,'0 %');
    assert.deepEqual(ticker,[]);
    assert.equal(strokes,0);
    assert.equal(openings,0,'Kein Aufklappen bei Moduswahl oder im Audiopfad');
    view.paint(100);
    assert.equal(openings,1);
    assert.ok(strokes>0);
    assert.deepEqual(readout(),['Synchron','557,5 Hz','642,5 Hz']);
    assert.equal($('rtty-status').dataset.sync,'true');
    assert.match(meter.dataset.helpDetail,/Synchron\nMark 557,5 Hz\nSpace 642,5 Hz/);
    assert.deepEqual(ticker,[expected]);
    assert.equal($('rtty-polarity').options[0].textContent,'Auto (Invertiert)');
    assert.ok(Number(meter['aria-valuenow'])>85);
    assert.equal(meter.style['--rate-fill'],meter['aria-valuenow']+'%');
    output.fire('contextmenu');
    assert.ok(!menu.hidden);
    $('rtty-copy').fire('click');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(copied,expected);
    assert.ok(menu.hidden && feedback);
    view.sync(state,'usb',false);
    assert.equal(strokes,0);
    assert.equal($('rtty-status').textContent,'Angehalten');
    assert.equal($('rtty-status').dataset.sync,'false');
    assert.equal(meter.textContent,'0 %');
    assert.equal($('rtty-polarity').options[0].textContent,'Auto');
    assert.match(meter.dataset.helpDetail,/Angehalten\nMark —\nSpace —/);
    assert.equal(output.textContent,expected);
    output.fire('contextmenu');
    $('rtty-clear').fire('click');
    assert.equal(output.textContent,'');
    assert.ok(menu.hidden && $('rtty-copy').disabled && $('rtty-clear').disabled);
    const select = $('rtty-profile');
    for (const [hz,mark,space] of [[147320,'622,5 Hz','537,5 Hz'],[147280,'662,5 Hz','577,5 Hz'],[147300,'642,5 Hz','557,5 Hz']]) {
        view.sync({...state,hz},'usb');
        assert.equal(select.value,'auto');
        assert.equal(select.options[0].textContent,'Auto (50 Bd / 85 Hz)');
        assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
        view.receive(samples(view.profile,12000,1,147300-hz),12000,0);
        view.paint(100);
        assert.deepEqual(readout(),['Synchron',mark,space]);
        assert.equal(profiles.length,1,'Kein erneutes Anwenden der Filter');
    }
    view.sync({...state,hz:147320},'usb');
    // Auch nach einem groesseren Sprung wieder auf die bekannte Mitte beziehen.
    view.sync({...state,hz:147400},'usb');
    view.sync({...state,hz:147320},'usb');
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    const autoSaved = view.snapshot();
    assert.deepEqual(autoSaved,{baud:50,shiftHz:85,auto:true,polarity:'auto',offsetHz:-20});
    select.value = '3';
    select.fire('change');
    $('rtty-polarity').value = 'reverse';
    $('rtty-polarity').fire('change');
    view.sync({...state,hz:147310},'usb');
    assert.equal(select.value,'3');
    assert.equal(view.profile,rttyProfiles[3]);
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    // Das Audio weicht absichtlich von der eingestellten HF und dem Profil ab.
    view.receive(samples({baud:75,shiftHz:174},12000,-1,7.5),12000,0);
    view.paint(100);
    assert.deepEqual(readout(),['Synchron','520,5 Hz','694,5 Hz']);
    view.paint(1400);
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    const manual = view.snapshot();
    view.sync({...state,hz:147320},'usb',true,{select:true,saved:autoSaved});
    assert.equal(select.value,'auto');
    assert.equal($('rtty-polarity').value,'auto');
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    view.sync({...state,hz:147310},'usb',true,{select:true,saved:manual});
    assert.deepEqual(view.snapshot(),manual);
    assert.equal(profiles.at(-1).saved,manual);
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    $('rtty-polarity').value = 'auto';
    $('rtty-polarity').fire('change');
    view.sync({...state,hz:11039000},'usb',true,{select:true,bandwidthHz:500});
    assert.equal(profiles.at(-1).saved.bandwidthHz,500);
    assert.equal(view.profile.shiftHz,450);
    view.sync({...state,hz:11039000},'usb',true,{select:true});
    assert.match(meter.dataset.helpDetail,/Mark —\nSpace —/);
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    $('rtty-polarity').value = 'reverse';
    $('rtty-polarity').fire('change');
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
    $('rtty-polarity').value = 'auto';
    $('rtty-polarity').fire('change');
    view.receive(samples(view.profile,12000),12000,0);
    view.receive(samples(view.profile,12000),12000,1);
    view.paint(200);
    assert.deepEqual(readout(),['Synchron','825 Hz','375 Hz']);
    assert.equal(output.textContent,expected.repeat(2));
    assert.deepEqual(ticker,[expected]);
    view.receive(samples(view.profile,12000),12000,1);
    view.paint(210);
    assert.equal(output.textContent,expected.repeat(2));
    view.sync({...state,hz:11039000},'usb',false);
    assert.equal(output.textContent,expected.repeat(3));
    view.sync({...state,hz:14085000},'usb');
    assert.equal(select.options[0].textContent,'Auto (50 Bd / 450 Hz)');
    select.value='2'; select.fire('change');
    select.value='auto'; select.fire('change');
    assert.equal(view.profile,rttyProfiles[1]);
    const before = openings;
    view.receive(new Float32Array(512),12000,false);
    view.paint(200);
    assert.equal(openings,before,'Stille oeffnet das Fenster nicht');
    view.receive(samples(view.profile,12000),12000,false);
    view.paint(300);
    assert.equal(openings,before+1);
    view.receive(samples(view.profile,12000),12000,false);
    view.paint(400);
    assert.equal(openings,before+1,'Keine erzwungene Oeffnung beim naechsten Text');
    assert.deepEqual(readout(),['Synchron','685 Hz','515 Hz']);
    view.receive(new Float32Array(512),12000,true);
    view.paint(500);
    assert.equal(openings,before+1);
    view.receive(samples(view.profile,12000),12000,false);
    view.paint(600);
    assert.equal(openings,before+2,'Bei neuem Signal wieder aufklappen');
    view.receive(new Float32Array(512),12000,true);
    view.paint(700);
    assert.deepEqual(readout(),['Warte auf RTTY','—','—']);
});

test('DDH47 findet beim Einstieg mitten im Text die richtige Polaritaet',()=>{
    const p = dwdSignal(147300);
    for (const sign of [-1,1]) {
        const input = samples(p,12000,sign,6,.25);
        for (const bit of [27,64,108,162,170]) {
            const decoder = new RttyDecoder(12000,p);
            const text = decoder.push(input.subarray(bit*240));
            assert.ok(text.endsWith('147,3 KHZ\nNNNN\n'),text);
            assert.equal(decoder.lock,sign);
        }
    }
});

test('RTTY verwirft Stille, Dauertraeger und Rauschen und synchronisiert sich erneut',()=>{
    const p = dwdSignal(147300), decoder = new RttyDecoder(12000,p);
    const silence = new Float32Array(36000);
    assert.equal(decoder.push(silence),'');
    assert.equal(decoder.push(Float32Array.from(silence,(_,i)=>Math.sin(i*2*Math.PI*557.5/12000))),'');
    let seed=5;
    assert.equal(decoder.push(Float32Array.from(silence,()=>((seed=(seed*16807)%2147483647)/2147483647)-.5)),'');
    assert.equal(decoder.push(samples(p,12000)),expected);
    assert.equal(decoder.push(silence),'');
    assert.equal(decoder.lock,0);
    assert.equal(decoder.push(samples(p,12000,-1)),expected);
});

test('RTTY-Tonpaare und passende Audiofilter passen zu HF-Mitte, KiwiSDR und Empfaengerprofil',()=>{
    const p = dwdSignal(147300);
    assert.equal(kiwiTuning(147300,'RTTY',250,950),'SET mod=cw low_cut=475 high_cut=725 freq=146.700');
    assert.deepEqual(rttyTones(p),[557.5,642.5]);
    assert.deepEqual(rttyTones(dwdSignal(11039000)),[375,825]);
    assert.equal(normalizePreferences({mode:'RTTY',controls:{bandwidth:250}}).mode,'RTTY');
    for (const profile of rttyProfiles) {
        const presets = fixedAudioFilterFavorites(profile).filter(row=>row.name.startsWith('RTTY '));
        assert.equal(presets.length,2);
        const [passband,preset] = presets;
        assert.deepEqual(passband,rttyPassband(profile));
        const width = profile.shiftHz===85 ? 70 : 150;
        assert.equal(preset.name,'RTTY '+profile.shiftHz+' Hz (2 × '+width+' Hz)');
        assert.deepEqual(preset.filter.bands.map(b=>b.bandwidth),[width,width]);
        const sections = audioFilterSections(preset.filter);
        const tones = rttyTones(profile);
        assert.deepEqual(preset.filter.bands.map(b=>b.frequency),tones);
        for (const hz of tones) assert.ok(Math.abs(filterResponseDb(sections,hz)) < .03);
        assert.ok(filterResponseDb(sections,600)<-25);
        if (profile.shiftHz===85) assert.match(audioFilterFavoriteDetails(preset),/557,5 Hz[\s\S]+642,5 Hz/);
    }
});

test('Standardfilter erhaelt Start- und Stoppbits auch bei 20 Hz Verstimmung in allen Profilen',()=>{
    for (const p of rttyProfiles) {
        const {filter} = rttyPassband(p);
        assert.equal(filter.highpass.frequency,600-p.bandwidthHz/2);
        assert.equal(filter.lowpass.frequency,600+p.bandwidthHz/2);
        for (const offset of [-20,0,20]) {
            const rate=12000, decoder=new RttyDecoder(rate,p);
            const [pcm]=new AudioFilterProcessor(rate,filter).process(samples(p,rate,1,offset,.05));
            assert.equal(decoder.push(pcm),expected,JSON.stringify({p,offset}));
        }
    }
});

test('Testsignal durchlaeuft I/Q-Demodulation und RTTY nach dem Audiofilter',async()=>{
    const source = new DemoSource(()=>'RTTY');
    await source.setCenterFrequency(147300);
    await source.startReceiving();
    const core = new AnalogCore(), decoder = new RttyDecoder(48000,dwdSignal(147300));
    const config = { rate:1024000, outputRate:48000, controls:{'cw-tone':1050}, mode:{scheme:'CW',rtty:true,bandwidth:250},
        filter:rttyPassband(dwdSignal(147300)).filter, rdsEnabled:false };
    let text='';
    try {
        for (let i=0;i<92;i++) {
            source.nextAt = 0;
            const block = await source.readSamples(51200);
            const result = core.process({block,config});
            assert.ok(!('rtty' in result));
            text += decoder.push(result.left);
        }
        assert.match(text,/RYRY OPENSDR TEST 12345/);
    } finally { await source.close(); }
});
