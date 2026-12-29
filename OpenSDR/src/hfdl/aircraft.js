import { stationName as groundName } from './stations.js';

const lifetime=30*60*1000;
const fields=['call','registration','icao','altitude','speed','track'];
export function logLine(item,now) {
    const station=groundName(item.gs);
    const header=[new Date(now).toISOString().slice(11,19)+' UTC',station,item.bitRate+' bit/s'];
    const aircraft=item.call || item.registration || item.icao || (item.ac!=null ? 'AC '+item.ac : '');
    if (aircraft) header.push((item.down ? '← ' : '→ ')+aircraft);
    const fix=item.lat==null ? '' : item.lat.toFixed(4)+'°, '+item.lon.toFixed(4)+'°';
    return [...header,item.kind,item.version!=null ? 'v'+item.version : '',fix,item.message].filter(Boolean).join(' · ');
}

// Eine AC-ID ist nur auf diesem Kanal bei dieser Bodenstation gueltig.
// Die Instanz lebt bis zum Kanalwechsel. Keine Korrelation ueber GS-Grenzen
// hinweg anhand der kurzen Nummer und keine Position aus der Bodenstation.
export class HfdlAircraft {
    rows=new Map();
    links=new Map();
    changeChannel() {
        this.links.clear();
        // Ohne dauerhafte Kennung laesst sich die Spur nicht fortsetzen.
        for (const [id,row] of this.rows) {
            if (!(row.icao || row.registration || row.call)) this.rows.delete(id);
        }
    }
    receive(item,now) {
        const {gs,ac,link,call,registration,icao}=item;
        if (!link || !(icao || call || registration || item.lat!=null)) return;
        const key=gs+':'+ac;
        const scoped=ac>0 && ac<255 && !['LOGON','RESUME','DENIED','LOGOFF'].includes(link);
        if (!scoped && !icao && !registration && !call) return;
        const previous=scoped && this.links.get(key);
        let row=previous && this.rows.get(previous);
        // Bei einer Neuzuteilung darf der Flugweg des vorigen Flugzeugs
        // nicht auf das neue Flugzeug uebergehen.
        if (row && (now-row.last>lifetime || (link==='CONFIRM' && row.icao!==icao) ||
            ['icao','registration','call'].some(k=>item[k] && row[k] && row[k]!==item[k]))) {
            this.links.delete(key);
            row=null;
        }
        // Logon und spaetere Datenpakete koennen unterschiedliche Kennungen liefern.
        if (!row && (icao || registration || call)) {
            row=[...this.rows.values()].find(r=>now-r.last<=lifetime &&
                (icao && r.icao===icao || registration && r.registration===registration || call && r.call===call) &&
                !(icao && r.icao && r.icao!==icao || registration && r.registration && r.registration!==registration));
        }
        if (!row) {
            const id=icao || registration || call || 'GS '+gs+' AC '+ac;
            row={id,trail:[],count:0};
            if (this.rows.size>=1024) this.remove(this.rows.keys().next().value);
            this.rows.set(id,row);
        }
        if (link==='CONFIRM' && scoped) {
            for (const [k,v] of this.links) if (v===row.id && k.startsWith(gs+':')) this.links.delete(k);
        }
        if (scoped) this.links.set(key,row.id);
        if (link==='LOGOFF' || link==='DENIED') {
            for (const [k,v] of this.links) if (v===row.id && k.startsWith(gs+':')) this.links.delete(k);
        }
        for (const field of fields) if (item[field]!=null && item[field]!=='') row[field]=item[field];
        if (item.lat!=null) {
            const {lat,lon}=item;
            if (lat!==row.lat || lon!==row.lon) {
                row.trail.push({lat,lon,at:now});
                // Ein frueher empfangener Kurs gilt nicht fuer eine neue Position.
                if (item.track==null) delete row.track;
            }
            if (row.trail.length>128) row.trail.shift();
            Object.assign(row,{lat,lon,fix:now});
        }
        row.last=now;
        row.count++;
        row.hfdl=['HFDL',groundName(gs),item.bitRate+' bit/s',item.kind].join(' · ');
        if (item.message) row.message=item.message;
    }
    remove(id) {
        this.rows.delete(id);
        for (const [k,v] of this.links) if (v===id) this.links.delete(k);
    }
    snapshot(now) {
        for (const [id,row] of this.rows) {
            if (now-row.last>lifetime) this.remove(id);
            if (now-row.fix>lifetime) {
                delete row.lat;
                delete row.lon;
                delete row.distance;
                row.trail=[];
            }
        }
        return [...this.rows.values()];
    }
}
