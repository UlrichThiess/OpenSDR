import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beaconRows, catalogBands, ibpFrequencies, inAmateurBand } from '../src/amateur.js';
import { createDxFeed, dxRows } from '../src/dx-cluster.js';
import { regionalStations } from '../src/repeaters.js';
import { parseEibi, matchingStations } from '../src/stations.js';
import { stationHelp, stationMapUrl, stationCells, sortStations } from '../src/station-view.js';
import { stationIndex, dialPlan, dialEntries, stationWindow } from '../src/radio-dial-data.js';
import { bandForStation, matchingBands } from '../src/bands.js';
import { normalizePreferences } from '../src/preferences.js';
import { element } from './helpers/element.js';

const cell = () => Object.assign(element(), { append(...items) { this.children.push(...items); } });
const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const beacons = beaconRows(JSON.parse(read('beacons.json')));
const index = stationIndex(beacons);
const plan = dialPlan('1','DE');
const time = Date.parse('2026-12-22T09:00:00Z');
const at = (hz, offset = 0, spots = []) => dialEntries({ min:hz, max:hz, index, spots, plan, country:'DE', now:new Date(time + offset) });
const spot = { id:1, source:'cluster', callsign:'F1ABC/P', spotted_utc:new Date(time).toISOString(),
    frequency_mhz:7.12345, mode:'SSB', spotter:'DL1ABC', comment:'CQ', qth:'France' };

test('Weltkatalog enthaelt nur erreichbare Bandfilter, eindeutige Eintraege und die EiBi-Baken', () => {
    assert.ok(beacons.length > 3000);
    assert.equal(new Set(beacons.map(r=>r.khz + '/' + r.station)).size, beacons.length);
    for (const row of beacons) {
        const hz = Math.round(row.khz*1000);
        assert.ok(inAmateurBand({min:hz,max:hz}), row.station + ' ' + hz);
        if (row.grid) assert.ok(stationMapUrl(row), row.station);
    }
    const rows = matchingStations([...parseEibi(read('eibi.csv')), ...beacons], {band:'beacons',currentOnly:false});
    assert.equal(rows.length, beacons.length + 4);
    assert.equal(rows.filter(row => row.station.startsWith('OK0EU')).length, 8);
    assert.equal(rows.find(r => r.station === 'IW3SGT').khz, 28322.36);
    assert.ok(rows.some(r => r.khz === 473 && r.station === 'ZS1C'));
    assert.equal(matchingStations(rows,{query:'NCDXF FN30AS'}).length,5);
    assert.ok(stationHelp(rows.find(r=>r.station==='4U1UN')).includes('New York'));
    const button = cell();
    stationCells(button, rows.at(-1), { createElement:cell });
    assert.equal(button.disabled,true);
});

test('Nur das Erklaerungsfenster ergaenzt DX oder Bake direkt nach dem Rufzeichen', () => {
    const [dx] = dxRows([spot],time);
    const beacon = beacons.find(row=>row.station==='4U1UN');
    assert.ok(stationHelp(beacon).includes(beacon.grid));
    assert.doesNotMatch(stationHelp(beacon), /NCDXF/);
    const eibi = parseEibi(read('eibi.csv')).find(row=>row.station==='OK0EU Beacon D');
    for (const [row,title] of [[dx,'F1ABC/P (DX)'],[beacon,'4U1UN (Bake)'],
        [eibi,'OK0EU (Bake) · D'],[{station:'Normal',khz:6150},'Normal']]) {
        const button = cell(), raw = row.station;
        const element = stationCells(button,row,{createElement:cell});
        assert.equal(element.dataset.help.split('\n')[0],title);
        assert.equal(button.children.find(item=>item.className==='station-name').textContent,raw);
        assert.equal(row.station,raw);
    }
    const label = at(7123450,0,[dx]).find(entry=>entry.name==='DX · F1ABC/P');
    assert.match(label.target.help,/^F1ABC\/P \(DX\)\n/);
});

test('VHF-Umkreis gilt auch fuer Baken, Kurzwelle bleibt weltweit sichtbar', () => {
    const rows = beaconRows([[144405000,'DB0ABC','JO30AA','Test'], [144405000,'VE1XYZ','FN45AA','Test'], [28005000,'VE1XYZ','FN45AA','Test']]);
    assert.equal(regionalStations(rows,[],['DE'],null).length,3);
    const range = { ...rows[0].sites[0], km:50 };
    assert.deepEqual(regionalStations(rows,[],['DE'],range), [rows[0],rows[2]]);
});

test('IBP wechselt synchron alle zehn Sekunden und belaesst alle 90 Eintraege im Verzeichnis', () => {
    for (const [i,hz] of ibpFrequencies.entries()) {
        const rows = stationWindow(index,{min:hz,max:hz});
        assert.equal(rows.length,18);
        assert.equal(new Set(rows.map(r => r.slot)).size,18);
        const offset = i*10000;
        const active = ms => at(hz,ms).flatMap(r => r.choices).filter(c=>c.target.station?.band==='beacons');
        assert.equal(active(offset).length,1);
        for (const row of rows.filter(r=>r.off)) {
            const choice = active(row.slot*1000)[0];
            assert.match(choice.name,/OFF/);
            assert.ok(stationHelp(choice.target.station).includes('OFF · ' + row.off));
        }
        assert.equal(active(offset+9999)[0].target.station.station,'4U1UN');
        assert.equal(active(offset+10000)[0].target.station.station,'VE8AT');
        assert.equal(active(offset+180000)[0].target.station.station,'4U1UN');
    }
});

