import test from 'node:test';
import assert from 'node:assert/strict';
import { getMode, modeParameters } from '@jtarrio/signals/demod/modes.js';
import { receiverBandwidths } from '../src/receiver-profiles.js';
import { filterWidth, selectBandwidth, setAnalogBandwidth, setFilterWidth, wireCustomWidth } from '../src/bandwidth.js';
import { normalizeFavorites } from '../src/favorites.js';
import { DigitalPassband } from '../src/digital-passband.js';
import { WfmReceiver } from '../src/wfm.js';
import { ReceiverAudio } from '../src/receiver.js';
import { KIWI_MODES, kiwiTuning } from '../src/kiwi-client.js';

const field = () => ({ ownerDocument:{ createElement:()=>({}) }, replaceChildren(...options) { this.options = options; } });

test('Jede Betriebsart hat mehrere Filterbreiten, Favoriten akzeptieren nur gueltige Werte', () => {
    for (const [mode, widths] of Object.entries(receiverBandwidths)) {
        const input = field();
        const width = selectBandwidth(input, mode, 7074000);
        assert.equal(input.disabled,false,mode);
        assert.ok(widths.includes(width),mode);
        assert.deepEqual(input.options.map(o=>Number(o.value)), widths);
        assert.deepEqual(widths, [...new Set(widths)].sort((a,b)=>a-b));
        for (const rxBandwidth of widths) {
            const row = {mode,hz:7010000,name:'Station',rxBandwidth};
            assert.deepEqual(normalizeFavorites([row]),[row]);
            assert.equal(selectBandwidth(input,mode,row.hz,rxBandwidth),rxBandwidth);
            if (KIWI_MODES.includes(mode)) {
                const current = selectBandwidth(input, mode, row.hz, rxBandwidth, true);
                assert.ok(current >= 1 && current <= input.filterRange.max);
                assert.ok(input.options.some(o=>Number(o.value)===current));
                assert.equal(input.disabled,false);
            }
        }
        assert.equal(normalizeFavorites([{mode,hz:97000000,name:'Test',rxBandwidth:99999999}])[0].rxBandwidth,undefined);
    }
    assert.equal(selectBandwidth(field(),'WBFM',97000000),150000);
    assert.equal(selectBandwidth(field(),'RTTY',147320),250);
    assert.equal(selectBandwidth(field(),'RTTY',147320,500),500);
    assert.equal(selectBandwidth(field(),'SSTV',14230000),3000);
    assert.equal(selectBandwidth(field(),'SSTV',433400000),15000);
    assert.match(kiwiTuning(77500,'DCF77',500),/low_cut=350 high_cut=850/);
    assert.match(kiwiTuning(293500,'DGNSS',1000),/low_cut=100 high_cut=1100/);
});

function tone(rate, hz, size = 16384) {
    const omega = 2*Math.PI*hz/rate;
    return [Float32Array.from({length:size}, (_,i)=>Math.cos(omega*i)),
        Float32Array.from({length:size}, (_,i)=>Math.sin(omega*i))];
}

