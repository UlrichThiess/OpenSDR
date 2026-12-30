// SPDX-License-Identifier: GPL-3.0-or-later
// HFDL framing adapted from dumphfdl by Tomasz Lemiech (mpdu, spdu, lpdu, hfnpdu).
function validFcs(bytes) {
    let crc=0xffff;
    for (const byte of bytes) {
        crc^=byte;
        for (let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0x8408:0);
    }
    return crc===0xf0b8;
}

const reverse=n=>parseInt(n.toString(2).padStart(8,'0').split('').reverse().join(''),2);
const icao=n=>n.toString(16).toUpperCase().padStart(6,'0');
const identifier=s=>s?.replace(/^[. ]+|[. ]+$/g,'').trim().toUpperCase();
const coordinate=n=>((n<<12)>>12)*180/0x7ffff;
function position(item,lat,lon) {
    if (item.down && Number.isFinite(lat) && Number.isFinite(lon) &&
        Math.abs(lat)<=90 && Math.abs(lon)<=180 && (lat!==0 || lon!==0)) {
        Object.assign(item,{lat,lon});
    }
}

function aircraftMessage(item,msg) {
    if (!msg?.crc_ok || msg.err) return false;
    item.kind=msg.label ? 'ACARS '+msg.label : 'ACARS';
    if (msg.label==='_d') item.ack=msg.ack;
    if (msg.reassembly==='duplicate') item.duplicate=true;
    item.registration=identifier(msg.reg);
    item.call=identifier(msg.flight);
    // Lesbare Zeilen erhalten. Binaere ARINC-Nutzdaten ueber libacars ausgeben.
    const arinc=msg.arinc622;
    if (msg.reassembly!=='duplicate' && (!arinc || arinc.crc_ok)) {
        const content=msg.plain || (!arinc ? msg.msg_text : '');
        item.message=(content || '').replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f]+/g,' ')
            .replace(/\n\s*\n/g,'\n').trim().slice(0,16384);
        if (msg.more && item.message) item.message+='…';
    }
    // Nur das beschriftete Istfeld dieses Reiseflugberichts auswerten.
    // Mach ist keine Geschwindigkeit ueber Grund.
    if (item.down && msg.label==='H1' && /^STABLE CRUISE REPORT\b/.test(item.message)) {
        const match=item.message.match(/\bALT:\s*(\d{4,5})\s+MACH:/);
        if (match && Number(match[1])<=65000) item.altitude=Number(match[1]);
    }
    if (!arinc?.crc_ok) return true;
    if (arinc.cpdlc) {
        item.kind='CPDLC';
        if (arinc.cpdlc.err) delete item.message;
    }
    if (arinc.adsc?.err) delete item.message;
    if (!item.down || !arinc.adsc || arinc.adsc.err) return true;
    item.kind='ADS-C';
    // Nur aktuelle Istpositionen, keine Wegpunkte oder Prognosen.
    for (const tag of arinc.adsc.tags || []) {
        const fix=tag.basic_report || tag.emerg_basic_report || tag.lat_dev_change_event ||
            tag.vspd_chg_event || tag.alt_range_event || tag.wpt_change_event;
        if (fix) {
            position(item,fix.lat,fix.lon);
            if (Number.isFinite(fix.alt)) item.altitude=fix.alt;
            if (Number.isFinite(fix.ts_sec) && fix.ts_sec>=0 && fix.ts_sec<3600) item.hourSeconds=fix.ts_sec;
        }
        const vector=tag.earth_ref_data;
        if (vector) {
            if (Number.isFinite(vector.gnd_spd_kts)) item.speed=vector.gnd_spd_kts;
            if (vector.true_trk_valid && Number.isFinite(vector.true_trk_deg)) item.track=(vector.true_trk_deg+360)%360;
        }
        if (tag.flight_id?.flight_id) item.call=identifier(tag.flight_id.flight_id);
        if (tag.airframe_id?.icao_id) item.icao=icao(tag.airframe_id.icao_id);
    }
    return true;
}

