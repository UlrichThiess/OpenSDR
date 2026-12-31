import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afuSnapshot, inBand, inputFrequencies, mergeRepeaters, snapshotText } from '../scripts/repeater-import.mjs';
import { regionalStations, repeaterPreset, toggleRepeater } from '../src/repeaters.js';
import { locatorRange } from '../src/locator.js';
import { matchingStations, stationCovers, stationMode } from '../src/stations.js';
import { stationHelp, stationMapUrl } from '../src/station-view.js';
import { dialEntries, dialPlan, stationIndex, modeAtFrequency } from '../src/radio-dial-data.js';

const repeaters = JSON.parse(readFileSync(new URL('../public/repeaters.json',import.meta.url)));
test('Relaisausgaben in Liste, Suche und Skala verwenden denselben Standort und Traeger', () => {
    const source = [], areas = ['DE'], plan = dialPlan('1','DE');
    const range = locatorRange('JN37TV',30);
    const rows = regionalStations(source,repeaters,areas,range);
    assert.equal(regionalStations(source,repeaters,['DE'],range),rows);
    const query = 'Relais DB0FRG Schauinsland';
    const [row] = matchingStations(rows,{query,currentOnly:true});
    assert.equal(row.khz,438700);
    assert.equal(stationMode(row),'NBFM');
    assert.equal(stationCovers(row,438705000),true);
    assert.equal(stationCovers(row,438706250),false);
    assert.match(stationMapUrl(row),/47.95039%2C7.87548/);
    const info = stationHelp(row,range);
    assert.match(info,/DB0FRG\n438,700 MHz · FM\nDARC A05\nFreiburg\/Schauinsland/);
    assert.match(info,/° · 19,6 km/);
    assert.doesNotMatch(info,/Radioskala|kHz/);
    const index = stationIndex(rows);
    assert.equal(modeAtFrequency(438700000,index,plan),'NBFM');
    const [group] = dialEntries({min:438690000,max:438710000,country:'DE',plan,index,query,center:range});
    assert.equal(group.target.station,row);
    assert.equal(group.target.hz,438700000);
    assert.ok(rows.some(r=>r.station==='DB0ZF' && r.khz===145750));
    assert.equal(new Set(repeaters.map(r=>r.slice(0,3).join('/'))).size,repeaters.length);
    assert.ok(!repeaters.some(r=>r[2]==='DE' && /^OE\d/.test(r[1])));
    assert.ok(repeaters.some(r=>r[1]==='DB0HEL' && r[2]==='DE' && r[4]>54));
});

test('Grenznahe Relais, fehlende Koordinaten und Kurzwelle beim Radiuswechsel', () => {
    const data = [
        [145750000,'DB0A','DE','Nah',47.9,7.62,'FM'],
        [145750000,'DB0B','DE','Fern',52,8,'DMR'],
        [438700000,'HB9C','CH','Grenze',47.58,7.6,'FM'],
        [438700000,'DB0D','DE','Ort',null,null,'DMR'],
        [29600000,'DB0E','DE','KW',52,8,'FM']
    ];
    const select = km => regionalStations([],data,['DE'],locatorRange('JN37TV',km)).map(row=>row.station);
    assert.deepEqual(select(15),['DB0A','DB0D','DB0E']);
    assert.deepEqual(select(60),['DB0A','HB9C','DB0D','DB0E']);
    assert.deepEqual(select(0),['DB0A','DB0B','DB0D','DB0E']);
});

