import test from 'node:test';
import assert from 'node:assert/strict';
import { initRfControls } from '../src/rf-controls.js';
import { createRfZoom } from '../src/plot-zoom.js';
import { maxRfZoom, hardwareWidth, rtlWidths, channelSpan, tuningOffset, rateForWindow } from '../src/hardware-bandwidth.js';
import { FilteredRtlSource } from '../src/rtl-filter.js';
import { RSP_RATES, RTL_RATES } from '../src/rsp-usb.js';
import { initRfPassband } from '../src/rf-passband.js';
import { withAxisDom } from './helpers/axis-dom.js';
import { normalizePreferences } from '../src/preferences.js';

test('Auto deckt das Seitenband ab, eine feste Breite hat Vorrang, ZF-Versatz bleibt innerhalb des Filters',()=>{
    assert.equal(channelSpan('FT4/FT8',3000),6000);
    assert.equal(channelSpan('LSB',2800),5600);
    assert.equal(hardwareWidth('sdrplay',0,200000),200000);
    assert.equal(hardwareWidth('sdrplay',0,220000),300000);
    assert.equal(hardwareWidth('sdrplay',0,1536000),1536000);
    assert.equal(hardwareWidth('sdrplay',0,1750000),5000000);
    assert.equal(hardwareWidth('sdrplay',8000000,150000),8000000);
    assert.equal(hardwareWidth('rtl',0,150000),290000);
    assert.equal(hardwareWidth('rtl',200000,150000),290000);
    assert.equal(tuningOffset(10000000,200000,150000),0);
    assert.equal(tuningOffset(1024000,200000,200000),0);
    assert.equal(tuningOffset(2400000,600000,150000),75000);
    const controls={'usb-receiver':'sdrplay','hardware-bandwidth':'300000'};
    assert.equal(normalizePreferences({controls}).controls['hardware-bandwidth'],'300000');
    assert.equal(normalizePreferences({controls:{...controls,'hardware-bandwidth':'999'}}).controls['hardware-bandwidth'],'0');
});

test('Web RTL-SDR stimmt PLL und ZF gemeinsam ab und stellt das Filter nach Direct Sampling wieder her',async()=>{
    const writes=[], lo=[], ifs=[];
    let width=290000;
    const tuner={i2c:0x34, getIntermediateFrequency:()=>3570000,open:async()=>{},
        async _writeRegMask(...v){ writes.push(v); },
        async setFrequency(freq){ lo.push(freq+3570000);return freq; }};
    const dev={tuner,async _setIfFrequency(hz){ifs.push(hz);},
        async setCenterFrequency(hz){assert.equal(await tuner.setFrequency(hz),hz);} };
    const source=new FilteredRtlSource(dev,()=>width);
    const hz=99500000;
    await source.setCenterFrequency(hz);
    assert.deepEqual(writes,[[10,15,15],[11,231,239],[30,0,96]]);
    assert.equal(ifs[0],1925000);
    await source.setCenterFrequency(hz+10000);
    assert.equal(writes.length,3);
    await tuner.open();
    for (width of rtlWidths) {
        const previous=writes.length;
        await source.setCenterFrequency(hz);
        assert.equal(writes.length,previous+3);
        assert.equal(lo.at(-1)-hz,ifs.at(-1));
        assert.equal(tuner.getIntermediateFrequency(),ifs.at(-1));
    }
});

test('Automatische Abtastrate behaelt den 1-kHz-Ausschnitt bei beiden Geraeten auch nach dem Laden',()=>{
    for (const [kind,rate] of [['rtl',2400000],['sdrplay',10000000]]) {
        const state = { zoom: 1, frequencyOffset: 0 };
        const { spectrum, waterfall } = createRfZoom(state,()=>{},()=>maxRfZoom(rate));
        spectrum.setZoom(20);
        const center = 9000000;
        assert.deepEqual(waterfall.bounds(center,rate),{min:center-500,max:center+500});
        const controls = { 'usb-receiver':kind, 'hardware-bandwidth':'0', zoom:spectrum.getZoom() };
        assert.equal(normalizePreferences({controls}).controls.zoom,controls.zoom);
        waterfall.setBounds({min:center-5000,max:center+45000},center,rate);
        assert.deepEqual(spectrum.bounds(center,rate),{min:center-5000,max:center+45000});
    }
});

test('Abtastrate folgt beiden Raendern, auch beim Verschieben und beim Herauszoomen',()=>{
    const f=98700000;
    for(const rates of [RSP_RATES, RTL_RATES]) {
        for(const value of rates) {
            const half=Number(value)/2;
            assert.equal(rateForWindow(rates,f,{min:f-half,max:f+half}),Number(value));
            assert.equal(rateForWindow(rates,f,{min:f+half-10000,max:f+half}),Number(value));
        }
    }
    assert.equal(rateForWindow(RSP_RATES,f,{min:f-1200000,max:f+1200001}),4000000);
    assert.equal(rateForWindow(RTL_RATES,f,{min:f-1e4,max:f+1e4}),1024000);
});

