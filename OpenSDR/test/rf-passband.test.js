import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { withAxisDom } from './helpers/axis-dom.js';
import { wirePointerDrag } from '../src/pointer-drag.js';
import { filterOffsets, passbandPosition, passbandEdge, draggedBandwidth, initRfPassband, kiwiBandwidth } from '../src/rf-passband.js';
import { receiverBandwidths } from '../src/receiver-profiles.js';
import { kiwiTuning } from '../src/kiwi-client.js';

const hz = 7100000;
const bounds = { min:hz-15000, max:hz+15000 };

test('HF-Filter liegt symmetrisch oder auf dem richtigen Seitenband', () => {
    for (const mode of ['AM','NBFM','CW','RTTY','DCF77','DGNSS','WBFM','DAB','DVB']) {
        for (const width of receiverBandwidths[mode]) {
            assert.deepEqual(filterOffsets(mode,width),{ low:-width/2, high:width/2 });
        }
    }
    for (const mode of ['USB','FT4','FT8','FT4/FT8']) {
        assert.deepEqual(filterOffsets(mode,3000),{ low:0, high:3000 });
    }
    assert.deepEqual(filterOffsets('LSB',3000),{ low:-3000, high:0 });
    for (const [frequency,side] of [[7033000,1],[7165000,-1],[144500000,0]]) {
        assert.equal(passbandPosition({mode:'SSTV',hz:frequency,bounds},3000).side,side);
    }
});

test('KiwiSDR zeigt genau die gesendeten Grenzen einschliesslich Tonversatz und Begrenzung', () => {
    for (const [mode,width] of [['CW',50],['RTTY',250],['AM',25000],['USB',3000],['LSB',1800],['FT4/FT8',3000]]) {
        const tuning = kiwiTuning(hz,mode,width,850);
        const [,low,high,carrier] = tuning.match(/low_cut=(-?\d+) high_cut=(-?\d+) freq=([\d.]+)/);
        const {left,right,span} = passbandPosition({mode,hz,bounds,kiwi:true},width);
        assert.equal(Math.round(bounds.min+left*span), Math.round(Number(carrier)*1000)+Number(low));
        assert.equal(Math.round(bounds.min+right*span), Math.round(Number(carrier)*1000)+Number(high));
    }
    assert.deepEqual(receiverBandwidths.CW.filter(w=>kiwiBandwidth(w)===w),[100,250,500,1000,1500,2000,2400,2800,3000,3600,4000,5000,6000,8000,10000]);
    assert.deepEqual(receiverBandwidths.AM.filter(w=>kiwiBandwidth(w)===w),[3000,6000,10000]);
});

test('Nur echte verschiebbare Flanken reagieren, auch bei Zoom und seitlichem Ausschnitt', () => {
    const usb = passbandPosition({mode:'USB',hz,bounds},3000);
    assert.equal(passbandEdge(usb,.5,300),0);
    assert.equal(passbandEdge(usb,.61,300),1);
    const lsb = passbandPosition({mode:'LSB',hz,bounds},3000);
    assert.equal(passbandEdge(lsb,.5,300),0);
    assert.equal(passbandEdge(lsb,.39,300),-1);
    const clipped = passbandPosition({mode:'AM',hz,bounds:{min:hz-2000,max:hz+8000}},6000);
    assert.equal(clipped.left,-.1);
    assert.equal(passbandEdge(clipped,0,500),0);
    assert.equal(passbandEdge(clipped,.5,500),1);
    const cw = passbandPosition({mode:'CW',hz,bounds},50);
    assert.equal(passbandEdge(cw,.499,300),-1);
    assert.equal(passbandEdge(cw,.501,300),1);
});

test('Filterbreite rastet an angebotenen Stufen ein, auch bei weniger als einem Pixel Abstand', () => {
    const am = { widths:[3000,6000,10000], initial:6000, edge:-1, pixelsPerHz:.01 };
    assert.equal(draggedBandwidth(am,0),6000);
    assert.equal(draggedBandwidth(am,-19),6000);
    assert.equal(draggedBandwidth(am,-21),10000);
    assert.equal(draggedBandwidth(am,2000),3000);
    const cw = { widths:receiverBandwidths.CW, initial:250, edge:1, pixelsPerHz:.0001 };
    assert.deepEqual([-12,-6,0,6,12,1000].map(x=>draggedBandwidth(cw,x)),[50,100,250,500,1000,8000000]);
});

const main = readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const wire = main.slice(main.indexOf('function wireChart('),main.indexOf('function spectrumBounds('));