test('DB0YE findet genau die Ausgabe DB0DB am Hochblauen, auch in der Radioskala', () => {
    const center = locatorRange('JN37TV', 40);
    const rows = regionalStations([],repeaters,['DE'],center);
    const plan = dialPlan('1','DE'), index = stationIndex(rows);
    for (const query of ['DB0YE', 'db0db hochblauen 439.175', 'db0ye JN37US C4FM', 'DARC A47 439.175']) {
        const hits = matchingStations(rows,{query});
        assert.equal(hits.length,1,query);
        const [row] = hits;
        assert.equal(row.station,'DB0DB');
        assert.equal(row.khz,439175);
        assert.equal(row.mode,'NBFM');
        assert.equal(row.format,'FM/C4FM');
        assert.match(stationMapUrl(row),/47.77838%2C7.70124/);
        const detail = stationHelp(row,center);
        assert.match(detail,/Hochblauen, Aussichtsturm/);
        assert.equal(detail, ['DB0DB','439,175 MHz · FM/C4FM','DARC A47','Hochblauen, Aussichtsturm',
            '47.77838°, 7.70124°','156° · 14,2 km','-7.6 MHz : 431.575 MHz · CTCSS 100 Hz'].join('\n'));
        const dial = dialEntries({min:439165000,max:439185000,country:'DE',plan,index,query,center});
        assert.equal(dial.length,1);
        assert.equal(dial[0].target.station,row);
        assert.equal(dial[0].target.hz,439175000);
        assert.equal(dial[0].help,detail);
    }
    const far = regionalStations([],repeaters,['DE'],locatorRange('JN37TV',5));
    assert.equal(matchingStations(far,{query:'DB0YE'}).length,0);
    assert.ok(!repeaters.some(r=>r[0]===431575000 && r[1]==='DB0DB'));
});

test('Vereinsangaben haben Vorrang. Andere Ausgaben und Gleichwellen bleiben erhalten', () => {
    const rows = regionalStations([],repeaters,['DE']);
    for (const [station,khz,format] of [
        ['DB0ZF',438850,'FM'], ['DB0FB',438900,'FM'], ['DB0TN',439000,'FM/C4FM'], ['DB0LHR',439400,'FM'],
        ['DB0WBD',438475,'D-STAR'], ['DB0WBD',438375,'C4FM'], ['DB0TIT',439487.5,'D-STAR/C4FM'],
        ['DB0EWB',439175,'DMR/FM'], ['DB0DB-B',439587.5,'D-STAR'], ['DM0RLB',438762.5,'DMR']
    ]) {
        assert.deepEqual(rows.filter(r=>r.station===station && r.khz===khz).map(r=>r.format),[format],station);
    }
    const club = matchingStations(rows,{query:'VFDB Z06 DB0ZF'});
    assert.deepEqual(club.map(r=>r.khz), [145750,438850,1298550]);
    assert.ok(club.every(r=>stationHelp(r).split('\n')[2]==='VFDB Z06'));
    assert.ok(!rows.some(r=>r.station==='DM0RLB' && r.khz===438762.6));
    assert.ok(!rows.some(r=>r.station==='DB0YE'));
});

test('afu.tools-Import speichert Eingaben separat und verwirft Simplex und private Daten', () => {
    const source = {callsign:'db0xyz', qth:'Teststadt', land:'DE', rx_mhz:438.7125, tx_mhz:431.1125,
        locator:'jn37tv', mode:'DStar', keeper:'Intern', remarks:'Intern'};
    const data = { quellenangabe:{nennung:'afu.tools · Beispiel'}, repeaters:[
        source, {...source,tx_mhz:source.rx_mhz}, {...source,mode:'ATV'}, {...source,rx_mhz:5700},
        {...source,tx_mhz:null}, {...source,callsign:'<script>'}, {...source,callsign:'DB0XYZ-XLX'}
    ] };
    const snapshot = afuSnapshot(data);
    assert.deepEqual(snapshot.rows,[[438712500,'DB0XYZ','DE','Teststadt','JN37TV','D-STAR',null,null,[431112500]]]);
    assert.deepEqual(JSON.parse(snapshotText(snapshot)),snapshot);
    assert.doesNotMatch(snapshotText(snapshot),/Intern/);
    assert.throws(()=>afuSnapshot({...data,count:100}),/Unvollstaendig/);
    assert.throws(()=>afuSnapshot({...data,quellenangabe:null}),/Unvollstaendig/);
    assert.throws(()=>afuSnapshot({...data,repeaters:[]}),/Keine Relais/);
    const [row] = matchingStations(regionalStations([],mergeRepeaters([],snapshot),['DE']),{query:'db0xyz'});
    assert.match(stationHelp(row),/≈ 47.89583°, 7.625°/);
    assert.equal(matchingStations([row],{query:'Beispiel'}).length,0);
});

