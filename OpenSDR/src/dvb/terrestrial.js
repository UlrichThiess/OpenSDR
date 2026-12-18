// Automatische Erkennung. Erst gepruefte L1- bzw. TPS-Daten legen den Standard fest.
import { Terrestrial } from './ofdm.js';
import { Terrestrial2 } from './t2-ofdm.js';

export class DvbReceiver {
    constructor(send,preferred=null) {
        this.send=send;
        this.preferred=preferred;
        this.reset();
    }
    reset() {
        // Nach kurzer Unterbrechung zuerst den bekannten T2-Datenstrom
        // suchen. Nach 300 ms wieder beide Standards pruefen.
        this.preferT2=this.standard==='DVB-T2' ? 2400000 : 0;
        this.standard=null;
        this.t2 ??= new Terrestrial2(group=>this.send({group},[group.data.buffer,group.weight.buffer]),lock=>{
            if (lock) {
                this.standard='DVB-T2';
                this.send({lock});
            } else {
                // Die neue P1-Suche kann noch Daten im selben Puffer finden.
                this.send({lock:null});
                this.reset();
            }
        },this.preferred);
        this.t=new Terrestrial(rate=>{
            this.send({rate});
            return { push:soft=>this.send({soft}) };
        },lock=>{
            if (lock) {
                this.standard='DVB-T';
                this.send({lock:{ ...lock,standard:this.standard,guard:'1/'+lock.guard }});
            } else if (this.standard==='DVB-T') this.lost();
        });
    }
    lost() {
        if (this.standard) this.send({lock:null});
        this.t2.discontinuity();
        this.reset();
    }
    push(re,im,input) {
        if (this.standard!=='DVB-T') this.t2.push(re,im,input);
        if (this.standard==='DVB-T2') return;
        this.preferT2=Math.max(0,this.preferT2-re.length);
        if (!this.preferT2) this.t.push(re,im);
    }
}
