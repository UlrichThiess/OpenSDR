// ISO/IEC 13818-1 und EN 300 468. Keine Wiedergabe verschluesselter Dienste.
const be16 = (b, i) => (b[i] << 8) | b[i+1];
const length12 = (b, i) => be16(b,i) & 4095;
const pid13 = (b, i) => be16(b,i) & 8191;
const videoTypes = new Map([[2,'MPEG-2'],[27,'H.264'],[36,'HEVC']]);
const audioTypes = new Map([[3,'MP2'],[4,'MP2'],[15,'AAC'],[17,'AAC-LATM']]);

export function validCrc(bytes) {
    let v = -1;
    for (const byte of bytes) {
        v ^= byte << 24;
        for (let j = 0; j < 8; j++) v = (v << 1) ^ (v < 0 ? 0x04c11db7 : 0);
    }
    return v === 0;
}

function text(bytes) {
    const utf = bytes[0] === 21;
    const skip = bytes[0] === 16 ? 3 : bytes[0] < 32 ? 1 : 0;
    return new TextDecoder(utf ? 'utf-8' : 'windows-1252').decode(bytes.subarray(skip)).replace(/[\x00-\x1f]/g,'').trim();
}

function descriptors(b, offset, end, each) {
    while (offset+2 <= end) {
        const tag = b[offset++], n = b[offset++];
        if (offset+n > end) return;
        each(tag, b.subarray(offset,offset+n)); offset += n;
    }
}

