// OpenSDR, GPL-3.0-or-later.
// ZIP (Store). CRC und Archivaufbau blockweise ausserhalb der Empfangsschleife.
const table = Uint32Array.from({ length:256 }, (_,n) => {
    for (let i=0; i<8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    return n;
});
function crc32(bytes, crc=0) {
    crc = ~crc;
    for (let i=0; i<bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 255];
    return ~crc >>> 0;
}
const encoder = new TextEncoder();
function json(name, value) {
    const bytes = encoder.encode(JSON.stringify(value,null,2)+'\n');
    return { name, blob:new Blob([bytes]), crc:crc32(bytes) };
}
function zip(files) {
    const parts = [], directory = [];
    const now = new Date();
    const time = now.getHours()<<11 | now.getMinutes()<<5 | now.getSeconds()>>1;
    const date = (now.getFullYear()-1980)<<9 | (now.getMonth()+1)<<5 | now.getDate();
    let offset = 0, size = 0;
    for (const { name,blob,crc } of files) {
        const path = encoder.encode(name);
        const header = new DataView(new ArrayBuffer(30));
        header.setUint32(0,0x04034b50,true);
        header.setUint16(4,20,true);
        header.setUint16(10,time,true);
        header.setUint16(12,date,true);
        header.setUint32(14,crc,true);
        header.setUint32(18,blob.size,true);
        header.setUint32(22,blob.size,true);
        header.setUint16(26,path.length,true);
        parts.push(header,path,blob);
        const entry = new DataView(new ArrayBuffer(46));
        entry.setUint32(0,0x02014b50,true);
        entry.setUint16(4,20,true);
        new Uint8Array(entry.buffer,6,26).set(new Uint8Array(header.buffer,4));
        entry.setUint32(42,offset,true);
        directory.push(entry,path);
        size += entry.byteLength+path.length;
        offset += header.byteLength+path.length+blob.size;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,files.length,true);
    end.setUint16(10,files.length,true);
    end.setUint32(12,size,true);
    end.setUint32(16,offset,true);
    return new Blob([...parts,...directory,end],{ type:'application/zip' });
}

const chunks = [];
let crc = 0;
self.onmessage = ({ data }) => {
    const { iq,count,decoder,statistics,history } = data;
    if (iq) {
        // OpenRSP bridge.cpp liefert exakt int16 / 32768. Der letzte
        // Block kann gekuerzt sein, Q beginnt trotzdem bei der vollen Laenge.
        const bytes = new Uint8Array(count*4);
        const view = new DataView(bytes.buffer);
        const q = iq.length/2;
        for (let i=0; i<count; i++) {
            view.setInt16(4*i,iq[i]*32768,true);
            view.setInt16(4*i+2,iq[q+i]*32768,true);
        }
        crc = crc32(bytes,crc);
        chunks.push(new Blob([bytes]));
        // Nach der Blob-Kopie kann der Ring den Puffer sofort wiederverwenden.
        self.postMessage({ iq,index:data.index },[iq.buffer]);
        return;
    }
    const blob = new Blob(chunks);
    if (blob.size !== decoder.samples*4) throw Error('DVB I/Q length');
    self.postMessage(zip([{name:'recording.ci16',blob,crc},json('decoder.json',decoder),
        json('statistics.json',statistics),json('history.json',history)]));
};