test('Quellenabgleich erhaelt Betriebsarten, genaue Positionen und benachbarte Traeger', () => {
    const old = [
        [438712500,'DB0XYZ','DE','Ort',47.9,7.62,'FM'],
        [438712501,'DB0XYZ','DE','Ort',47.9,7.62,'FM'],
        [439175000,'DB0YE','DE','Alt',null,null,'DMR']
    ];
    const afu = {credit:'afu.tools',rows:[
        [438712500,'DB0XYZ-B','DE','Ort','JN37TV','D-STAR'],
        [438712500,'DB0Q','DE','Ort','JN37TV','FM',47.93,7.65],
        [439175000,'DB0YE','DE','Alt','','FM'], [439175000,'DB0DB','DE','Alt','','DMR']
    ]};
    const merged = mergeRepeaters(old,afu);
    const matches = merged.filter(r=>r[1]==='DB0XYZ');
    assert.equal(matches.length,2);
    assert.deepEqual(matches[0].slice(4,7),[47.9,7.62,'D-STAR/FM']);
    assert.equal(matches[0][7].alias,'DB0XYZ-B');
    assert.equal(matches[1][0],438712501);
    assert.deepEqual(merged.find(r=>r[1]==='DB0Q').slice(4,6),[47.93,7.65]);
    assert.deepEqual(merged.filter(r=>r[0]===439175000).map(r=>[r[1],r[2],r[6]]),
        [['DB0DB','DE','FM/C4FM'],['HB9DC','CH','FM/P25']]);
});

test('Letzte Zeile zeigt signierten Versatz zur Ausgabe und Eingabefrequenz in MHz', () => {
    const row = {station:'DB0XYZ',local:true,repeater:true,mode:'NBFM',khz:438600,inputs:[431000000]};
    const last = item => stationHelp(item).split('\n').at(-1);
    assert.equal(last(row),'-7.6 MHz : 431.000 MHz');
    assert.equal(last(repeaterPreset(row,431000000).station),last(row));
    assert.equal(last({...row, khz:29660, inputs:[431587500]}),'+401.9275 MHz : 431.5875 MHz');
    assert.equal(last({...row, khz:1298550, inputs:[1270550001]}),'-27.999999 MHz : 1270.550001 MHz');
});

test('Crossband und mehrere Eingaben bleiben an der richtigen Ausgabe und am richtigen Rufzeichen', () => {
    const source = {callsign:'DB0XYZ', land:'DE', rx_mhz:439.1875, tx_mhz:431.5875, mode:'FM'};
    const data = afuSnapshot({quellenangabe:{nennung:'afu.tools'},repeaters:[
        source, {...source,tx_mhz:[29.56,431.5875,439.1875,0,5000]},
        {...source,tx_mhz:29.56}, {...source,rx_mhz:145.75,tx_mhz:145.15},
        {...source,callsign:'DB0ABC',tx_mhz:144.375}
    ]});
    const rows = regionalStations([],mergeRepeaters([],data),['DE']).filter(row=>['DB0XYZ','DB0ABC'].includes(row.station));
    assert.equal(rows.length,3);
    const [other, same, row] = rows;
    assert.deepEqual(other.inputs,[145150000]);
    assert.deepEqual(same.inputs,[144375000]);
    assert.deepEqual(row.inputs,[431587500,29560000]);
    assert.equal(stationHelp(row).split('\n').at(-1),'-7.6 MHz : 431.5875 MHz · -409.6275 MHz : 29.560 MHz');
    assert.equal(toggleRepeater({hz:439187500,mode:'NBFM'},rows),undefined);
    assert.equal(toggleRepeater({hz:439187500,mode:'NBFM'},[same]).hz,144375000);
    assert.equal(repeaterPreset(row,431000000),undefined);
});