export class Transport {
    constructor(update, payload, preferred = null, onGap) {
        this.onGap = onGap;
        this.update = update; this.payload = payload;
        this.services = new Map(); this.names = new Map(); this.sections = new Map();
        this.pes = new Map(); this.cc = new Map(); this.preferred = preferred;
        this.selected = null; this.published = ''; this.patVersion = -1;
    }
    discontinuity() {
        // Keine angefangenen Pakete ueber eine Empfangsluecke hinweg verbinden.
        this.sections.clear(); this.cc.clear(); this.pes.clear();
        this.pendingPat = null;
    }
    select(id) {
        this.preferred = id;
        this.publish();
    }
    publish() {
        const rows = [...this.services.values()].filter(r => r.ready).map(r => ({
            ...r, label: this.names.get(r.id) || 'TV ' + r.id
        }));
        // Connect-Dienste teilen sich ein Hinweisbild. HbbTV allein reicht
        // zur Erkennung nicht aus, auch normale Fernsehprogramme haben AITs.
        const portals = rows.filter(r => r.hbbtv && r.video && !r.audio);
        for (const r of portals) {
            if (/^(?:freenet TV connect)$|\(connect\)$/i.test(r.label) ||
                portals.some(other => other !== r && other.videoPid === r.videoPid)) r.internet = true;
        }
        const playable = rows.filter(r => r.video && !r.locked && !r.internet);
        const row = playable.find(r => r.id === this.preferred) || playable.find(r => r.id === this.selected?.id) || playable[0];
        if (row?.videoPid !== this.selected?.videoPid || row?.audioPid !== this.selected?.audioPid) {
            this.pes.clear();
            // Beim erneuten Anwaehlen beginnt die Paketzaehlung fuer den Dienst neu.
            this.cc.delete(row?.videoPid);
            this.cc.delete(row?.audioPid);
        }
        this.selected = row;
        const key = JSON.stringify([rows, row?.id]);
        if (this.published !== key) { this.published = key; this.update(rows, row?.id ?? null); }
    }
    table(pid, b) {
        const end = b.length - 4;
        if (end < 8 || !(b[5] & 1) || !validCrc(b)) return;
        if (pid === 0 && b[0] === 0) {
            const version = be16(b,3)*32 + ((b[5]>>1)&31);
            if (version === this.patVersion || b[6]>b[7] || (end-8)%4) return;
            // Die neue PAT erst nach allen Abschnitten uebernehmen. Eine
            // Versionsaenderung allein macht vorhandene PMTs nicht ungueltig.
            const count = b[7]+1;
            if (this.pendingPat?.version !== version || this.pendingPat.parts.length !== count)
                this.pendingPat = { version, parts:Array(count).fill(null) };
            const { parts } = this.pendingPat;
            const entries = [];
            for (let i = 8; i < end; i+=4) {
                const id = be16(b,i), pmt = pid13(b,i+2);
                if (id) entries.push({ id, pmt });
            }
            parts[b[6]] = entries;
            if (parts.includes(null)) return;
            this.pendingPat = null;
            const same = (this.patVersion>>5) === (version>>5);
            if (!same) {
                if (this.patVersion>=0) this.names.clear();
                this.discontinuity();
            }
            const next = new Map();
            for (const part of parts) for (const entry of part) {
                const old = this.services.get(entry.pmt);
                next.set(entry.pmt, same && old?.id === entry.id ? old : entry);
            }
            for (const [pid,row] of this.services) if (next.get(pid) !== row) {
                this.sections.delete(pid);
                this.cc.delete(pid);
            }
            this.services = next;
            this.patVersion = version;
        } else if (pid === 17 && b[0] === 0x42) {
            for (let i = 11; i+5 <= end;) {
                const id = be16(b,i), next = i+5+length12(b,i+3);
                if (next > end) break;
                descriptors(b, i+5, next, (tag, d) => {
                    if (tag !== 0x48 || d.length < 3) return;
                    const j = 2+d[1], n = d[j];
                    if (j+n < d.length) this.names.set(id,text(d.subarray(j+1,j+1+n)));
                });
                i = next;
            }
        } else if (b[0] === 2 && end >= 12 && this.services.get(pid)?.id === be16(b,3)) {
            const row = { id: be16(b,3), pmt: pid, ready: true, locked: false };
            const mark = tag => { if (tag === 9) row.locked = true; };
            let i = 12+length12(b,10);
            if (i > end) return;
            descriptors(b,12,i,mark);
            while (i+5 <= end) {
                const type = b[i], stream = pid13(b,i+1), next = i+5+length12(b,i+3);
                if (next > end) return;
                if (!row.video && videoTypes.has(type)) {
                    row.videoPid = stream; row.video = videoTypes.get(type);
                    descriptors(b,i+5,next,mark);
                } else if (type === 5) {
                    descriptors(b,i+5,next,(tag,d) => {
                        if (tag !== 0x6f) return;
                        for (let j=0; j+3<=d.length; j+=3) if ((be16(d,j)&0x7fff) === 0x10) row.hbbtv = true;
                    });
                } else if (!row.audio) {
                    // DVB signalisiert AC-3 und E-AC-3 als private PES.
                    // Untertitel und Teletext haben denselben Stream-Typ.
                    let codec=audioTypes.get(type), encrypted=false;
                    descriptors(b,i+5,next,(tag,d)=>{
                        if (tag===9) encrypted=true;
                        if (type!==6 || !d.length) return;
                        if (tag===0x6a) codec='AC-3';
                        if (tag===0x7a) codec='E-AC-3';
                    });
                    if (codec) {
                        if (encrypted) row.locked=true;
                        row.audioPid=stream;
                        row.audio=codec;
                    }
                }
                i = next;
            }
            this.services.set(pid,row);
        } else return;
        this.publish();
    }
    sectionsIn(pid, bytes, start) {
        let part = this.sections.get(pid);
        if (!start && !part) return;
        let i = 0;
        if (start) {
            const at = 1+bytes[0];
            if (at > bytes.length) { this.sections.delete(pid); return; }
            if (part && at > 1) this.sectionsIn(pid,bytes.subarray(1,at),false);
            part = null; i = at;
        }
        while (i < bytes.length) {
            if (!part && bytes[i] === 255) break;
            part ??= { buf: new Uint8Array(4096), pos: 0, need: 3 };
            const n = Math.min(part.need-part.pos,bytes.length-i);
            part.buf.set(bytes.subarray(i,i+n),part.pos); part.pos += n; i += n;
            if (part.pos === 3) {
                part.need = 3+length12(part.buf,1);
                if (part.need < 12 || part.need > 4096) { part = null; break; }
            }
            if (part.pos === part.need) {
                this.table(pid,part.buf.subarray(0,part.pos)); part = null;
                if (!start) break;
            }
        }
        if (part) this.sections.set(pid,part); else this.sections.delete(pid);
    }
    finish(pid) {
        const item = this.pes.get(pid);
        this.pes.delete(pid);
        if (!item || item.size < 9 || (item.need && item.size < item.need)) return;
        const b = item.bytes.subarray(0,item.need || item.size);
        if (b[0] || b[1] || b[2] !== 1 || 9+b[8] >= b.length) return;
        const pts = b[7] & 128 && b[8] >= 5 ?
            (b[9]&14)*536870912 + b[10]*4194304 + (b[11]>>1)*32768 + b[12]*128 + (b[13]>>1) : null;
        this.payload(item.codec,b.subarray(9+b[8]),pts);
    }
    push(b) {
        if (b.length !== 188 || b[0] !== 71 || !(b[3]&16)) return;
        const pid = pid13(b,1), row = this.selected;
        const psi = pid === 0 || pid === 17 || this.services.has(pid);
        if (!psi && pid !== row?.videoPid && pid !== row?.audioPid) return;
        const cc = b[3]&15, last = this.cc.get(pid);
        const start = !!(b[1]&64), at = b[3]&32 ? 5+b[4] : 4;
        const bad = b[1]&128 || b[3]&192 || at >= 188;
        if (!bad && cc === last) return;
        if (bad || (last !== undefined && cc !== ((last+1)&15))) {
            if (!psi) this.onGap?.({ pid, track:pid === row.videoPid ? 'video' : 'audio',
                reason:bad ? 'invalidPacket' : 'continuity', previous:last, current:cc });
            this.sections.delete(pid); this.pes.delete(pid);
        }
        this.cc.set(pid,cc);
        if (bad) return;
        const payload = b.subarray(at);
        if (psi) return this.sectionsIn(pid,payload,start);
        if (start) {
            this.finish(pid);
            this.pes.set(pid,{ bytes: new Uint8Array(8192), size: 0, need: 0, codec: pid === row.videoPid ? row.video : row.audio });
        }
        const item = this.pes.get(pid);
        if (!item) return;
        if (item.size+payload.length > item.bytes.length) {
            if (item.bytes.length >= 4194304) { this.pes.delete(pid); return; }
            const next = new Uint8Array(item.bytes.length*2);
            next.set(item.bytes); item.bytes = next;
        }
        item.bytes.set(payload,item.size); item.size += payload.length;
        if (item.size >= 6 && !item.need && be16(item.bytes,4)) item.need = 6+be16(item.bytes,4);
        if (item.need && item.size >= item.need) this.finish(pid);
    }
}
