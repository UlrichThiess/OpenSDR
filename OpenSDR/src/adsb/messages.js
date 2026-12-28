// ADS-B 1090ES, ICAO Annex 10 Vol. IV und The 1090 Megahertz Riddle.
// Bitpositionen in den Telegrammen ab 0, MSB zuerst. Hoehe in ft,
// Geschwindigkeit ueber Grund in kt und Flugrichtung in Grad.
function bits(data, start, size) {
    let n=0;
    for (let b=start;b<start+size;b++) n=n*2+((data[b>>3]>>(7-(b&7)))&1);
    return n;
}
export function crc24(data) {
    let crc=0;
    for (const byte of data) {
        crc ^= byte<<16;
        for (let i=0;i<8;i++) crc=(crc<<1)^((crc&0x800000) ? 0x1fff409 : 0);
    }
    return crc;
}

const modulo = (n,m) => ((n%m)+m)%m;
const wrap = lon => modulo(lon+180,360)-180;
const deg = Math.PI/180;
function zones(lat) {
    if (Math.abs(lat)>=87) return Math.abs(lat)===87 ? 2 : 1;
    return Math.floor(2*Math.PI/Math.acos(1-(1-Math.cos(Math.PI/30))/Math.cos(lat*deg)**2));
}

// Globales CPR braucht zwei zusammengehoerige Positionsmeldungen.
// Am Boden bleiben vier Laengengradquadranten und zwei Hemisphaeren
// moeglich. Nur mit einem bekannten Standort in der Naehe aufloesen.
export function position(even, odd, latest, home) {
    if (!even || !odd || even.ground!==odd.ground) return;
    const ground=even.ground;
    if (Math.abs(even.at-odd.at)>(ground ? 25000 : 10000) || (ground && !home)) return;
    const span=ground ? 90 : 360;
    const j=Math.round(59*even.y-60*odd.y);
    const latitude=(n,y)=>{
        let lat=span*(modulo(j,n)+y)/n;
        if (ground) {
            lat+=90*Math.round((home.lat-lat)/90);
        } else if (lat>=270) lat-=360;
        return lat;
    };
    const a=latitude(60,even.y), b=latitude(59,odd.y);
    if (Math.abs(a)>90 || Math.abs(b)>90 || zones(a)!==zones(b)) return;
    const lat=latest.odd ? b : a, nl=zones(lat), ni=Math.max(1,nl-Number(latest.odd));
    const m=Math.round(even.x*(nl-1)-odd.x*nl);
    let lon=span*(modulo(m,ni)+latest.x)/ni;
    if (ground) {
        lon+=90*Math.round((home.lon-lon)/90);
        const dlat=(home.lat-lat)*deg, dlon=(home.lon-lon)*deg;
        if (Math.sin(dlat/2)**2+Math.cos(lat*deg)*Math.cos(home.lat*deg)*Math.sin(dlon/2)**2 >
            Math.sin(45*1.852/(2*6371))**2) return;
    }
    return {lat,lon:wrap(lon)};
}

export function velocity(row,east,north,scale) {
    const component=value=>((value&1023)-1)*(value&1024 ? -scale : scale);
    if (!(east&1023) || !(north&1023)) return;
    const x=component(east), y=component(north);
    row.speed=Math.round(Math.hypot(x,y));
    if (x || y) row.track=modulo(Math.atan2(x,y)/deg,360);
}
function surfaceSpeed(n) {
    if (!n || n>=125) return;
    if (n===1) return 0;
    for (const [first,speed,step] of [[124,175,0],[109,100,5],[94,70,2],[39,15,1],[13,2,.5],[9,1,.25],[2,.125,.125]]) {
        if (n>=first) return speed+(n-first)*step;
    }
}
function barometricAltitude(code) {
    if (!code) return;
    if (code&16) return ((code>>5)*16+(code&15))*25-1000;
    // Q=0: Gillham-Code, Binaerwert aus zwei Gray-Codes.
    const gray = order => {
        let v=0;
        for (const bit of order) v=v*2+(((code>>bit)^v)&1);
        return v;
    };
    const coarse=gray([2,0,10,8,6,5,3,1]);
    let fine=gray([11,9,7]);
    if ([0,5,6].includes(fine)) return;
    if (fine===7) fine=5;
    return coarse*500+(coarse%2 ? 6-fine : fine)*100-1300;
}