test('Empfaenger und Menue teilen die Bandbreite, Auto erhoeht die Abtastrate nur bei Bedarf',async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const fields={}, calls=[], widths=[];
    class Field extends EventTarget {
        dataset={}; ownerDocument={createElement:()=>({})}; value='0';
        replaceChildren(...options){this.options=options;}
    }
    const $=id=>fields[id]??=new Field();
    const state={hz:100000000,playing:true,mode:'WBFM'};
    $('rate-auto').checked=true;
    $('usb-receiver').value='sdrplay';$('source').value='usb';
    $('sample-rate').value='8000000';$('bandwidth').value='150000';
    const receiver=$('hardware-bandwidth'), menu=$('plot-hardware-bandwidth');
    let span=6000000;
    const rf=initRfControls({$,state,save(){},error:assert.fail,
        radio:{async setSampleRate(rate){calls.push(rate);},async setParameter(key,value){ widths.push(value); }},
        bounds:()=>({min:state.hz-span/2,max:state.hz+span/2})});
    rf.refresh();
    assert.equal(receiver.options.length,9);
    assert.match(receiver.options[0].textContent,/6 MHz/);
    assert.equal($('sample-rate-choice').options[0].textContent,'Auto (8 MS/s)');
    $('bandwidth').value='220000';rf.refresh();
    assert.match(menu.options[0].textContent,/6 MHz/);
    menu.value='600000';menu.dispatchEvent(new Event('change'));
    assert.equal(receiver.value,'600000');
    rf.followRate();span=2100000;rf.followRate();span=90000;rf.followRate();
    t.mock.timers.tick(400);await Promise.resolve();
    assert.deepEqual(calls,[],'Hineinzoomen laesst die Abtastrate unveraendert');
    assert.deepEqual(widths,[600000]);
    assert.equal($('sample-rate-choice').options[0].textContent,'Auto (8 MS/s)');
    assert.equal(rf.reference(),10000000);assert.equal(rf.width(),600000);
    receiver.value='0';receiver.dispatchEvent(new Event('change'));
    assert.equal(menu.value,'0');assert.equal(rf.width(),300000);
    span=9100000;rf.followRate();t.mock.timers.tick(400);await Promise.resolve();
    assert.deepEqual(calls,[10000000]);
    assert.deepEqual(widths,[600000],'Ratenwechsel uebernimmt das Filter ohne zweiten USB-Befehl');
    assert.equal($('sample-rate-choice').options[0].textContent,'Auto (10 MS/s)');
    assert.equal(rf.width(),8000000);
    const choice=$('sample-rate-choice');
    choice.value='4000000';choice.dispatchEvent(new Event('change'));
    span=300000;rf.followRate();t.mock.timers.tick(410);await Promise.resolve();
    assert.equal(choice.value,'4000000');assert.equal(rf.automatic(),false);
    assert.deepEqual(calls,[10000000,4000000]);
    assert.equal(rf.width(),300000);
    choice.value='0';choice.dispatchEvent(new Event('change'));
    t.mock.timers.tick(410);await Promise.resolve();
    assert.equal(rf.automatic(),true);assert.deepEqual(calls,[10000000,4000000]);
    assert.equal(choice.options[0].textContent,'Auto (4 MS/s)');
    state.mode='DAB';$('sample-rate').value='2048000';rf.followRate();t.mock.timers.tick(400);
    assert.equal(rf.reference(),2048000);assert.equal(calls.length,2);
    $('favorite-mode').value='WBFM';$('favorite-bandwidth').value='120000';rf.favorite(600000);
    assert.equal($('favorite-hardware-bandwidth').value,'600000');
});

for (const [device,high] of [['rtl',2400000],['sdrplay',8000000]]) {
    test(device + ': Auto haelt die hoehere Rate auch bei erneutem Zoom waehrend eines Wechsels',async t=>{
        t.mock.timers.enable({apis:['setTimeout']});
        const fields={}, calls=[];
        const $=id=>fields[id]??=Object.assign(new EventTarget(),{dataset:{},value:'0',
            ownerDocument:{createElement:()=>({})},replaceChildren(...options){this.options=options;}});
        $('source').value='usb';$('usb-receiver').value=device;
        $('rate-auto').checked=true;$('sample-rate').value='1024000';$('bandwidth').value='6000';
        const state={playing:true,mode:'AM',hz:7100000};
        let span=high,finish;
        const radio={setParameter(){},setSampleRate(rate){calls.push(rate);return new Promise(resolve=>{finish=resolve;});}};
        const rf=initRfControls({$,state,save(){},error:assert.fail,radio,
            bounds:()=>({min:state.hz-span/2,max:state.hz+span/2})});
        rf.followRate();t.mock.timers.tick(400);
        span=32000;rf.followRate();t.mock.timers.tick(400);
        finish();await Promise.resolve();t.mock.timers.tick(400);await Promise.resolve();
        assert.deepEqual(calls,[high]);
        assert.equal(rf.required(),high);
        assert.equal(Number($('sample-rate').value),high);
        assert.equal(rf.width(),device==='rtl'?290000:200000);
        state.playing=false;
        assert.equal(rf.required(),1024000,'Beim neuen Start gilt wieder der aktuelle Ausschnitt');
    });
}