test('Alle Betriebsarten erlauben freie Filter ab 1 Hz unabhaengig von den Richtwerten', () => {
    const input = Object.assign(field(), {id:'bandwidth'});
    for (const mode of Object.keys(receiverBandwidths)) {
        const hz = 7100000;
        const auto = selectBandwidth(input,mode,hz);
        assert.equal(input.filterRange.min,1,mode);
        assert.equal(setFilterWidth(input,0),1,mode);
        assert.equal(filterWidth(input),1,mode);
        assert.equal(setFilterWidth(input,'auto'),auto,mode);
        for (const rxBandwidth of [1,37,600,1800,3600,12500,150000]) {
            assert.equal(selectBandwidth(input,mode,hz,rxBandwidth),rxBandwidth,mode);
            const preset = {hz,mode,name:'Station',rxBandwidth};
            assert.deepEqual(normalizeFavorites([preset]),[preset]);
            assert.ok(input.options.some(o=>o.value===String(rxBandwidth) && !o.disabled),mode);
        }
        for (const rxBandwidth of [0,-5,1.3,NaN]) {
            assert.equal(normalizeFavorites([{mode,hz,name:'Station',rxBandwidth}])[0].rxBandwidth,undefined);
        }
    }
    assert.equal(selectBandwidth(input,'DAB',200000000,1800000,false,600000),600000);
    assert.equal(selectBandwidth(input,'DVB',500000000,8000000,false,5000000),5000000);
    assert.equal(selectBandwidth(input,'DAB',200000000,null,false,8000000,5000000),2048000);
    assert.equal(selectBandwidth(input,'SSTV',14230000,800000,false,1024000),512000);
    assert.equal(selectBandwidth(input,'SSTV',433400000,800000,false,1024000),800000);
});

test('WFM erlaubt manuell 10 kHz, Auto bleibt bei 150 kHz', () => {
    const input = Object.assign(field(), {id:'bandwidth'});
    const hz = 99500000;
    assert.equal(selectBandwidth(input,'WBFM',hz),150000);
    assert.equal(input.filterRange.min,1);
    assert.equal(setFilterWidth(input,10000),10000);
    assert.equal(filterWidth(input),10000);
    assert.equal(input.options.find(o=>o.value==='10000').textContent,'10 kHz (AM / DRM)');
    assert.equal(selectBandwidth(input,'WBFM',hz,10000),10000);
    assert.equal(setFilterWidth(input,'auto'),150000);

    for (const useFftFilter of [true,false]) {
        const rate = 2048000;
        const params = modeParameters(getMode('WBFM'));
        setAnalogBandwidth(params,10000);
        const rx = new WfmReceiver(rate,48000,params.mode,{useFftFilter});
        for (const offset of [1000,15000]) {
            const [i,q] = tone(rate,offset,32768);
            rx.demodulate(i.slice(),q.slice(),0);
            const result = rx.demodulate(i,q,0);
            const power = result.snr * 10000 / rx.rate;
            assert.ok(offset === 1000 ? power > .95 : power < .001);
            assert.ok(result.left.length && result.left.every(Number.isFinite));
        }
    }
});

test('WFM unterdrueckt Traeger bei ±85 kHz mit 120 kHz, laesst sie bei 200 kHz durch', () => {
    const rate = 2048000;
    for (const hz of [-85000,85000]) {
        const params = modeParameters(getMode('WBFM'));
        const rx = new WfmReceiver(rate,48000,params.mode,{useFftFilter:true});
        const power = width => {
            setAnalogBandwidth(params,width);
            rx.setMode(params.mode);
            const [I,Q] = tone(rate,hz,32768);
            rx.demodulate(I,Q,0);
            const result = rx.demodulate(I,Q,0);
            assert.ok(result.left.length && result.left.every(Number.isFinite));
            return result.snr * width / rx.rate;
        };
        assert.ok(power(200000) > .95);
        assert.ok(power(120000) < .001);
        assert.ok(power(200000) > .95);
    }
    const audio = new ReceiverAudio({}, { sampleRate:48000, play() {} });
    const params = modeParameters(getMode('WBFM'));
    setAnalogBandwidth(params,180000);
    params.setStereo(false);
    audio.setMode(params.mode);
    assert.equal(audio.getMode().bandwidth,180000);
});