export function identity(data) {
    return bits(data,8,24).toString(16).padStart(6,'0').toUpperCase();
}
export function extendedSquitter(data) {
    const df=data[0]>>3, cf=data[0]&7;
    // DF18 nur direkte ADS-B-Aussendungen, keine TIS-B-Bodenmeldungen.
    if (data.length!==14 || (df!==17 && !(df===18 && cf<=1)) || crc24(data)!==0) return;
    const address=identity(data), type=data[4]>>3;
    if (address==='000000' || address==='FFFFFF' || !type || type>22) return;
    const row={address,other:df===18 && cf===1};
    if (type<=4) {
        const alphabet='#ABCDEFGHIJKLMNOPQRSTUVWXYZ##### ###############0123456789######';
        let call='';
        for(let i=40;i<88;i+=6) call+=alphabet[bits(data,i,6)];
        if (call.trim() && !call.includes('#')) row.call=call.trim();
    } else if (type===19) {
        const sub=data[4]&7;
        if (sub===1 || sub===2) velocity(row,bits(data,45,11),bits(data,56,11),sub===2 ? 4 : 1);
    } else {
        const ground=type<=8;
        row.ground=ground;
        if (ground) {
            const speed=surfaceSpeed(bits(data,37,7));
            if (speed!=null) row.speed=speed;
            if (bits(data,44,1)) row.track=bits(data,45,7)*360/128;
        } else {
            const code=bits(data,40,12);
            const altitude=type>=20 ? Math.round(code/.3048) : barometricAltitude(code);
            if (altitude!=null) row.altitude=altitude;
        }
        row.cpr={ground,odd:!!bits(data,53,1),y:bits(data,54,17)/131072,x:bits(data,71,17)/131072};
    }
    return row;
}

function trimTrail(trail,now) {
    while (trail.length && now-trail[0].at>1800000) trail.shift();
}

// Bei laufendem Empfang etwa eine Position je 5 s plus die aktuelle Position.
// Nach einer Empfangsluecke den Ortswechsel anhand der verstrichenen Zeit pruefen.
function fix(row,{lat,lon},at) {
    const trail=row.trail ??= [];
    const prev=trail.at(-1), age=at-row.fix;
    if (prev) {
        const km=111.2*Math.hypot(lat-prev.lat,wrap(lon-prev.lon)*Math.cos(lat*deg));
        if (age<0 || km>1+age*.0012) trail.length=0;
    }
    Object.assign(row,{lat,lon,fix:at});
    trimTrail(trail,at);
    const last=trail.at(-1);
    if (last && last.lat===lat && last.lon===lon) return;
    // Den letzten Punkt vor einer Luecke nicht durch den ersten danach ersetzen.
    if (trail.length>1 && age<5000 && last.at-trail.at(-2).at<5000) trail.pop();
    trail.push({lat,lon,at});
}

export class Aircraft {
    rows=new Map();
    receive(update,at,home) {
        const {cpr, ...fields}=update;
        const id=(update.other ? '~' : '')+update.address;
        let row=this.rows.get(id);
        if (!row || at-row.last>90000) {
            if (this.rows.size>=1024) this.rows.delete(this.rows.keys().next().value);
            row={id,count:0};
        }
        if (fields.ground!=null && fields.ground!==row.ground) {
            delete row.altitude;
            delete row.lat;
            delete row.lon;
            delete row.fix;
            delete row.trail;
            delete row.even;
            delete row.odd;
        }
        Object.assign(row,fields,{last:at,count:row.count+1});
        if (cpr) {
            row[cpr.odd?'odd':'even']={...cpr,at};
            const point=position(row.even,row.odd,cpr,home);
            if (point) fix(row,point,at);
        } else if (fields.lat!=null) fix(row,fields,at);
        this.rows.set(id,row);
    }
    snapshot(now) {
        const result=[];
        for (const [id,row] of this.rows) {
            if (now-row.last>90000) { this.rows.delete(id); continue; }
            const {odd,even,...item}=row;
            // Alte Positionen nur in der Ansicht ausblenden. Die gespeicherten
            // Punkte koennen bei der naechsten Positionsmeldung wieder erscheinen.
            if (row.trail) trimTrail(row.trail,now);
            if (now-row.fix>30000) { delete item.lat; delete item.lon; delete item.trail; }
            result.push(item);
        }
        return result.sort((a,b)=>b.last-a.last || a.id.localeCompare(b.id));
    }
}