test('3D blendet die Bandbreite im Spektrum aus, im Wasserfall bleibt sie sichtbar und einstellbar',()=>withAxisDom(({Element})=>{
    const charts=['spectrum','waterfall'].map(id=>Object.assign(new Element(),{id,clientWidth:1000,parentElement:new Element(),classList:{add(){},remove(){},toggle(){}}}));
    const field={filterRange:{min:3000,max:8000000,mode:'AM'},options:[{value:'6000'},{value:'10000'}],selectedOptions:[{text:'6 kHz'}],value:'6000'};
    const state={hz:1000000,mode:'AM',bounds:{min:985000,max:1015000},threeD:false};
    const band=initRfPassband(charts,field,()=>state,()=>true);
    const [spectrum,waterfall]=charts.map(chart=>chart.parentElement.children[0]);
    for(const layer of [spectrum,waterfall])layer.style={setProperty(key,value){this[key]=value;}};
    band.refresh();
    assert.equal(spectrum.hidden,false);
    assert.ok(band.begin(charts[0],.6,false));
    state.threeD=true;band.refresh();
    assert.equal(spectrum.hidden,true);
    assert.equal(spectrum.dataset.width,undefined);
    assert.equal(waterfall.hidden,false);
    assert.equal(band.begin(charts[0],.6,false),undefined);
    const flat=band.begin(charts[1],.6,false);assert.equal(flat.edge,1);band.finish(flat);
    field.value='10000';band.refresh();
    assert.equal(spectrum.hidden,true);
    state.threeD=false;band.refresh();
    assert.equal(spectrum.hidden,false);
    assert.equal(spectrum.style['--high'],waterfall.style['--high']);
    assert.ok(band.begin(charts[0],2/3,false));
}));

for (const [kind, high] of [['rtl', 2400000], ['sdrplay', 8000000]]) {
    test(kind + ': Feste Rate und Auto erhalten beide Frequenzgrenzen in Spektrum und Wasserfall', async t => {
        t.mock.timers.enable({ apis:['setTimeout'] });
        const fields = {}, calls = [];
        const $ = id => fields[id] ??= Object.assign(new EventTarget(), {
            dataset:{}, value:'0', ownerDocument:{ createElement:()=>({}) },
            replaceChildren(...options) { this.options = options; }
        });
        $('source').value = 'usb';
        $('usb-receiver').value = kind;
        $('sample-rate').value = '1024000';
        $('rate-auto').checked = false;
        $('bandwidth').value = '600';
        const hz = 7040000;
        const state = { hz, mode:'CW', playing:true, zoom:1, frequencyOffset:0 };
        const { spectrum, waterfall } = createRfZoom(state, () => {}, () => rf.maxFactor());
        const bounds = () => spectrum.bounds(hz, rf.reference());
        const rf = initRfControls({ $, state, bounds, setBounds:spectrum.setBounds, save(){}, error:assert.fail,
            radio:{ async setSampleRate(rate) { calls.push(rate); }, async setParameter() {} } });
        rf.refresh();
        const change = async (rate, expected) => {
            const field = $('sample-rate-choice');
            field.value = String(rate);
            field.dispatchEvent(new Event('change'));
            assert.deepEqual(bounds(), expected);
            t.mock.timers.tick(400);
            await Promise.resolve();
            assert.deepEqual(waterfall.bounds(hz, rf.reference()), expected);
            assert.equal(state.hz, hz);
        };
        const full = { min:hz - 512000, max:hz + 512000 };
        await change(high, full);
        const cw = { min:hz - 17500, max:hz - 16500 };
        waterfall.setBounds(cw, hz, rf.reference());
        await change(0, cw);
        await change(2048000, cw);
        await change(1024000, cw);
        assert.deepEqual(calls, [high, 2048000, 1024000]);

        // Passt nur die Lage nicht, die Breite am naechsten Rand erhalten.
        for (const sign of [-1, 1]) {
            await change(high, bounds());
            const middle = hz + sign * 700000;
            spectrum.setBounds({ min:middle - 100000, max:middle + 100000 }, hz, rf.reference());
            const shifted = hz + sign * 412000;
            await change(1024000, { min:shifted - 100000, max:shifted + 100000 });
        }
        await change(high, bounds());
        spectrum.setZoom(0);
        await change(1024000, full);
    });
}