const links=new Map([
    [0x0d,['DATA',1]], [0x1d,['DATA',1]], [0x2f,['DENIED',5]], [0x3f,['LOGOFF',5]],
    [0x5f,['CONFIRM',8]], [0x9f,['CONFIRM',8]], [0x4f,['RESUME',4]],
    [0x8f,['LOGON',4]], [0xbf,['LOGON',4]]
]);
function link(bytes,gs,ac,down,decodeAcars) {
    const [kind,size]=links.get(bytes[0]) || [];
    if (!size || bytes.length<size+2 || !validFcs(bytes)) return;
    const item={gs,ac,down,kind,link:kind};
    if (bytes[0]===0x5f) item.kind='RESUMED';
    if (size>1) {
        item.icao=icao((reverse(bytes[1])<<16)|(reverse(bytes[2])<<8)|reverse(bytes[3]));
        if (kind==='CONFIRM') item.ac=bytes[4];
    }
    const p=bytes.subarray(size,-2);
    if (p[0]!==0xff) return item;
    if (p[1]===0xff) {
        if (p[2]!==1 || !aircraftMessage(item,decodeAcars(p.subarray(2),down))) return;
    } else if (p[1]===0xd1 || p[1]===0xd5) {
        if (p.length<(p[1]===0xd1 ? 47 : 15)) return;
        item.kind=p[1]===0xd1 ? 'Performance' : 'Frequency';
        const call=identifier(String.fromCharCode(...p.slice(2,8).map(x=>x&127)));
        if (/^[A-Z0-9-]+$/.test(call)) item.call=call;
        // Funkstatistik der gemeldeten Sitzung, getrennt von der lokalen Empfangsqualitaet.
        const word=i=>p[i]|p[i+1]<<8;
        if (p[1]===0xd1) {
            const total=i=>p[i]+p[i+1]+p[i+2]+p[i+3]; // 1800, 1200, 600, 300 bit/s
            item.performance={
                gs:p[17]&127,channel:p[18],searches:word(21),disabled:word(25),
                received:total(27),errors:total(31),squitters:word(35),missed:p[37],
                sent:total(38),delivered:total(42)
            };
        }
        const utc=2*word(13);
        if (utc<86400) item.utcSeconds=utc;
        position(item,coordinate(p[8]|p[9]<<8|(p[10]&15)<<16),coordinate(p[10]>>4|p[11]<<4|p[12]<<12));
    } else {
        item.kind=({208:'System Table',210:'System Table Request',222:'Echo'})[p[1]] || kind;
    }
    return item;
}

export function parseFrame(buf,decodeAcars=()=>null) {
    if (buf.length<4) return [];
    const gs=buf[1]&127;
    if (!(buf[0]&1)) {
        if (buf.length<66 || !validFcs(buf.subarray(0,66))) return [];
        // Drei 20-Bit-Masken in Tabellenreihenfolge. Die zweite und dritte
        // Bodenstation teilen sich Byte 60 (ICAO HFDL, dumphfdl/spdu.c).
        const stations=[
            {id:gs,mask:buf[54]>>4 | buf[55]<<4 | buf[56]<<12},
            {id:buf[57]&127,mask:buf[58] | buf[59]<<8 | (buf[60]&15)<<16},
            {id:buf[60]>>4 | (buf[61]&7)<<4,mask:buf[61]>>4 | buf[62]<<4 | buf[63]<<12}
        ].filter(station=>station.id);
        return [{gs,kind:'SPDU',version:buf[53]|(buf[54]&15)<<8,stations}];
    }
    const down=Boolean(buf[0]&2), blocks=[];
    let cursor=down ? 6 : 2;
    const groups=down ? 1 : ((buf[0]>>4)&7)+1;
    for (let i=0;i<groups;i++) {
        if (cursor+2>buf.length) return [];
        const ac=down ? buf[2] : buf[cursor++];
        const count=down ? (buf[0]>>2)&15 : buf[cursor++]>>4;
        if (cursor+count+2>buf.length) return [];
        for (let j=0;j<count;j++) blocks.push({ac,length:buf[cursor++]+1});
    }
    cursor+=2;
    if (!validFcs(buf.subarray(0,cursor))) return [];
    if (!blocks.length) return [{gs,down,kind:'ACK'}];
    const rows=[];
    for (const {ac,length} of blocks) {
        if (cursor+length>buf.length) break;
        const row=link(buf.subarray(cursor,cursor+length),gs,ac,down,decodeAcars);
        if (row) rows.push(row);
        cursor+=length;
    }
    return rows;
}
