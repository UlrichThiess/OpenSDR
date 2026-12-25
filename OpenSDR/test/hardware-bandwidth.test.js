import test from 'node:test';
import assert from 'node:assert/strict';
import { initRfControls } from '../src/rf-controls.js';
import { createRfZoom } from '../src/plot-zoom.js';
import { maxRfZoom, hardwareWidth, rtlWidths, channelSpan, tuningOffset, rateForWindow } from '../src/hardware-bandwidth.js';
import { FilteredRtlSource } from '../src/rtl-filter.js';
import { RSP_RATES, RTL_RATES } from '../src/rsp-usb.js';
import { initRfPassband } from '../src/rf-passband.js';
import { spectrum3DPlane } from '../src/spectrum-3d.js';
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

test('Automatische Abtastrate behaelt den 32-kHz-Ausschnitt bei beiden Geraeten auch nach dem Laden',()=>{
    for (const [kind,rate] of [['rtl',2400000],['sdrplay',10000000]]) {
        const state = { zoom: 1, frequencyOffset: 0 };
        const { spectrum, waterfall } = createRfZoom(state,()=>{},()=>maxRfZoom(rate));
        spectrum.setZoom(20);
        const center = 9000000;
        assert.deepEqual(waterfall.bounds(center,rate),{min:center-16000,max:center+16000});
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

test('Empfaenger, Kontextmenue und Favoriten teilen die Hardwareeinstellung, Zoom aendert nur einmal die Abtastrate',async t=>{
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
    assert.deepEqual(calls,[1024000]);assert.deepEqual(widths,[],'Ratenwechsel uebernimmt das Filter ohne zweiten USB-Befehl');
    assert.equal($('sample-rate-choice').options[0].textContent,'Auto (1,024 MS/s)');
    assert.equal(rf.reference(),10000000);assert.equal(rf.width(),600000);
    receiver.value='0';receiver.dispatchEvent(new Event('change'));
    assert.equal(menu.value,'0');assert.equal(rf.width(),300000);
    span=7200000;rf.followRate();t.mock.timers.tick(400);await Promise.resolve();
    assert.deepEqual(calls,[1024000,8000000]);
    assert.equal(rf.width(),8000000);
    const choice=$('sample-rate-choice');
    choice.value='4000000';choice.dispatchEvent(new Event('change'));
    span=300000;rf.followRate();t.mock.timers.tick(410);await Promise.resolve();
    assert.equal(choice.value,'4000000');assert.equal(rf.automatic(),false);
    assert.deepEqual(calls,[1024000,8000000,4000000]);
    assert.equal(rf.width(),300000);
    choice.value='0';choice.dispatchEvent(new Event('change'));
    t.mock.timers.tick(410);await Promise.resolve();
    assert.equal(rf.automatic(),true);assert.equal(calls.at(-1),1024000);
    state.mode='DAB';$('sample-rate').value='2048000';rf.followRate();t.mock.timers.tick(400);
    assert.equal(rf.reference(),2048000);assert.equal(calls.length,4);
    $('favorite-mode').value='WBFM';$('favorite-bandwidth').value='120000';rf.favorite(600000);
    assert.equal($('favorite-hardware-bandwidth').value,'600000');
});

test('3D-Spektrum hat nur die dezente Grundflaeche, Ziehen nur im Wasserfall und 2D',()=>withAxisDom(({Element})=>{
    document.createElementNS=()=>({style:{},setAttribute(name,value){this[name]=value;},
        append(...children){this.firstChild=children[0];this.count=children.length;}});
    const charts=['spectrum','waterfall'].map(id=>Object.assign(new Element(),{id,clientWidth:1000,parentElement:new Element(),classList:{add(){},remove(){},toggle(){}}}));
    const field={options:[{value:'6000'},{value:'10000'}],selectedOptions:[{text:'6 kHz'}],value:'6000'};
    const state={hz:1000000,mode:'AM',bounds:{min:985000,max:1015000},perspective:0};
    const band=initRfPassband(charts,field,()=>state,()=>true);
    for(const chart of charts)chart.parentElement.children[0].style={setProperty(){}};
    const layer=charts[0].parentElement.children[0];
    for(const angle of [-45,-20,0,18,45]){
        state.perspective=angle;band.refresh();
        const back=spectrum3DPlane(1,1,1,angle);
        assert.equal(layer.svg.count,1);
        assert.ok(layer.svg.firstChild.d.includes(String(back.left+back.width*.6)));
        assert.equal(band.begin(charts[0],.6,false,.2),undefined);
        for(const depth of [0,.5,1]){
            const p=spectrum3DPlane(1,1,depth,angle);
            assert.equal(band.begin(charts[0],p.left+p.width*.6,false,p.bottom),undefined);
        }
        const flat=band.begin(charts[1],.6,false,.2);assert.equal(flat.edge,1);band.finish(flat);
    }
    state.perspective=null;band.refresh();assert.equal(layer.svg.style.display,'none');
    assert.equal(band.begin(charts[0],.6,false,.2).edge,1);
}));
