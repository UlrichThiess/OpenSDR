import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { renderKiwiThroughput } from '../src/kiwi-throughput.js';
import { RSP_RATES, RTL_RATES, rspLnaMax } from '../src/rsp-usb.js';
const main = readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const code = main.slice(main.indexOf('function updateReceiverControls()'),main.indexOf('function wireControls()'));
function ui() {
    const fields={};
    const $=id=>fields[id]??={value:'',checked:false,options:[],dataset:{},closest(){return {classList:{toggle(){}}};},replaceChildren(...options){this.options=options;}};
    $('source').value='usb';$('usb-receiver').value='sdrplay';$('sample-rate').value='10000000';$('rsp-tuner').value='1';$('rsp-antenna').value='sma';$('rsp-lna').value='9';$('rsp-agc').checked=true;
    $('rsp-lna').options=Array.from({length:10},(_,i)=>({value:String(i)}));
    const state={mode:'WBFM',hz:99500000};
    const context=vm.createContext({renderKiwiThroughput,sourceMenu:null,$,state,isKiwi:()=>false,selectedKiwi:()=>null,kt:x=>x,document:{querySelectorAll:()=>[]},receiverSource:()=>$('source').value==='demo'?'demo':$('usb-receiver').value==='sdrplay'?'sdrplay':'usb',updateUsbDeviceLabel:()=>{},RSP_RATES,RTL_RATES,rspLnaMax,locale:'de-DE',t:x=>x,Option:function(text,value){this.text=text;this.value=value;}});
    vm.runInContext(code,context);
    return {$,state,update:()=>context.updateReceiverControls()};
}
test('SDRplay-Auswahl zeigt eigene Regler und Raten, RTL-SDR bleibt auf 2,4 MS/s begrenzt',()=>{
    const {$,update}=ui();update();assert.equal($('rsp-controls').hidden,false);assert.equal($('rtl-gain-controls').hidden,true);
    assert.equal($('kiwi-throughput').hidden,true);
    assert.equal($('sample-rate').value,'10000000');assert.deepEqual(Array.from($('sample-rate').options,o=>o.value),RSP_RATES);
    $('usb-receiver').value='rtl';update();assert.equal($('rsp-controls').hidden,true);assert.equal($('rtl-gain-controls').hidden,false);
    assert.equal($('sample-rate').value,'2048000');assert.deepEqual(Array.from($('sample-rate').options,o=>o.value),RTL_RATES);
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
