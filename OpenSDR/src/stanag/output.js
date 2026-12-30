import { Ita2 } from '../ita2.js';

const hex = Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0').toUpperCase());
const printable = b=>b>=32 && b<=126 || b===10 || b===13 || b===9;
export const formats = { auto:'Auto', '5n1':'ITA2 · 5N1', '5e1':'ITA2 · 5E1', '8n1':'ASCII · 8N1', ascii:'ASCII', hex:'HEX' };

// Asynchrone Zeichen sind unabhaengig von den 256-Symbol-Rahmen des Modems.
// Zwischen zwei Zeichen darf die Mark-Phase beliebig lange stehen bleiben.
class Serial {
    constructor(format) {
        this.format=format;
        this.width=format==='8n1' ? 8 : 5;
        this.parity=format==='5e1';
        this.clear();
        this.gap();
    }
    clear() {
        this.text='';
    }
    gap() {
        this.pos=-1;
        this.clean=this.confidence=0;
        this.ita=new Ita2();
    }
    bit(value) {
        if (this.pos<0) {
            if (!value) this.pos=this.code=this.odd=0;
            return;
        }
        if (this.pos<this.width) {
            this.code|=value<<this.pos++;
            this.odd^=value;
            return;
        }
        if (this.parity && this.pos===this.width) {
            this.odd^=value;
            this.pos++;
            return;
        }
        const ascii=this.width===8;
        this.pos=-1;
        if (!value || this.parity && this.odd || ascii && !printable(this.code)) {
            // Ein fehlendes Stoppbit kann bereits der naechste Start sein.
            if (!value) this.pos=this.code=this.odd=0;
            this.clean=0;
            this.confidence=Math.max(0,this.confidence-5);
            if (!this.confidence) this.ita=new Ita2();
            return;
        }
        const char=ascii ? String.fromCharCode(this.code) : this.ita.read(this.code);
        this.text+=char;
        this.clean++;
        // Einzelne zufaellig passende Start-/Stoppbits sind kein Textnachweis.
        // Bei gerader Paritaet oder druckbarem ASCII gibt es ein weiteres Pruefbit.
        if (this.confidence || this.clean>=(ascii || this.parity ? 12 : 22)) {
            this.confidence=Math.min(32,this.confidence ? this.confidence+1 : 12);
        }
    }
}

export class Output {
    bytes=[];
    count=0;
    tail=0;
    serial=['5e1','5n1','8n1'].map(id=>new Serial(id));
    detected=null;
    gap() {
        this.count=this.tail=0;
        for (const stream of this.serial) stream.gap();
        this.restart=true;
    }
    clear() {
        this.bytes=[];
        for (const stream of this.serial) stream.clear();
    }
    append(bits) {
        if (this.restart && bits.length) { this.detected=null; this.restart=false; }
        for (const bit of bits) {
            for (const stream of this.serial) stream.bit(bit);
            this.tail=(this.tail<<1)|bit;
            if (++this.count===8) {
                this.bytes.push(this.tail);
                this.tail=this.count=0;
            }
        }
        for (const stream of this.serial) stream.text=stream.text.slice(-4096);
        if (this.bytes.length>4096) this.bytes.splice(0,this.bytes.length-4096);
        this.detected=this.serial.find(s=>s.confidence && s.text.length)?.format;
    }
    get auto() {
        if (this.detected) return this.detected;
        const recent=this.bytes.slice(-128);
        return recent.length>=8 && recent.filter(printable).length>.95*recent.length ? 'ascii' : 'hex';
    }
    text(format) {
        if (format==='auto') format=this.auto;
        if (format==='hex') return this.bytes.map(b=>hex[b]).join(' ');
        const stream=this.serial.find(s=>s.format===format);
        const text=stream ? stream.text : this.bytes.map(b=>printable(b) ? String.fromCharCode(b) : '·').join('');
        return text.replace(/\r\n?/g,'\n');
    }
}