test('DAB- und DVB-Filter erhalten die Blockgrenzen und den Zustand bis zur Paketluecke', () => {
    for (const [rate,width] of [[2048000,1536000],[8000000,7500000]]) {
        const run = (frequency, split, selected = width) => {
            const f = new DigitalPassband();
            const [I,Q] = tone(rate,frequency);
            f.set(rate,selected);
            f.process(I.subarray(0,split),Q.subarray(0,split));
            f.set(rate,selected);
            f.process(I.subarray(split),Q.subarray(split));
            f.reset();
            const z = new Float32Array(10);
            f.process(z,new Float32Array(10));
            assert.ok(z.every(v=>v===0));
            return [I,Q];
        };
        const power = frequency => {
            const [I,Q]=run(frequency,129);
            return I.slice(-1024).reduce((sum,sample,k)=>sum+sample**2+Q[Q.length-1024+k]**2,0)/1024;
        };
        assert.ok(power(width/4) > .99);
        assert.ok(Math.abs(power(width/2)-.5) < .001);
        assert.ok(power(rate*.498) < .001);
        assert.deepEqual(run(width/2,31),run(width/2,16384));
        assert.deepEqual(run(width/2,31,rate),tone(rate,width/2));
    }
});

test('AM ueber 25 kHz nimmt einen modulierten Traeger bei +62 kHz auf und filtert vor der Audioausgabe',()=>{
    const sampleRate=1024000, outputRate=48000;
    const blockSize=51200;
    const I=new Float32Array(blockSize),Q=new Float32Array(blockSize);
    for(let i=0;i<blockSize;i++) {
        const angle=2*Math.PI*i/sampleRate;
        const level=1+.4*Math.sin(angle*1000);
        I[i]=.01+level*Math.cos(angle*62000);
        Q[i]=level*Math.sin(angle*62000);
    }
    const audio = new ReceiverAudio({'cw-tone':600}, {sampleRate:outputRate,play(){}});
    audio.setSampleRate(sampleRate);
    function measure(width) {
        const params=modeParameters(getMode('AM'));
        setAnalogBandwidth(params,width);
        audio.setMode(params.mode);
        assert.equal(audio.getMode().bandwidth,width);
        let result;
        for(let i=0;i<6;i++) result=audio.demod.demodulate(I.slice(),Q.slice(),0);
        assert.ok(Math.abs(result.left.length-2400)<=1);
        assert.ok(result.left.every(Number.isFinite));
        const signal=result.left.reduce((a,x,i)=>a+x*Math.sin(2*Math.PI*i/48),0);
        const quadrature=result.left.reduce((a,x,i)=>a+x*Math.cos(2*Math.PI*i/48),0);
        return Math.hypot(signal,quadrature)/result.left.length;
    }
    assert.ok(measure(180000)>.15);
    assert.ok(measure(50000)<.02);
    assert.ok(measure(25000)<.02);
});

test('Freie Breite in Hz ueberlebt Favoriten, Geraetegrenzen begrenzen die Auswahl',()=>{
    const input=field(), value=42651;
    assert.equal(selectBandwidth(input,'AM',999000,value,false,2400000),value);
    assert.equal(input.filterRange.max,2400000);
    assert.equal(Number(input.options.at(-1).value),value);
    const item={mode:'AM',hz:999000,name:'Breit',rxBandwidth:value};
    assert.deepEqual(normalizeFavorites([item]),[item]);
    assert.equal(selectBandwidth(input,'AM',999000,3000000,false,1024000),1024000);
    assert.equal(selectBandwidth(input,'USB',7100000,800000,false,1024000),512000);
    assert.equal(selectBandwidth(input,'AM',999000,180000,true),11998);
});