test('Kataloge aendern die automatische Bandwahl und den regionalen Plan nicht', () => {
    const bands = [...catalogBands, ...matchingBands('all','','1','DE')];
    assert.equal(bandForStation(bands,7.1e6,'LSB').id,'ham-40');
    assert.equal(bandForStation(bands,7.28e6,'USB','dx').id,'dx-40');
    assert.ok(!bands.some(band=>band.group==='beacons'));
    assert.equal(bandForStation(bands,902.2e6,'CW','beacons').id,'uhf');
    assert.equal(bandForStation(bands,14.1e6,'CW','beacons').id,'ham-20');
    for (const [area,band,group,id] of [['beacons','beacons-20','ham','ham-20'],['longwave','lf','frequency','lf'],['dx','dx-20','dx','dx-20'],['frequency','uhf','frequency','uhf']]) {
        const controls = {'station-area':area,'station-band':band};
        const saved = normalizePreferences({ controls }).controls;
        assert.equal(saved['station-area'],group);
        assert.equal(saved['station-band'],id);
    }
});

test('DX-Cluster verwirft veraltete, fremde und fehlerhafte Spots und aktualisiert nach ID', () => {
    const rows = dxRows([spot,{...spot, comment:'neu'}, {...spot,id:2,source:'pota'},
        {...spot,id:3,callsign:'<svg>'}, {...spot,id:4,spotted_utc:'invalid'}, {...spot,id:5,frequency_mhz:-5},
        {...spot,id:6,spotted_utc:new Date(time-900000).toISOString(),callsign:'G1XYZ'},
        {...spot,id:7,spotted_utc:new Date(time-5000).toISOString(),comment:'alt'}], time);
    assert.equal(rows.length,1);
    const [row] = rows;
    assert.equal(row.comment,'neu');
    assert.equal(row.mode,'LSB');
    assert.equal(row.khz,7123.45);
    assert.match(stationHelp(row), /Frankreich\n09:00:00 UTC · DL1ABC\nneu/);
    assert.doesNotMatch(stationHelp(row), /SpottedHam/);
    assert.equal(matchingStations(rows,{band:'dx',query:'Frankreich'})[0], row);
    const entry = at(7123450,0,rows).find(e=>e.name==='DX · F1ABC/P');
    assert.equal(entry.target.station,row);
    assert.equal(entry.target.hz,7123450);
    assert.equal(entry.target.mode,'LSB');
    assert.equal(matchingStations(rows,{band:'dx',query:'DL1ABC France'})[0], row);
    const link = stationCells(cell(),row,{createElement:cell}).children.at(-1);
    assert.equal(link.href,'https://www.spottedham.com/?q=F1ABC%2FP');
    assert.equal(dxRows([{...spot,mode:'FT8'}],time)[0].mode,'FT8');
    assert.equal(dxRows([{...spot,mode:'FM'}],time)[0].mode,'NBFM');
    assert.equal(dxRows([{...spot,mode:'CW'}],time)[0].mode,'CW');
    const before = {...row, at:time-20000, utc:'23:59'}, after = {...row,utc:'00:00'};
    assert.equal(sortStations([after,before],{key:'country',direction:1})[0],before);
});

test('Ein gemeinsamer DX-Abruf je 30 s, inkrementell, ohne Ueberlappung und mit Ablauf nach 15 Minuten', async () => {
    let now=time, rows, value;
    const calls = [];
    const storage = () => ({ getItem:()=>value,setItem:(key,v)=>{value=v;} });
    const request = async (url,options) => {
        calls.push(url);
        assert.equal(options.credentials,'omit');
        return {ok:true,json:async()=>({ok:true,spots:[spot]})};
    };
    const options = { request, clock:()=>now, storage, locks:{request:(_key,fn)=>fn()} };
    const tick = createDxFeed(next=>{rows=next;},options);
    await tick(false);
    assert.equal(calls.length,0);
    await Promise.all([tick(true),tick(true)]);
    assert.equal(calls.length,1);
    assert.equal(rows.length,1);
    let other;
    const tab = createDxFeed(next=>{other=next;},options);
    now+=29000;
    await tab(true);
    await tick(true);
    assert.deepEqual(other,rows);
    assert.equal(calls.length,1);
    now+=1000;
    await tab(true);
    await tick(true);
    assert.equal(calls.length,2);
    assert.equal(new URL(calls[1]).searchParams.get('since'),String(time/1000-120));
    now=time+900000;
    await tick(false);
    assert.equal(rows.length,0);
    assert.equal(calls.length,2);
});

test('DX-Cluster respektiert Retry-After und verlaengert Pausen nach weiteren Fehlern', async () => {
    let now=time, calls=0, failed;
    const tick = createDxFeed((_,error)=>{failed=error;}, {
        clock:()=>now, storage:()=>null, locks:null,
        request:async()=> ++calls < 3 ? {ok:false,status:429,headers:{get:()=>calls===1?'95':null}} :
            {ok:true,json:async()=>({ok:true,spots:[]})}
    });
    await tick(true);
    assert.equal(failed,true);
    now+=94000;
    await tick(true);
    assert.equal(calls,1);
    now+=1000;
    await tick(true);
    assert.equal(calls,2);
    now+=119000;
    await tick(true);
    assert.equal(calls,2);
    now+=1000;
    await tick(true);
    assert.equal(calls,3);
    assert.equal(failed,false);
});
