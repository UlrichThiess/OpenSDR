import { CwDecoder } from '../cw/decoder.js';

// Nur vollstaendige Rufzeichen uebernehmen, keine freien CW-Texte,
// Rapportziffern oder unvollstaendigen Buchstaben. Auch z.B. EA8/DL1ABC/P.
function validSstvCall(call) {
    return typeof call==='string' && call.length<=20 &&
        /^(?:[A-Z0-9]{1,4}\/)?(?:[A-Z]{1,2}|[0-9][A-Z]{1,2}|[A-Z][0-9][A-Z])\d{1,3}[A-Z]{1,4}(?:\/[A-Z0-9]{1,4})?$/.test(call);
}

// MMSSTV FSKID: 2100 Hz Vorlauf, ein Startbit und 6-Bit-Zeichen
// mit niederwertigstem Bit zuerst. Nur mit passender Pruefsumme melden.
class FskId {
    constructor({colors,ms},start,offset) {
        this.until = 3500;
        this.power = (t,hz) => colors.powerAt(start+(t-12)*ms,start+t*ms,hz+offset);
    }

    // t in ms ab der letzten bestaetigten Bildzeile. Die Mitte jedes
    // Bits liegt auch bei schwankenden Flanken im konstanten Ton.
    read(t) {
        if (this.next==null) {
            if (t<95 || t>this.until || this.power(t,1900)<Math.max(.24,2*this.power(t,2100)) ||
                this.power(t-25,2100)<.22 || this.power(t-70,2100)<.22) return;
            // Bei der Erkennung sind rund 8 ms vom Startbit vergangen.
            // Das erste 12-ms-Messfenster im naechsten Bit zentrieren.
            this.next = t+26;
            this.call = '';
            this.bits = this.value = this.sum = 0;
            this.header = this.end = false;
            return;
        }
        if (t<this.next) return;
        this.next += 22;
        const one=this.power(t,1900), zero=this.power(t,2100);
        if (Math.max(one,zero)<.14 || Math.max(one,zero)<2*Math.min(one,zero)) {
            this.next = null;
            return;
        }
        if (one>zero) this.value |= 1<<this.bits;
        if (++this.bits<6) return;
        const value = this.value;
        this.bits = this.value = 0;
        if (!this.header) {
            if (value!==42) this.next = null;
            this.header = true;
        } else if (this.end) {
            this.next = null;
            if (this.sum===value && validSstvCall(this.call.trim())) return this.call.trim();
        } else if (value===1) this.end = true;
        else if (this.call.length>=20) this.next = null;
        else {
            this.call += String.fromCharCode(32+value);
            this.sum ^= value;
        }
    }
}

// Erst am Bildende zusaetzlich CW auswerten. Bei einem Einstieg ohne
// VIS wird das Ende erst nach fuenf fehlenden Syncs sichtbar. Der Ring
// enthaelt auch dann noch den Beginn einer unmittelbar folgenden Kennung.
export class SstvIdentifier {
    constructor(decoder, start, offset) {
        const {ms} = decoder;
        this.start = this.pos = Math.round(start);
        this.step = Math.round(2*ms);
        this.fsk = new FskId(decoder,this.start,offset);
        this.deadline = 3000;
        this.cw = new CwDecoder(ms*1000,{
            tone:1550, bandwidth:2200, searchRadius:1100,
            onText:()=>{ this.reading = true; this.deadline = (this.pos-this.start)/ms+3000; },
            onWord:word=>{
                if (this.cw.quality<60) return;
                const call = word.startsWith('DE') && validSstvCall(word.slice(2)) ? word.slice(2) : word;
                if (validSstvCall(call)) this.call = call;
            }
        });
    }

    extend({now,ms}) {
        const elapsed = (now-this.start)/ms;
        this.deadline = elapsed+3000;
        this.fsk.until = elapsed+3500;
    }

    read({colors,now,ms}) {
        const audio = colors.i;
        while (this.pos+this.step<=now) {
            const index = this.pos%audio.length;
            this.cw.push(audio.subarray(index,index+this.step));
            if (index+this.step>audio.length) this.cw.push(audio.subarray(0,index+this.step-audio.length));
            this.pos += this.step;
            const t = (this.pos-this.start)/ms;
            const call = this.fsk.read(t);
            if (this.fsk.next!=null) this.reading = true;
            if (call) return {type:'id',encoding:'FSK',call};
            if (this.call) return {type:'id',encoding:'CW',call:this.call};
            if (t>=18000 || (t>=this.deadline && this.fsk.next==null)) return {type:'id'};
        }
    }
}