test('Kontextmenue behaelt in allen Betriebsarten dieselben Filterbreiten und genau einen freien Wert',()=>{
    const input=field();
    input.id='bandwidth';
    const numeric=()=>input.options.map(row=>Number(row.value)).filter(Number.isFinite);
    selectBandwidth(input,'AM',7100000);
    const presets=numeric();
    assert.deepEqual(presets,[...new Set(presets)].sort((a,b)=>a-b));
    const labels=()=>input.options.slice(1,-1).map(item=>item.textContent);
    const expected=labels();
    for (const label of ['600 Hz (CW)','1,8 kHz (SSB)','3,6 kHz (SSB / AM)','150 kHz (WFM)']) assert.ok(expected.includes(label));
    assert.equal(expected.filter(name=>name.includes('WFM')).length,1);
    for (const mode of Object.keys(receiverBandwidths)) {
        const standard=selectBandwidth(input,mode,7100000);
        assert.deepEqual(numeric(),presets,mode);
        assert.deepEqual(labels(),expected);
        assert.equal(input.value,'auto');
        assert.equal(filterWidth(input),standard);
        for (const option of input.options.slice(1,-1)) {
            const hz=Number(option.value);
            assert.equal(option.disabled,hz<input.filterRange.min || hz>input.filterRange.max);
            if (hz===standard) assert.equal(option.disabled,false);
        }
        const custom=receiverBandwidths[mode][0]+1;
        setFilterWidth(input,custom);
        const active=input.filterRange.current;
        assert.ok(active);
        for(let i=1;i<=29;i++) setFilterWidth(input,custom+i);
        assert.equal(input.filterRange.current,active);
        assert.deepEqual(numeric(),[...presets,custom+29]);
        assert.equal(input.value,String(custom+29));
        assert.equal(input.options.at(-1).value,'custom');
        assert.equal(normalizeFavorites([{mode,hz:7100000,name:'Filter',rxBandwidth:custom+29}])[0].rxBandwidth,custom+29);
        setFilterWidth(input,'auto');
        assert.deepEqual(numeric(),presets);
    }
    selectBandwidth(input,'AM',7100000,null,true);
    assert.deepEqual(numeric(),presets);
    assert.ok(input.options.find(o=>o.value==='150000').disabled);
    assert.ok(!input.options.find(o=>o.value==='3600').disabled);
});

test('Wechsel von LSB und USB zu AM stellt von 3,6 auf 6 kHz um und beruecksichtigt Senderbreiten',()=>{
    const input=Object.assign(field(),{id:'bandwidth'});
    const ssb=[1800,2400,3000,3600];
    const am=[3600,6000,9000,10000];
    for (const mode of ['USB','LSB','AM']) {
        const auto=mode==='AM' ? 6000 : ssb.at(-1);
        assert.equal(selectBandwidth(input,mode,7100000),auto);
        assert.equal(input.options[0].textContent,mode==='AM' ? 'Auto (6 kHz)' : 'Auto (3,6 kHz)');
        for (const [label,values] of [['SSB',ssb],['AM',am]]) {
            assert.deepEqual(input.options.filter(o=>o.textContent.includes(label)).map(o=>Number(o.value)),values);
        }
        assert.equal(selectBandwidth(input,mode,7100000,1800),1800);
        assert.equal(setFilterWidth(input,'auto'),auto);
    }
    for (const kiwi of [false,true]) for (const mode of ['USB','LSB']) {
        assert.equal(selectBandwidth(input,mode,7100000,2400,kiwi),2400);
        assert.equal(selectBandwidth(input,'AM',7100000,null,kiwi),6000);
        assert.equal(input.value,'auto');
        assert.equal(selectBandwidth(input,mode,7100000,null,kiwi),3600);
    }
    assert.equal(selectBandwidth(input,'AM',7200000,null,false,Infinity,9000),9000);
    assert.equal(selectBandwidth(input,'LSB',7100000,null,false,5000),2500);
});

test('Freie Breiten bleiben im Menue und in Favoriten nutzbar, Auto entfernt nur den Zusatzwert',()=>{
    for (const [mode,width] of [['USB',2700],['LSB',3200],['AM',4500]]) {
        const input=Object.assign(field(),{id:'bandwidth'});
        const favorite=Object.assign(field(),{id:'favorite-bandwidth'});
        for (const menu of [input,favorite]) {
            selectBandwidth(menu,mode,7100000);
            assert.ok(!menu.options.some(item=>Number(item.value)===width));
            assert.equal(setFilterWidth(menu,width),width);
            assert.equal(filterWidth(menu),width);
            assert.equal(menu.options.filter(item=>Number(item.value)===width).length,1);
            assert.equal(menu.options.at(-1).value,'custom');
        }
        assert.equal(normalizeFavorites([{mode,hz:7100000,name:'Manuell',rxBandwidth:width}])[0].rxBandwidth,width);
        assert.equal(setFilterWidth(input,'auto'),mode==='AM' ? 6000 : 3600);
        assert.ok(!input.options.some(item=>Number(item.value)===width));
    }
});