test('DM0DOS schaltet direkt zur Ausgabe zurueck und merkt die ausgewaehlte 10-m-Eingabe', () => {
    const rows = regionalStations([],repeaters,['DE']);
    const row = rows.find(item=>item.station==='DM0DOS' && item.khz===439187.5);
    assert.deepEqual(row.inputs,[431587500,29560000]);
    const toggle = ({hz,mode,station}) => toggleRepeater({hz,mode,tunedStation:station},[]);
    assert.equal(toggle({hz:439187500,mode:'NBFM',station:row}).hz,431587500);
    const input = repeaterPreset(row,29560000);
    assert.equal(input.hz,29560000);
    const back = toggle(input);
    assert.equal(back.hz,439187500);
    assert.equal(toggle(back).hz,29560000);
    assert.equal(toggle({...back,mode:'AM'}),undefined);
    assert.equal(row.khz,439187.5);
    assert.equal(row.inputHz,undefined);
    const other = rows.find(item=>item.station==='DM0DOS' && item.khz===29660);
    assert.deepEqual(other.inputs,[29560000,431587500]);
    const index = stationIndex(rows), plan = dialPlan('1','DE');
    const [group] = dialEntries({min:439187490,max:439187510,country:'DE',plan,index,query:'DM0DOS'});
    assert.equal(group.help.split('\n').at(-1),'-7.6 MHz : 431.5875 MHz · -409.6275 MHz : 29.560 MHz · Träger oder CTCSS 123 Hz');
    assert.equal(toggle(group.target).hz,431587500);
});

test('Unbekannte Eingaben bleiben leer. Alle gespeicherten Werte sind eindeutige absolute Hz', () => {
    const [row] = regionalStations([],[[439175000,'DB0ABC','DE','Test',null,null,'FM']],['DE']);
    assert.doesNotMatch(stationHelp(row), /Eingabe|MHz :/);
    assert.equal(toggleRepeater({hz:439175000,mode:'NBFM',tunedStation:row},[]),undefined);
    for (const [hz,,,,,,,meta] of repeaters) {
        if (!meta?.inputs) continue;
        assert.ok(meta.inputs.length && new Set(meta.inputs).size===meta.inputs.length);
        assert.ok(meta.inputs.every(value=>Number.isSafeInteger(value) && value>0 && value!==hz && value<=1766000000));
    }
});

test('Alle 120 deutschen Befunde und F1ZBU werden pro Ausgabe angewandt und sind im Offlinebestand', () => {
    const review = JSON.parse(readFileSync(new URL('../scripts/repeater-review.json',import.meta.url)));
    const de = review.filter(r=>r.country==='DE');
    assert.equal(de.length,120);
    assert.equal(new Set(de.map(r=>r.call)).size,115);
    assert.equal(new Set(review.map(r=>[r.country,r.call,r.hz].join('/'))).size,121);
    const raw = review.map(({hz,call,country,offset,input,hint})=>{
        const row = [hz,call,country,'Ort',null,null,country==='DE' ? 'DMR' : 'D-STAR'];
        const reported = offset == null ? input || hint : hz + offset;
        if (reported) row.push({inputs:[reported]});
        return row;
    });
    const merged = mergeRepeaters(raw,{rows:[]});
    for (const {country,call,hz,output = hz,status,format,input,hint,sources} of review) {
        const name = call+' '+hz;
        assert.ok(sources.length && sources.every(url=>url.startsWith('https://')),name);
        for (const rows of [merged,repeaters]) {
            const matches = rows.filter(r=>r[0]===output && r[1]===call && r[2]===country);
            assert.equal(matches.length,1,name);
            const [,,,,,,mode,meta] = matches[0];
            assert.equal(mode,format || 'DMR',name);
            const expected = status==='reversed' ? hz : input;
            assert.deepEqual(meta?.inputs,expected ? [expected] : undefined,name);
            assert.equal(meta?.suggestedInput,hint,name);
            assert.equal(meta?.inputStatus,['mode','verified','reversed'].includes(status) ? undefined : status,name);
            if (hz!==output) assert.ok(!rows.some(r=>r[0]===hz && r[1]===call && r[2]===country),name);
        }
    }
});

test('F1ZBU bleibt ein Multimode-Relais mit einer Eingabe in Liste und Skala', () => {
    const rows = regionalStations([],repeaters,['FR']);
    for (const query of ['F1ZBU DMR','F1ZBU D-STAR','F1ZBU C4FM']) {
        const matches = matchingStations(rows,{query});
        assert.equal(matches.length,1);
        const [row] = matches;
        assert.equal(row.khz,433025);
        assert.equal(stationHelp(row).split('\n').at(-1),'-1.6 MHz : 431.425 MHz');
        const [group] = dialEntries({min:433024999,max:433025001,country:'FR',plan:dialPlan('1','FR'),index:stationIndex(rows),query});
        assert.equal(group.help,stationHelp(row));
        assert.equal(row.mode,'DMR');
        const first = toggleRepeater({hz:433025000,mode:'DMR',tunedStation:row});
        assert.equal(first.hz,431425000);
        assert.equal(toggleRepeater({...first,tunedStation:first.station}).hz,433025000);
    }
});

