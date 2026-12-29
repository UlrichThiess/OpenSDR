// APRS 1.0.1, Kapitel 6 bis 11. Ausschliesslich gesendete Koordinaten
// verwenden. Rufzeichen und Digipeater-Pfade erlauben keine Ortsbestimmung.
const printable = text => text.replace(/[\x00-\x1f\x7f]/g,' ').trim();
const coordinates = (lat,lon) => Number.isFinite(lat) && Number.isFinite(lon) &&
    Math.abs(lat)<=90 && Math.abs(lon)<=180;
const decode91 = s => [...s].reduce((n,c)=>n*91+c.charCodeAt(0)-33,0);
function motion(knots,course) {
    return {speed:knots*1.852,track:course>0 && course<=360 ? course%360 : undefined};
}

// Bei absichtlich ungenauen Positionen die Mitte der gemeldeten Zelle bilden.
function minute(raw) {
    if (!/^\d* *$/.test(raw) || raw.length!==4) return;
    if (raw==='    ') return 30;
    const value = Number(raw.replace(' ','5').replaceAll(' ','0'))/100;
    if (value<60) return value;
}
function plain(data) {
    const m=/^(\d\d)([\d ]{2})\.([\d ]{2})([NS])([/\\A-Z0-9])(\d{3})([\d ]{2})\.([\d ]{2})([EW])([!-~])/.exec(data);
    if (!m) return;
    const a=m[2]+m[3], b=m[7]+m[8];
    if (a.indexOf(' ')!==b.indexOf(' ')) return;
    const lat=(Number(m[1])+minute(a)/60)*(m[4]==='N'?1:-1);
    const lon=(Number(m[6])+minute(b)/60)*(m[9]==='E'?1:-1);
    let comment=data.slice(19);
    const cs=/^(\d{3})\/(\d{3})/.exec(comment);
    const mobile=cs && m[10]!=='_';
    if (mobile) comment=comment.slice(7);
    return {lat,lon,approx:a.includes(' '),symbol:m[5]+m[10],comment,...(mobile && motion(+cs[2],+cs[1]))};
}
function compressed(data) {
    if (!/^[\/\\A-Za-j][!-{]{8}[!-~][ -{]{3}/.test(data)) return;
    const lat=90-decode91(data.slice(1,5))/380926, lon=decode91(data.slice(5,9))/190463-180;
    const c=data.charCodeAt(10)-33, s=data.charCodeAt(11)-33, type=data.charCodeAt(12)-33;
    const position={lat,lon,symbol:data[0]+data[9],comment:data.slice(13)};
    if (c>=0 && s>=0 && type>=0) {
        if ((type&24)===16) position.altitude=0.3048*1.002**(c*91+s);
        else if (c<90 && data[9]!=='_') Object.assign(position,motion(1.08**s-1,c*4 || 360));
    }
    return position;
}
function micE(dest,data) {
    dest=dest.split('-')[0];
    if (!/^[0-9A-LP-Z]{3}[0-9LP-Z]{3}$/.test(dest) || data.length<9) return;
    const digits=Array.from(dest,ch=>/[KLZ]/.test(ch) ? ' ' :
        ch>='P'?ch.charCodeAt(0)-80:ch>='A'?ch.charCodeAt(0)-65:ch).join('');
    if (!/^\d\d/.test(digits)) return;
    const lat=(Number(digits.slice(0,2))+minute(digits.slice(2))/60)*(dest[3]>='P'?1:-1);
    let [degrees,min,frac,sp,dc,se]=Array.from(data.slice(1,7),c=>c.charCodeAt(0)-28);
    if (degrees<0 || degrees>99 || min<10 || min>69 || frac<0 || frac>99 ||
        sp<0 || sp>99 || dc<0 || dc>99 || se<0 || se>99) return;
    if (dest[4]>='P') degrees+=100;
    if (degrees>=190) degrees-=190;
    else if (degrees>=180) degrees-=80;
    if (min>=60) min-=60;
    const precision=digits.trimEnd().length-2;
    const raw=String(min*100+frac).padStart(4,'0').slice(0,precision).padEnd(4);
    const lon=(degrees+minute(raw)/60)*(dest[5]>='P'?-1:1);
    let speed=sp*10+Math.floor(dc/10), track=dc%10*100+se;
    if (speed>=800) speed-=800;
    if (track>=400) track-=400;
    return {lat,lon,approx:precision<4,symbol:data[8]+data[7],comment:data.slice(9),...motion(speed,track)};
}

function nmea(text) {
    const [body,sum] = text.trim().slice(1).split('*');
    if (sum!=null && (!/^[a-f\d]{2}$/i.test(sum) ||
        [...body].reduce((v,c)=>v^c.charCodeAt(0),0)!==parseInt(sum,16))) return;
    const fields=body.split(','), type=fields[0].slice(2);
    const start=type==='RMC' && fields[2]==='A'?3:type==='GGA' && +fields[6]>0?2:type==='GLL' && fields[6]==='A'?1:0;
    if (!start) return;
    const [la,ns,lo,ew]=fields.slice(start,start+4);
    if (!/^\d{4}(?:\.\d+)?$/.test(la) || !/^\d{5}(?:\.\d+)?$/.test(lo) ||
        !/^[NS]$/.test(ns) || !/^[EW]$/.test(ew) || la%100>=60 || lo%100>=60) return;
    return {lat:(Math.floor(la/100)+la%100/60)*(ns==='N'?1:-1),
        lon:(Math.floor(lo/100)+lo%100/60)*(ew==='E'?1:-1),comment:type};
}

export function parseAprs(source,dest,info,path='',nested=false) {
    const type=info[0];
    if (!type) return;
    if (type==='}' && !nested) {
        const match=/^}([A-Z0-9-]{1,9})>([^,:]+)([^:]*):(.+)$/.exec(info);
        if (match) return parseAprs(match[1],match[2],match[4],match[3].slice(1)+' via '+source,true);
    }
    const row={id:source,source,dest,path,raw:printable(info)};
    let data,position;
    if (type==='!' || type==='=') data=info.slice(1);
    else if (type==='/' || type==='@') data=info.slice(8);
    else if (type===';' || type===')') {
        const object=type===';';
        const m=(object ? /^;(.{9})([*_])/ : /^\)([^!_]{3,9})([!_])/).exec(info);
        if (!m || !m[1].trim()) return;
        row.name=printable(m[1]);
        row.id=source+'>'+row.name;
        if (m[2]==='_') return {...row,removed:true};
        data=info.slice(object?18:m[0].length);
    } else if (type==="'" || info.charCodeAt(0)===96) position=micE(dest,info);
    else if (type==='$') position=nmea(info);
    else if (type===':' && info[10]===':') row.message=info.slice(1,10).trim()+' · '+printable(info.slice(11));
    else if (type==='>') row.message=printable(info.slice(1));
    if (data) position=plain(data) || compressed(data);
    if (position && coordinates(position.lat,position.lon)) {
        const alt=/\/A=(-?\d{5,6})/.exec(position.comment);
        if (alt) position.altitude=Number(alt[1])*.3048;
        position.comment=printable(position.comment);
        Object.assign(row,position);
    }
    return row;
}

// AX.25 UI-Frame ohne Layer-3-Protokoll. Die FCS ist bereits geprueft.
export function parseFrame(bytes) {
    const addresses=[];
    let i=0;
    while (true) {
        if (addresses.length===10 || i+7>bytes.length) return;
        let call='';
        for (let j=0;j<6;j++) {
            const b=bytes[i++];
            if (b&1) return;
            call+=String.fromCharCode(b>>1);
        }
        if (!/^[A-Z0-9]+ *$/.test(call)) return;
        const flags=bytes[i++], ssid=flags>>1&15;
        addresses.push(call.trim()+(ssid?'-'+ssid:'')+(addresses.length>=2 && flags&128?'*':''));
        if (flags&1) break;
    }
    if (addresses.length<2 || (bytes[i++]&0xef)!==3 || bytes[i++]!==240 || i>=bytes.length) return;
    return parseAprs(addresses[1],addresses[0],String.fromCharCode(...bytes.subarray(i)),addresses.slice(2).join(','));
}
