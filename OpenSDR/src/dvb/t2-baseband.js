// OpenSDR, GPL-3.0-or-later. EN 302 755, Abschnitte 5.1 und 5.2.
import { PlpDecoder } from './t2-fec.js';

function headerCrc(b) {
    let v=0;
    for (let i=0; i<9; i++) {
        v^=b[i];
        for (let j=0; j<8; j++) v=((v<<1) ^ (v&128 ? 0xd5 : 0))&255;
    }
    return v^b[9];
}

export class Baseband {
    constructor(packet) {
        this.packet=packet;
        this.buffer=new Uint8Array(188);
        this.buffer[0]=0x47;
        this.position=0; this.good=0; this.errors=0;
    }
    lost() { this.position=0; this.errors++; }
    push(b) {
        if (!b || b.length<10 || (b[0]>>6)!==3) return this.lost();
        const hem=headerCrc(b);
        const upl=b[2]*256+b[3], dfl=b[4]*256+b[5], sync=b[7]*256+b[8];
        const npd=(b[0]>>2)&1, issy=(b[0]>>3)&1;
        const size=hem ? 187+npd : upl/8;
        if (hem>1 || (!hem && (b[6]!==71 || upl%8 || size<188+npd || size>188+npd+3 ||
            (!issy && size!==188+npd))) || dfl%8 || dfl>(b.length-10)*8 ||
            (sync!==65535 && (sync%8 || sync/8>=size || sync>dfl))) return this.lost();
        const end=10+dfl/8, first=hem?0:1;
        if (this.size!==size || this.hem!==hem) this.position=0;
        this.hem=hem; this.size=size;
        let at=10;
        // SYNCD nennt die naechste Paketgrenze. Nach einer Luecke niemals
        // Nutzbytes aus verschiedenen BBFRAMEs zu einem Paket zusammenfuegen.
        if (sync!==65535 && (size-this.position)%size!==sync/8) {
            this.position=0; at+=sync/8;
        } else if (sync===65535 && !this.position) return;
        while (at<end) {
            const count=Math.min(size-this.position,end-at);
            const left=Math.max(first,this.position), right=Math.min(first+187,this.position+count);
            if (right>left) this.buffer.set(b.subarray(at+left-this.position,at+right-this.position),1+left-first);
            this.position+=count; at+=count;
            if (this.position===size) {
                this.position=0; this.good++;
                this.packet(this.buffer);
            }
        }
    }
}

export class T2Fec extends Baseband {
    constructor(config,packet) {
        super(packet);
        this.blocks=0; this.fecFailures=0; this.stats={};
        this.config=config;
    }
    record(stats) {
        for (const [key,n] of Object.entries(stats)) this.stats[key]=(this.stats[key] || 0)+n;
    }
    accept(bb) {
        this.blocks++;
        if (!bb) this.fecFailures++;
        this.push(bb);
    }
    receive({data,blocks,interleaved,weight}) {
        // Bei paralleler Korrektur liefern die Worker fertige BBFRAMEs.
        // Der Hauptdecoder braucht die LDPC-Tabellen nur im lokalen Betrieb.
        this.decoder ??= new PlpDecoder(this.config);
        this.decoder.decode(data,blocks,interleaved,bb=>this.accept(bb),weight);
        this.record(this.decoder.stats);
    }
}
