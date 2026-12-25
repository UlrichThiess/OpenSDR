import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { initRfControls } from '../src/rf-controls.js';
import { renderKiwiThroughput } from '../src/kiwi-throughput.js';
import { RSP_RATES, RTL_RATES, rspLnaMax } from '../src/rsp-usb.js';
const main = readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const code = main.slice(main.indexOf('function updateReceiverControls()'),main.indexOf('function wireControls()'));
function ui() {
    const fields={};
    const $=id=>fields[id]??={value:'',checked:false,options:[],dataset:{},ownerDocument:{createElement:()=>({})},addEventListener(){},closest(){return {classList:{toggle(){}}};},replaceChildren(...options){this.options=options;}};
    $('source').value='usb';$('usb-receiver').value='sdrplay';$('sample-rate').value='10000000';$('rsp-tuner').value='1';$('rsp-antenna').value='sma';$('rsp-lna').value='9';$('rsp-agc').checked=true;
    $('rsp-lna').options=Array.from({length:10},(_,i)=>({value:String(i)}));
    const state={mode:'WBFM',hz:99500000};
    $('rate-auto').checked=true;
    state.rf=initRfControls({$,state,bounds:()=>({min:99000000,max:100000000}),radio:{async setParameter(){},async setSampleRate(){}},save(){},error:assert.fail});
    const context=vm.createContext({renderKiwiThroughput,sourceMenu:null,$,state,isKiwi:()=>false,selectedKiwi:()=>null,kt:x=>x,document:{querySelectorAll:()=>[]},receiverSource:()=>$('source').value==='demo'?'demo':$('usb-receiver').value==='sdrplay'?'sdrplay':'usb',updateUsbDeviceLabel:()=>{},RSP_RATES,RTL_RATES,rspLnaMax,locale:'de-DE',t:x=>x,Option:function(text,value){this.text=text;this.value=value;}});
    vm.runInContext(code,context);
    return {$,state,update:()=>context.updateReceiverControls()};
}
test('Empfangsstopp blendet alle Regler aus und behaelt die Werte bis zum Neustart',()=>{
    const {$,state,update}=ui();
    for(const source of ['usb','demo']) {
        $('source').value=source;
        $('volume').value='37';
        for(const playing of [true,false,true]) {
            state.playing=playing;
            update();
            assert.equal($('receiver-controls').hidden,!playing);
            assert.equal($('receiver-kind').hidden,!playing);
            assert.equal($('volume').value,'37');
        }
    }
});

test('SDRplay-Auswahl zeigt eigene Regler und Raten, RTL-SDR bleibt auf 2,4 MS/s begrenzt',()=>{
    const {$,state,update}=ui();update();
    assert.equal($('receiver-kind').textContent,'');
    assert.equal($('receiver-kind').hidden,true);
    state.playing=true;update();
    assert.equal($('receiver-kind').hidden,false);
    assert.equal($('rsp-controls').hidden,false);assert.equal($('rtl-gain-controls').hidden,true);
    assert.equal($('kiwi-throughput').hidden,true);
    assert.equal($('receiver-kind').textContent,'RSPduo');
    assert.equal($('rsp-throughput-row').hidden,false);
    assert.equal($('rtl-throughput').hidden,true);
    assert.equal($('sample-rate').value,'10000000');assert.deepEqual(Array.from($('sample-rate-choice').options,o=>o.value),['0',...RSP_RATES]);
    $('usb-receiver').value='rtl';update();assert.equal($('rsp-controls').hidden,true);assert.equal($('rtl-gain-controls').hidden,false);
    assert.equal($('receiver-kind').textContent,'RTL-SDR');
    assert.equal($('rsp-throughput-row').hidden,true);
    assert.equal($('rtl-throughput').hidden,false);
    assert.equal($('sample-rate').value,'2048000');assert.deepEqual(Array.from($('sample-rate-choice').options,o=>o.value),['0',...RTL_RATES]);
});
test('Tuner 2 zeigt SMA, Bias-Tee ist auf Tuner 2 begrenzt und DAB bleibt zentriert bei 2,048 MS/s',()=>{
    const {$,state,update}=ui();$('rsp-tuner').value='2';$('rsp-antenna').value='hiz';$('rsp-bias').checked=true;update();
    assert.equal($('rsp-antenna').value,'sma');assert.equal($('rsp-antenna').disabled,true);assert.equal($('rsp-am-notch').disabled,true);assert.equal($('rsp-bias').disabled,false);
    $('rsp-tuner').value='1';update();assert.equal($('rsp-bias').checked,false);assert.equal($('rsp-bias').disabled,true);
    state.mode='DAB';update();assert.equal($('sample-rate').value,'2048000');assert.equal($('sample-rate').disabled,true);
});
test('Hi-Z begrenzt LNA-Auswahl und manuelle ZF wird mit abgeschalteter AGC bedienbar',()=>{
    const {$,state,update}=ui();state.hz=7100000;$('rsp-antenna').value='hiz';update();assert.equal($('rsp-lna').value,'4');assert.equal($('rsp-lna').options[5].disabled,true);
    assert.equal($('rsp-gr').disabled,true);$('rsp-agc').checked=false;update();assert.equal($('rsp-gr').disabled,false);
});

test('RTL-SDR berechnet die I/Q-Datenrate aus den eingetroffenen Samples und der verstrichenen Zeit', () => {
    const { $, state } = ui();
    const context = vm.createContext({ $, state, locale:'de-DE', performance:{ now:()=>1500 } });
    state.rtlRate = { bytes:0, since:500 };
    const count = main.slice(main.indexOf('    if (state.rtlRate) state.rtlRate.bytes'), main.indexOf('    rfLevel.receiveSamples(block)'));
    const format = main.slice(main.indexOf('const usbRateFormat'),main.indexOf('rspProvider.onThroughput ='));
    const tick = main.slice(main.indexOf('    if (state.rtlRate) {'),main.indexOf('    if (kiwi) renderKiwiThroughput'));
    const { receive, refresh } = vm.runInContext(format + '({receive(block){' + count + '}, refresh(){' + tick + '}})',context);
    receive({I:{length:1024000}});
    receive({I:{length:1024000}});
    refresh();
    assert.equal($('rtl-throughput').textContent,'4,10 MB/s');
    context.performance.now = () => 2500;
    refresh();
    assert.equal($('rtl-throughput').textContent,'0,00 MB/s');
});
