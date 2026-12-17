// Automatische Erkennung. Erst gepruefte L1- bzw. TPS-Daten legen den Standard fest.
import { Terrestrial } from './ofdm.js';
import { Terrestrial2 } from './t2-ofdm.js';

export class DvbReceiver {
    constructor(send,preferred=null,mode='auto') {
        this.mode=mode;
        this.send=send;
        this.preferred=preferred;
        this.reset();
    }
    reset() {
        this.standard=null;
        this.t2=this.mode==='DVB-T' ? null : new Terrestrial2(group=>this.send({group},[group.data.buffer]),lock=>{
            if (lock) {
                this.standard='DVB-T2';
                this.send({lock});
            } else this.lost();
        },this.preferred);
        this.t=this.mode==='DVB-T2' ? null : new Terrestrial(rate=>{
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
        this.reset();
    }
    push(re,im) {
        if (this.standard!=='DVB-T') this.t2?.push(re,im);
        if (this.standard!=='DVB-T2') this.t?.push(re,im);
    }
}
