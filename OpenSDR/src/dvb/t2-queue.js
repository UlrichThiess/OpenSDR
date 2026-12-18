// OpenSDR, GPL-3.0-or-later.
// Nur die FEC der unabhaengigen TI-Bloecke darf parallel laufen.
// BBFRAMEs, Signalwechsel, Diagnosen und Empfangsquittungen bleiben geordnet.
export class T2Queue {
    constructor(create, count, deliver, maxSamples=Infinity, timing) {
        this.timing=timing;
        this.create=create;
        this.limit=count;
        this.deliver=deliver;
        this.slots=[];
        this.queue=[];
        this.maxSamples=maxSamples;
        this.pending=0;
    }
    push(block) {
        if ('lock' in block) this.config=block.lock?.config;
        // Bei anhaltender Ueberlast nur ganze TI-Bloecke auslassen.
        // P1, Piloten, Programmtabellen und die Reihenfolge bleiben erhalten.
        if (block.group && this.pending>=this.maxSamples) {
            // Die aelteste noch nicht gestartete Gruppe ersetzen. Laufende
            // Auftraege, Lockwechsel und Quittungen bleiben an ihrer Position.
            const oldest=this.queue.find(item=>item.waiting);
            if (oldest) {
                oldest.waiting=false;
                oldest.block={ skipped:oldest.block.group.blocks };
            } else block={ skipped:block.group.blocks };
        }
        this.pending+=block.consumed || 0;
        const item={ block, config:this.config };
        if (block.group && item.config && this.limit) {
            item.waiting=true;
            item.queued=performance.now();
            if (this.slots.length<this.limit && this.slots.every(s=>s.busy)) {
                try { this.slots.push({worker:this.create()}); }
                catch (error) { this.fallback(error); }
            }
        }
        this.queue.push(item);
        this.pump();
    }
    fallback(error) {
        // Ohne Unterstuetzung fuer verschachtelte Worker lokal weiterrechnen.
        this.limit=0;
        console.warn('DVB-T2 worker',error);
    }
    pump() {
        for (const item of this.queue) {
            if (!item.waiting) continue;
            if (!this.limit) { item.waiting=false; continue; }
            const slot=this.slots.find(s=>!s.busy);
            if (!slot) break;
            item.waiting=false;
            item.active=slot.busy=true;
            const { worker }=slot, { group }=item.block;
            worker.onmessage=({data})=>{
                item.block={frames:data.frames ?? data};
                if (data.failures?.length) {
                    item.block.failures=data.failures;
                    item.block.signal=group.signal;
                }
                if (data.stats) item.block.stats=data.stats;
                if (this.timing && data.frames) {
                    const prefix='fec'+(this.slots.indexOf(slot)+1);
                    const received=performance.now();
                    this.timing(prefix+'QueueMs',item.posted-item.queued);
                    this.timing(prefix+'WaitMs',data.wait);
                    this.timing(prefix+'WorkMs',data.work);
                    this.timing(prefix+'ReturnMs',Math.max(0,performance.timeOrigin+received-data.sentAt));
                    item.ready=received;
                }
                item.active=slot.busy=false;
                this.pump();
            };
            worker.onerror=worker.onmessageerror=event=>{
                event.preventDefault?.();
                worker.terminate();
                this.fallback(event.message);
                // Bei einem fehlgeschlagenen Transfer fehlen alle BBFRAMEs
                // dieser Gruppe. Den naechsten TS-Anfang neu synchronisieren.
                item.block={frames:Array(group.blocks).fill(null),stats:{fecWorkerLost:group.blocks}};
                item.active=slot.busy=false;
                this.pump();
            };
            try {
                item.posted=performance.now();
                // Zusatzarbeit nur ohne Warteschlange und mit mindestens
                // einem weiteren freien Platz fuer die naechste Gruppe.
                const reserve=this.limit>=3 && this.pending<this.maxSamples/4 &&
                    this.slots.filter(s=>s.busy).length<this.limit && item.posted-item.queued<20;
                worker.postMessage({config:item.config,group,reserve,posted:performance.timeOrigin+item.posted},[group.data.buffer,group.weight.buffer]);
            } catch (error) {
                this.fallback(error);
                item.active=slot.busy=false;
            }
        }
        while (this.queue.length && !this.queue[0].active && !this.queue[0].waiting) {
            const {block,ready}=this.queue.shift();
            if (ready != null) this.timing('fecOrderWaitMs',performance.now()-ready);
            this.pending-=block.consumed || 0;
            this.deliver(block);
        }
    }
}