test('Hinweise erst nach Auswahl umschalten, Simplex und ungeklaerte Faelle nie', () => {
    const rows = regionalStations([],repeaters,['DE']);
    const find = (call,hz)=>rows.find(r=>r.station===call && r.khz*1000===hz);
    const toggle = row=>toggleRepeater({hz:row.khz*1000,mode:row.mode,tunedStation:row});
    const hint = find('DB0PR',438287500);
    assert.equal(hint.inputs,undefined);
    assert.match(stationHelp(hint),/Unbestätigt\n-7.6 MHz : 430.6875 MHz$/);
    assert.equal(toggle(hint),undefined);
    const selected = repeaterPreset(hint,430687500);
    const back = toggle(selected.station);
    assert.equal(back.hz,438287500);
    assert.equal(toggle(back.station).hz,430687500);
    for (const row of [find('DB0AFU',430387500),find('DB0DE',438075000)]) {
        assert.match(stationHelp(row),/(Simplex ohne Versatz|Frequenzpaar ungeklärt)$/);
        assert.equal(toggle(row),undefined);
        assert.equal(repeaterPreset(row,430475000),undefined);
    }
    const old = find('DB0HYT',439512500);
    assert.match(stationHelp(old),/Historische Angabe\n-7.6 MHz : 431.9125 MHz$/);
    assert.equal(toggle(old).hz,431912500);
    assert.equal(toggle(find('DB0HYT',439350000)),undefined);
    assert.equal(find('DB0SEN',439543750).format,'D-STAR');
    assert.deepEqual(find('DB0SEN',438525000).inputs,[430925000]);
});

test('Neue direkte Angaben und andere Ausgaben bleiben vom HearHam-Abgleich getrennt', () => {
    const hh = [[438287500,'DB0PR','DE','Armstedt',null,null,'DMR',{inputs:[430687500]}],
        [438287500,'DB0PR','FR','Grenze',null,null,'DMR'],
        [438300000,'DB0PR','DE','Ort',null,null,'DMR'],
        [439512500,'DB0HYT','DE','Ort',null,null,'DMR',{inputs:[440112500]}]];
    const afu = {credit:'afu.tools',rows:[
        [438287500,'DB0PR','DE','Ort','','FM',null,null,[430700000,29560000]],
        [439512500,'DB0HYT','DE','Ort','','DMR',null,null,[431900000]]
    ]};
    const merged = mergeRepeaters(hh,afu);
    const pr = merged.filter(r=>r[1]==='DB0PR');
    assert.deepEqual(pr.map(row=>row[7]),[{credit:'afu.tools',inputs:[430700000,29560000]},undefined,undefined]);
    assert.deepEqual(merged.find(r=>r[1]==='DB0HYT')[7],{credit:'afu.tools',inputs:[431900000]});
});

test('FR und CH sind vollstaendig belegt oder gekennzeichnet und erneut importierbar', () => {
    const data = JSON.parse(readFileSync(new URL('../scripts/repeaters-fr-ch.json',import.meta.url)));
    const rows = repeaters.filter(row=>['FR','CH'].includes(row[2]));
    const merged = mergeRepeaters(rows,{rows:[]}).filter(row=>['FR','CH'].includes(row[2]));
    assert.deepEqual(merged,rows);
    for (const country of ['FR','CH']) {
        const actual = regionalStations([],rows,[country]);
        assert.equal(actual.length,data[country].stations.length);
        for (const [hz,call,place,grid,format,inputs,status,source] of data[country].stations) {
            const id = [country,call,hz,place].join(' ');
            const hits = actual.filter(r=>r.station===call && r.khz===hz/1000 && r.city===place);
            assert.equal(hits.length,1,id);
            const [row] = hits;
            assert.equal(row.format,format,id);
            assert.ok(format.split('/').every(m=>['FM','DMR','C4FM','D-STAR','P25'].includes(m)),id);
            assert.ok(source.split('+').every(key=>data.sources[key]?.startsWith('https://')),id);
            assert.ok(inBand(hz) && row.aliases.includes(grid),id);
            assert.deepEqual(inputFrequencies(hz,inputs),inputs,id);
            assert.equal(row.inputStatus,status || undefined,id);
            if (status==='unconfirmed') {
                assert.equal(inputs.length,1,id);
                assert.equal(row.suggestedInput,inputs[0],id);
                assert.equal(row.inputs,undefined,id);
            } else {
                assert.equal(row.suggestedInput,undefined,id);
                assert.equal(!inputs.length,['simplex','unclear'].includes(status),id);
                assert.deepEqual(row.inputs,inputs.length ? inputs : undefined,id);
            }
        }
    }
});

