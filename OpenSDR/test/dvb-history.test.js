import test from 'node:test';
import assert from 'node:assert/strict';
import { DvbHistory } from '../src/dvb/history.js';

test('DVB-Verlauf erfasst 60 Sekunden, Lastspitzen, einzelne Worker und zeitlich zugeordnete USB-Fehler',t=>{
    let now=0,tick,callback,cleared=false,disconnected=false;
    t.mock.method(performance,'now',()=>now);
    const host={
        setInterval(fn,ms) { tick=fn; assert.equal(ms,100); return 42; },
        clearInterval(id) { assert.equal(id,42); cleared=true; },
        PerformanceObserver:class {
            static supportedEntryTypes=['longtask'];
            constructor(fn) { callback=fn; }
            observe() {}
            takeRecords() { return []; }
            disconnect() { disconnected=true; }
        }
    };
    const h=new DvbHistory(()=>({frequencyHz:570e6}),()=>{},host);
    h.start();
    for(let i=0;i<650;i++) { now=i*100; tick(); h.count('decoded',5); }
    now=64999;
    h.event('test');
    h.decoder({transportGap:{pid:2210,track:'video',reason:'continuity'},sentAt:performance.timeOrigin+64150});
    h.decoder({videoError:{name:'EncodingError',discarded:16,retained:67},sentAt:performance.timeOrigin+64400});
    h.input({rspGaps:11,rspGapOffsets:[{at:8000,missing:320}],rspRestarts:1,rspDroppedBytes:160},
        {rspGaps:10,rspRestarts:0,rspDroppedBytes:0},1600000,8e6);
    h.decoder({status:{counts:{compressedOverflows:1},metrics:{decoderBusyPct:67,decoderQueue:6}},
        times:{fec1QueueMs:[1,3],fec2WorkMs:[12,13],decoderWaitMs:[2]}});
    callback({getEntries:()=>[{startTime:63200,duration:95}]});
    const report=h.report('test');
    assert.equal(report.seconds.length,60);
    assert.equal(report.durationMs,59999);
    assert.ok(report.seconds.every(r=>r.counts.decoded===50));
    assert.equal(report.seconds.at(-2).metrics.mainLongTaskMs.max,95);
    const {metrics,counts,events}=report.seconds.at(-1);
    assert.equal(metrics.fec1QueueMs.mean,2);
    assert.equal(metrics.fec2WorkMs.max,13);
    assert.equal(metrics.pendingSignalMs.mean,200);
    assert.equal(metrics.decoderBusyPct.mean,67);
    assert.equal(counts.usbGaps,1);
    assert.equal(counts.rspDroppedBytes,160);
    assert.equal(counts.compressedOverflows,1);
    assert.equal(counts.videoPacketErrors,1);
    assert.equal(events.find(e=>e.type==='transportGap').pid,2210);
    assert.equal(events.find(e=>e.type==='videoError').retained,67);
    const gap=events.find(e=>e.type==='usbGap');
    assert.equal(gap.offsetMs,1);
    assert.equal(gap.utc,report.endUtc);
    h.stop();
    now+=90000;
    assert.ok(cleared && disconnected);
    assert.deepEqual(h.report('test'),report);
    h.start();
    assert.equal(h.report('test').seconds.length,1);
    h.stop();
});

test('DVB-Verlauf trennt erfolgreiche Nachkorrektur, Restfehler und Worker-Verlust nach Lockwechsel',()=>{
    const h=new DvbHistory(()=>({frequencyHz:570e6}),()=>{},{});
    h.start();
    h.decoder({fecGroup:{firstBlock:0,fecExtendedRecovered:2,fecUncorrectable:1}});
    h.decoder({counters:{fecExtendedRecovered:2,fecUncorrectable:1,ldpcIterations:180}});
    h.decoder({lock:null,counters:{fecExtendedRecovered:2,fecUncorrectable:1,ldpcIterations:190}});
    h.decoder({lock:{plp:0},counters:{}});
    h.decoder({counters:{fecWorkerLost:45,ldpcIterations:12}});
    h.stop();
    const row=h.report('test').seconds[0];
    assert.equal(row.counts.fecExtendedRecovered,2);
    assert.equal(row.counts.fecUncorrectable,1);
    assert.equal(row.counts.fecWorkerLost,45);
    assert.equal(row.counts.ldpcIterations,202);
    assert.equal(row.events.find(e=>e.type==='fecGroup').firstBlock,0);
});
