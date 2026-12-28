import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { withAxisDom } from './helpers/axis-dom.js';
import { wirePointerDrag } from '../src/pointer-drag.js';
import { filterOffsets, passbandPosition, passbandEdge, draggedBandwidth, initRfPassband } from '../src/rf-passband.js';
import { selectBandwidth, wireCustomWidth } from '../src/bandwidth.js';
import { receiverBandwidths } from '../src/receiver-profiles.js';
import { pointFrequency } from '../src/frequency.js';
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
    assert.match(kiwiTuning(hz,'AM',23000,600,20000), /low_cut=-9999 high_cut=9999/);
    assert.match(kiwiTuning(hz,'CW',18000,850,12000), /low_cut=-4299 high_cut=5999/);
    assert.match(kiwiTuning(hz,'USB',15000,600,12000), /low_cut=100 high_cut=5999/);
    assert.match(kiwiTuning(hz,'USB',1), /low_cut=0 high_cut=1/);
    assert.match(kiwiTuning(hz,'LSB',1), /low_cut=-1 high_cut=0/);
    assert.match(kiwiTuning(hz,'AM',1), /low_cut=-0.5 high_cut=0.5/);
    assert.match(kiwiTuning(hz,'CW',20), /low_cut=590 high_cut=610/);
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

test('Filterbreite folgt jedem Pixel ohne Raster und bleibt an den Grenzen stehen', () => {
    const am = { min:3000, max:2400000, initial:6000, edge:-1, pixelsPerHz:.01 };
    assert.equal(draggedBandwidth(am,0),6000);
    assert.equal(draggedBandwidth(am,-19),7900);
    assert.equal(draggedBandwidth(am,-21),8100);
    assert.equal(draggedBandwidth(am,2000),3000);
    assert.equal(draggedBandwidth(am,-50000),2400000);
    const ssb = { min:500, max:10000, initial:2800, edge:1, pixelsPerHz:.073 };
    assert.equal(draggedBandwidth(ssb,1),2814);
    assert.equal(draggedBandwidth(ssb,-1),2786);
    assert.equal(draggedBandwidth(ssb,1000),10000);
});

const main = readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const wire = main.slice(main.indexOf('function wireChart('),main.indexOf('function spectrumBounds('));

test('Beide Diagramme aendern denselben Filter, Abbruch, Senderklick und normaler Pan bleiben getrennt', () => withAxisDom(({Element,window}) => {
    const charts = ['spectrum','waterfall'].map(id=>Object.assign(new Element(),{
        id, parentElement:new Element(), clientWidth:300, classList:{add(){},remove(){},toggle(){}}
    }));
    const field = Object.assign(new EventTarget(),{id:'bandwidth',
        ownerDocument:{createElement:()=>({get text(){return this.textContent;}})},
        replaceChildren(...options){this.options=options;}});
    selectBandwidth(field,'AM',hz,null,false,2400000,6000);
    const menuLength = field.options.length;
    wireCustomWidth(field);
    Object.defineProperty(field,'selectedOptions',{get:()=>field.options.filter(o=>o.value===field.value)});
    assert.equal(field.value,'auto');
    const changes=[], tuned=[], saved=[];
    field.addEventListener('change',event=>{
        assert.equal(event.bubbles,false);
        changes.push(field.value);
    });
    const rfPassband = initRfPassband(charts,field,()=>({hz,mode:'AM',bounds}),()=>true,()=>saved.push(field.value));
    const layers = charts.map(c=>c.parentElement.children[0]);
    for (const layer of layers) layer.style={setProperty(name,value){this[name]=value;}};
    rfPassband.refresh();
    const context = { rfPassband, wirePointerDrag, state:{hz}, plotCenter:()=>hz, plotSpan:()=>30000, stepSize:()=>10,
        radioDial:{target:(x,y)=>y>.8 ? {dialName:'Station'} : null},
        tunePreset:preset=>{ assert.equal(preset.fromChart,true); tuned.push(preset.dialName); },
        tune:(v,options)=>{ assert.equal(options.fromChart,true); tuned.push(v); },
        panFrequency:()=>hz+100, pointFrequency:()=>hz+200, workspaceFrame:fn=>{fn();return 1;}, cancelWorkspaceFrame(){} };
    const connect = vm.runInNewContext(wire+'\nwireChart',context);
    charts.forEach(connect);
    const [spectrum,waterfall]=charts;
    spectrum.fire('pointerdown',{clientX:280,clientY:120});
    window.fire('pointermove',{clientX:299});
    for (const layer of layers) {
        assert.ok(Math.abs(parseFloat(layer.style['--low'])-101/3)<1e-6);
        assert.ok(Math.abs(parseFloat(layer.style['--high'])-199/3)<1e-6);
    }
    assert.equal(layers[0].dataset.width,'9,8 kHz');
    assert.equal(field.value,'9800');
    assert.equal(field.options.length, menuLength+1);
    spectrum.fire('keydown',{key:'Escape'});
    assert.deepEqual(changes,['9800','auto']);
    assert.deepEqual(saved,[]);
    assert.equal(field.options.length, menuLength);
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
    Object.assign(context,{pointFrequency,stepSize:()=>10000000,plotCenter:()=>7100000,plotSpan:()=>12000});
    for (const clientX of [175,250,325]) {
        waterfall.fire('pointerdown',{clientX,clientY:120});
        window.fire('pointerup',{clientX,clientY:120});
    }
    assert.deepEqual(tuned.slice(-3),[7097000,7100000,7103000]);
    for (const [step,value] of [[1,7101232],[10,7101230],[100,7101200],[1000,7101000]]) {
        context.stepSize = ()=>step;
        waterfall.fire('pointerdown',{clientX:280.8,clientY:120});
        window.fire('pointerup',{clientX:280.8,clientY:120});
        assert.equal(tuned.at(-1),value);
    }
    context.stepSize = ()=>100;
    spectrum.fire('keydown',{key:'ArrowRight'});
    waterfall.fire('keydown',{key:'ArrowLeft'});
    assert.deepEqual(tuned.slice(-2),[hz+100,hz-100]);
    assert.deepEqual(changes,['9800','auto','3000']);
    assert.deepEqual(saved,['3000']);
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
    const field = { value:'6000', filterRange:{min:3000,max:8000000,mode:'AM'}, options:[{value:'3000'},{value:'6000'}], selectedOptions:[{text:'6 kHz'}] };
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