test('Beim REF-Abgleich bleiben Mehrfacheingaben und Crossband an der richtigen Ausgabe', () => {
    const rows = regionalStations([],repeaters,['FR']);
    const find = (call,hz)=>rows.find(r=>r.station===call && r.khz===hz/1000);
    const row = find('F1ZDD',430237500);
    assert.deepEqual(row.inputs,[439637500,29160000,50520000]);
    assert.match(stationHelp(row),/\+9\.4 MHz : 439\.6375 MHz · -401\.0775 MHz : 29\.160 MHz · -379\.7175 MHz : 50\.520 MHz · CTCSS 67 Hz$/);
    const selected = repeaterPreset(row,29160000);
    const toggle = ({hz,mode,station})=>toggleRepeater({hz,mode,tunedStation:station},rows);
    assert.equal(toggle(selected).hz,430237500);
    assert.equal(toggle(toggle(selected)).hz,29160000);
    assert.deepEqual(find('F1ZIG',145337500).inputs,[432650000]);
    assert.deepEqual(find('F1ZIG',432650000).inputs,[145337500]);
    assert.deepEqual(find('F5ZNN',145650000).inputs,[145050000,430650000]);
    assert.deepEqual(find('F5ZPX',431825000).inputs,[430225000]);
    assert.equal(find('F1ZTK',430550000),undefined);
    assert.deepEqual(find('F1ZTK',439950000).inputs,[430550000]);
    assert.equal(find('F1ZLZ',430062500).format,'C4FM/D-STAR/DMR');
    assert.equal(find('F1ZLJ',430212500).inputStatus,'simplex');
    assert.equal(find('F6ZBB',430225000).inputStatus,'unclear');
    assert.equal(find('F1ZPN',430430000).inputStatus,'unclear');
});

test('Schweizer Betriebsarten, Standorte und besondere Ablagen bleiben getrennt', () => {
    const rows = regionalStations([],repeaters,['CH']);
    const find = (station,khz)=>rows.find(row=>row.station===station && row.khz===khz);
    assert.match(stationHelp(find('HB9DD',439487.5)),/-7\.5 MHz : 431\.9875 MHz · CTCSS 103,5 Hz$/);
    assert.deepEqual(find('HB9DD',1297100).inputs,[1270100000]);
    assert.equal(find('HB9DD',438437.5).format,'D-STAR/C4FM');
    assert.equal(find('HB9DD-9',438437.5).format,'FM/DMR');
    assert.equal(find('HB9DD',439512.5).inputStatus,'unclear');
    assert.deepEqual(find('HB9ID',144575).inputs,[432675000]);
    assert.equal(find('HB9BO',145612.5).format,'DMR/D-STAR');
    assert.equal(find('HB9MM',438850).format,'FM/DMR/D-STAR/C4FM');
    assert.equal(matchingStations(rows,{query:'HB9UHF-L Muttenz'})[0].station,'HB9UF');
    const near = grid=>regionalStations([],repeaters,['DE'],locatorRange(grid,6))
        .filter(row=>row.station==='HB9DR' && row.khz===438675).map(row=>[row.city,row.format,row.inputs]);
    assert.deepEqual(near('JN47TL'),[['Rheineck (SG)','DMR',[431075000]]]);
    assert.deepEqual(near('JN47QJ'),[['St. Gallen (SG)','D-STAR',[431075000]]]);
});