test('Beide Diagramme aendern denselben Filter, Abbruch, Senderklick und normaler Pan bleiben getrennt', () => withAxisDom(({Element,window}) => {
    const charts = ['spectrum','waterfall'].map(id=>Object.assign(new Element(),{
        id, parentElement:new Element(), clientWidth:300, classList:{add(){},remove(){},toggle(){}}
    }));
    const field = new EventTarget();
    field.options = receiverBandwidths.AM.map(value=>({value:String(value),text:value+' Hz'}));
    Object.defineProperty(field,'selectedOptions',{get:()=>field.options.filter(o=>o.value===field.value)});
    field.value='6000';
    const changes=[], tuned=[];
    field.addEventListener('change',()=>changes.push(field.value));
    const rfPassband = initRfPassband(charts,field,()=>({hz,mode:'AM',bounds}),()=>true);
    const layers = charts.map(c=>c.parentElement.children[0]);
    for (const layer of layers) layer.style={setProperty(name,value){this[name]=value;}};
    rfPassband.refresh();
    const context = { rfPassband, wirePointerDrag, state:{hz}, plotCenter:()=>hz, plotSpan:()=>30000, stepSize:()=>10,
        radioDial:{target:(x,y)=>y>.8 ? 'Station' : null}, tunePreset:v=>tuned.push(v), tune:v=>tuned.push(v),
        panFrequency:()=>hz+100, pointFrequency:()=>hz+200, requestAnimationFrame:fn=>{fn();return 1;}, cancelAnimationFrame(){} };
    const connect = vm.runInNewContext(wire+'\nwireChart',context);
    charts.forEach(connect);
    const [spectrum,waterfall]=charts;
    spectrum.fire('pointerdown',{clientX:280,clientY:120});
    window.fire('pointermove',{clientX:300});
    for (const layer of layers) {
        assert.ok(Math.abs(parseFloat(layer.style['--low'])-100/3)<1e-6);
        assert.ok(Math.abs(parseFloat(layer.style['--high'])-200/3)<1e-6);
    }
    assert.equal(layers[0].dataset.width,'10000 Hz');
    spectrum.fire('keydown',{key:'Escape'});
    assert.deepEqual(changes,['10000','6000']);
    assert.equal(layers[0].dataset.width,undefined);
    waterfall.fire('pointerdown',{clientX:220,clientY:120});
    window.fire('pointerup',{clientX:235,clientY:120});
    assert.equal(field.value,'3000');
    assert.deepEqual(tuned,[]);
    waterfall.fire('pointerdown',{clientX:235,clientY:390});
    window.fire('pointerup',{clientX:235,clientY:390});
    spectrum.fire('pointerdown',{clientX:120,clientY:120});
    window.fire('pointerup',{clientX:140});
    field.disabled=true;
    spectrum.fire('pointerdown',{clientX:235,clientY:120});
    window.fire('pointerup',{clientX:235});
    assert.deepEqual(tuned,['Station',hz+100,hz+200]);
    assert.deepEqual(changes,['10000','6000','3000']);
}));

test('Filtergrenzen nur im Empfang, auch nach Stopp beim Ziehen und Neustart bei gleicher Frequenz', () => withAxisDom(({Element}) => {
    let playing = false;
    const charts = ['spectrum','waterfall'].map(id=>{
        const classes = new Set();
        return {id, clientWidth:300, parentElement:new Element(), classList:{
            add:name=>classes.add(name), remove:(...names)=>names.forEach(name=>classes.delete(name)),
            toggle:(name,on)=>on ? classes.add(name) : classes.delete(name), contains:name=>classes.has(name)
        }};
    });
    const field = { value:'6000', options:[{value:'3000'},{value:'6000'}], selectedOptions:[{text:'6 kHz'}] };
    const band = initRfPassband(charts,field,()=>({hz,mode:'AM',bounds}),()=>playing);
    const layers = charts.map(c=>c.parentElement.children[0]);
    for (const layer of layers) layer.style={setProperty(name,value){this[name]=value;}};
    const [spectrum, waterfall] = charts;
    assert.ok(layers.every(layer=>layer.hidden));
    band.refresh();
    assert.equal(band.begin(spectrum,.4),undefined);
    playing = true;
    band.refresh();
    assert.ok(layers.every(layer=>!layer.hidden));
    band.hover(waterfall,.6);
    assert.ok(waterfall.classList.contains('filter-edge'));
    const drag = band.begin(spectrum,.4);
    assert.ok(spectrum.classList.contains('filter-resizing'));
    playing = false;
    band.resize(drag,30);
    band.refresh();
    assert.ok(layers.every(layer=>layer.hidden && !layer.dataset.width));
    assert.ok(!spectrum.classList.contains('filter-resizing'));
    assert.ok(!waterfall.classList.contains('filter-edge'));
    band.hover(waterfall,.6);
    assert.ok(!waterfall.classList.contains('filter-edge'));
    assert.equal(band.begin(waterfall,.6),undefined);
    playing = true;
    band.refresh();
    band.resize(drag,30);
    assert.equal(field.value,'6000');
    assert.ok(layers.every(layer=>!layer.hidden && layer.style['--low']==='40%' && layer.style['--high']==='60%'));
    assert.ok(band.begin(waterfall,.6));
}));
