// ITU-R M.1371 und Inland AIS (DAC 200 / FI 10). Die Datenbytes
// liegen nach HDLC wieder in der Bitreihenfolge der Feldtabellen vor.
export function shipMessage(data) {
    const bits = (start, width) => {
        let n = 0;
        for (let i = start; i < start + width; i++) n = n * 2 + ((data[i >> 3] >> (7 - (i & 7))) & 1);
        return n;
    };
    const signed = (start, width) => bits(start, width) << (32 - width) >> (32 - width);
    function text(start, count) {
        let value = '';
        for (let i = 0; i < count; i++) {
            const c = bits(start + 6*i, 6);
            if (!c) break;
            value += String.fromCharCode(c < 32 ? 64+c : c);
        }
        return value.trim();
    }
    const type = bits(0,6), mmsi = bits(8,30);
    if (!mmsi || mmsi > 999999999) return;
    const row = { id:String(mmsi).padStart(9,'0'), type };
    function dimensions(offset) {
        const length = bits(offset,9) + bits(offset+9,9);
        const beam = bits(offset+18,6) + bits(offset+24,6);
        if (length) row.length = length;
        if (beam) row.beam = beam;
    }
    function position(offset, size, scale) {
        const lon = signed(offset,size)/scale, lat = signed(offset+size,size-1)/scale;
        if (Math.abs(lon) <= 180 && Math.abs(lat) <= 90) Object.assign(row,{lon,lat});
    }
    function motion(offset) {
        const speed = bits(offset,10), track = bits(offset+66,12), heading = bits(offset+78,9);
        row.speed = speed < 1023 ? speed/10 : null;
        row.track = track < 3600 ? track/10 : null;
        row.heading = heading < 360 ? heading : null;
        position(offset+11,28,600000);
    }
    const n = data.length;
    if ([1,2,3].includes(type) && n === 21) {
        row.status = bits(38,4);
        motion(50);
    } else if ((type === 18 && n === 21) || (type === 19 && n === 39)) {
        motion(46);
        if (type === 19) {
            row.name = text(143,20);
            row.kind = bits(263,8);
            dimensions(271);
        }
    } else if (type === 5 && n === 53) {
        const imo = bits(40,30);
        if (imo && imo < 10000000) row.imo = imo;
        row.call = text(70,7);
        row.name = text(112,20);
        row.kind = bits(232,8);
        dimensions(240);
        const month = bits(274,4), day = bits(278,5), hour = bits(283,5), minute = bits(288,6);
        row.eta = month && month <= 12 && day && day <= 31 && hour < 24 && minute < 60 ?
            [day,month,hour,minute].map(n=>String(n).padStart(2,'0')) : null;
        row.draft = bits(294,8)/10;
        row.destination = text(302,20);
    } else if (type === 24 && bits(38,2) === 0 && (n === 20 || n === 21)) {
        row.name = text(40,20);
    } else if (type === 24 && bits(38,2) === 1 && n === 21) {
        row.kind = bits(40,8);
        row.call = text(90,7);
        if (!row.id.startsWith('98')) dimensions(132);
    } else if (type === 8 && n === 21 && bits(40,10) === 200 && bits(50,6) === 10) {
        const eni = text(56,8);
        if (eni && eni !== '00000000') row.eni = eni;
        row.inlandLength = bits(104,13)/10;
        row.inlandBeam = bits(117,10)/10;
        row.eri = bits(127,14);
        row.inlandDraft = bits(144,11)/100;
    } else if (type === 27 && n === 12) {
        row.status = bits(40,4);
        position(44,18,600);
        const speed = bits(79,6), track = bits(85,9);
        row.speed = speed < 63 ? speed : null;
        row.track = track < 360 ? track : null;
        row.heading = null;
    } else return;
    return row;
}

export class Ships {
    rows = new Map();
    receive(message, now) {
        const {id,channel} = message;
        let row = this.rows.get(id);
        if (!row) {
            if (this.rows.size >= 2048) this.rows.delete(this.rows.keys().next().value);
            row = {id,trail:[],channels:0};
        }
        this.rows.delete(id);
        this.rows.set(id,row);
        if (message.lat != null) {
            row.fix = now;
            if (message.lat !== row.lat || message.lon !== row.lon) {
                row.trail.push({lat:message.lat,lon:message.lon});
                if (row.trail.length > 512) row.trail.shift();
            }
        }
        Object.assign(row,message,{last:now});
        row.channels |= channel;
    }
    snapshot(now) {
        for (const [id,row] of this.rows) {
            if (now - row.last > 1200000) this.rows.delete(id);
            else if (now - row.fix > 600000) {
                delete row.fix;
                delete row.lat;
                delete row.lon;
                delete row.track;
                delete row.heading;
                delete row.speed;
                delete row.status;
                row.trail.length = 0;
            }
        }
        return Array.from(this.rows.values());
    }
}