test('Oeffnung steht hinter dem Frequenzpaar und bleibt der jeweiligen Eingabe zugeordnet', () => {
    const rows = regionalStations([],repeaters,['DE','CH','FR']);
    const find = (name,khz)=>rows.find(row=>row.station===name && row.khz===khz);
    const last = row=>stationHelp(row).split('\n').at(-1);
    assert.equal(last(find('DB0FRG',438700)),'-7.6 MHz : 431.100 MHz · 1750 Hz');
    assert.equal(last(find('F1ZDG',145625)),'-0.6 MHz : 145.025 MHz · 1750 Hz oder CTCSS 67 Hz');
    assert.equal(last(find('HB9F',51850)),'-0.6 MHz : 51.250 MHz · CTCSS 94,8 Hz');
    const cross = find('DF0MOT',29670);
    const lines = ['-0.1 MHz : 29.570 MHz · Träger','+401.355 MHz : 431.025 MHz · CTCSS 67 Hz'];
    assert.deepEqual(stationHelp(cross).split('\n').slice(-2),lines);
    assert.deepEqual(stationHelp(repeaterPreset(cross,431025000).station).split('\n').slice(-2),lines);
    const sites = rows.filter(r=>r.station==='HB9UF' && r.khz===439150);
    assert.deepEqual(sites.map(r=>[r.city,last(r)]),[
        ['Winterthur (ZH)','-7.6 MHz : 431.550 MHz · CTCSS 88,5 Hz'],
        ['Zofingen (AG)','-7.6 MHz : 431.550 MHz · CTCSS 71,9 Hz']
    ]);
    assert.doesNotMatch(last(find('F1ZBU',433025)),/CTCSS|1750 Hz/);
});

test('Nur FM-Sendeton der passenden Eingabe, keine Empfangstoene oder digitalen Kennungen', () => {
    const source = {frequency:145600000,offset:-600000,callsign:'K1XYZ',operational:1,mode:'FM',decode:'88.5'};
    const station = [145600000,'K1XYZ','US','Test',null,null,'FM',{inputs:[145000000]}];
    const access = (...rows)=>mergeRepeaters([station],{rows:[]},rows.map(row=>({...source,...row})))
        .find(r=>r[1]==='K1XYZ')[7].access;
    assert.deepEqual(access({encode:'71.9'}),{145000000:[71.9]});
    assert.deepEqual(access({encode:'1 750,0'}),{145000000:[1750]});
    assert.equal(access({encode:'88.5'},{encode:'67'}),undefined);
    assert.equal(access({encode:'88.5',offset:-500000},{encode:'88.5',mode:'C4FM'},
        {encode:'88.5',mode:'DMR'},{encode:'88.5',operational:0}),undefined);
    for (const encode of [null,'','0','CC1','DCS023','103','71.9/88.5']) assert.equal(access({encode}),undefined);
});

test('Alle gespeicherten Oeffnungsarten sind rueckverfolgbar und gelten nur fuer vorhandene FM-Eingaben', () => {
    const data = JSON.parse(readFileSync(new URL('../scripts/repeater-access.json',import.meta.url)));
    const stations = regionalStations([],repeaters,[...new Set(repeaters.map(r=>r[2]))]);
    const index = new Map();
    for (const row of stations) {
        if (!row.access) continue;
        assert.ok(row.format.split('/').includes('FM'),row.station);
        for (const [input,methods] of Object.entries(row.access)) {
            assert.ok(row.inputs.includes(+input),row.station);
            assert.ok(methods.length && methods.every(n=>n==='carrier' || n===1750 || n>=67 && n<=254.1));
            const id = [row.country,row.khz*1000,row.station,input].join('/');
            if (!index.has(id)) index.set(id,[]);
            index.get(id).push(row);
        }
    }
    for (const [country,hz,call,input,methods,source,grid] of data.rows) {
        const id = [country,hz,call,input].join('/');
        const matches = index.get(id)?.filter(row=>!grid || row.aliases.includes(grid));
        assert.match(data.sources[source],/^https:\/\//);
        assert.equal(matches?.length,1,id);
        assert.deepEqual(matches[0].access[input],methods,id);
    }
});
