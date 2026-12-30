// Der Datenstrom hat keine vorgeschriebene Zeichencodierung. Bei Luecken
// niemals Bits aus zwei getrennten Empfangsabschnitten zu einem Byte verbinden.
const hex = Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0').toUpperCase());
const printable = b=>b>=32 && b<=126 || b===10 || b===13 || b===9;

export class Output {
    bytes = [];
    count = 0;
    tail = 0;
    gap() { this.count = this.tail = 0; }
    clear() { this.bytes = []; }
    append(bits) {
        for (const bit of bits) {
            this.tail = (this.tail<<1)|bit;
            if (++this.count===8) {
                this.bytes.push(this.tail);
                this.gap();
            }
        }
        if (this.bytes.length>4096) this.bytes.splice(0,this.bytes.length-4096);
    }
    text(format) {
        const {bytes} = this;
        if (format==='auto') {
            const recent = bytes.slice(-128);
            format = recent.length>=8 && recent.filter(printable).length>.95*recent.length ? 'ascii' : 'hex';
        }
        if (format==='hex') return bytes.map(b=>hex[b]).join(' ');
        return bytes.map(b=>printable(b) ? String.fromCharCode(b) : '·').join('').replace(/\r\n?/g,'\n');
    }
}