test('Bei AM begrenzt nur die verfuegbare Empfangsbreite die freie Eingabe',()=>{
    const input=Object.assign(field(),{id:'bandwidth'});
    for (const [kiwi,capacity] of [[false,200000],[false,1024000],[false,8000000],[true,11998],[true,19998]]) {
        selectBandwidth(input,'AM',7100000,null,kiwi,capacity);
        assert.equal(input.filterRange.max,capacity);
        assert.equal(setFilterWidth(input,capacity-1),capacity-1);
        assert.equal(setFilterWidth(input,capacity+1),capacity);
        assert.equal(setFilterWidth(input,'auto'),6000);
    }
});

test('KiwiSDR graut nur Breiten oberhalb des nutzbaren Empfangsbereichs aus',()=>{
    const input=Object.assign(field(),{id:'bandwidth'});
    for (const mode of ['USB','LSB','AM']) {
        selectBandwidth(input,mode,7100000,null,true);
        const limit=mode==='AM' ? 11998 : 5999;
        assert.equal(input.filterRange.max,limit);
        for (const hz of [3600,6000,9000,10000,12500]) {
            assert.equal(input.options.find(item=>Number(item.value)===hz).disabled,hz>limit);
        }
    }
});

test('Auto, Richtwert und freies Ziehen behalten die Senderbreite und beachten die Empfaengergrenze',()=>{
    const input=Object.assign(new EventTarget(),field(),{id:'bandwidth'});
    wireCustomWidth(input);
    const choose=value=>{
        input.value=value;
        input.dispatchEvent(new Event('change'));
        return filterWidth(input);
    };
    assert.equal(selectBandwidth(input,'AM',6150000,null,false,Infinity,9000),9000);
    assert.equal(input.options[0].textContent,'Auto (9 kHz)');
    assert.equal(choose('3600'),3600);
    assert.equal(input.filterRange.mode,'AM');
    assert.equal(choose('12500'),12500);
    assert.equal(input.filterRange.mode,'AM');
    assert.equal(setFilterWidth(input,7421),7421);
    assert.equal(choose('auto'),9000);
    assert.equal(input.value,'auto');
    assert.ok(!input.options.some(o=>o.value==='7421'));
    assert.equal(selectBandwidth(input,'AM',6150000,null,true,10000,12500),10000);
    assert.equal(input.options[0].textContent,'Auto (10 kHz)');
    assert.equal(choose('3600'),3600);
    assert.equal(choose('auto'),10000);
});

test('Schmale und breite Kanaele liefern in allen analogen Betriebsarten endliche Audiodaten bei 48 kHz',()=>{
    const audio=new ReceiverAudio({'cw-tone':600},{sampleRate:48000,play(){}});
    audio.setSampleRate(2400000);
    for(const mode of ['AM','NBFM','WBFM','CW','USB','LSB']) {
        for(const width of [1,37,40000,300000,1200000]) {
            const params=modeParameters(getMode(mode));
            setAnalogBandwidth(params,width);
            audio.setMode(params.mode);
            const [i,q]=tone(2400000,1250,120000);
            const {left,right}=audio.demod.demodulate(i,q,0);
            assert.ok(left.every(Number.isFinite) && right.every(Number.isFinite),mode);
            assert.ok(Math.abs(left.length-2400)<=2,mode+' '+width+' '+left.length);
        }
    }
});
