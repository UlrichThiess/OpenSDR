import { bearingDegrees, distanceKm } from '../locator.js';
import { stationName as groundName } from './stations.js';

const lifetime=30*60*1000;
const fields=['call','registration','icao'];

// D1/D5 zaehlen ab Mitternacht, ADS-C ab Stundenbeginn. Fuer gemischte
// Paare genuegen die Sekunden der Stunde, da ein Fix nur 30 min gilt.
function elapsed(row,item) {
    const day=row.utcSeconds!=null && item.utcSeconds!=null;
    const period=day ? 86400 : 3600;
    const from=row.utcSeconds ?? row.hourSeconds, to=item.utcSeconds ?? item.hourSeconds;
    if (from==null || to==null) return;
    const delta=to%period-from%period;
    return delta < -period/2 ? delta+period : delta > period/2 ? delta-period : delta;
}

function updatePosition(row,item,now) {
    const {lat,lon,utcSeconds,hourSeconds}=item;
    const fresh=now-row.fix<=lifetime;
    const seconds=fresh ? elapsed(row,item) : undefined;
    if (seconds<0) return;
    const moved=lat!==row.lat || lon!==row.lon;
    if (!fresh) row.trail=[];
    if (moved || !fresh || seconds>0) {
        delete row.speed;
        delete row.track;
        delete row.estimatedSpeed;
        delete row.estimatedTrack;
        if (fresh && moved && seconds>=2 && seconds<=lifetime/1000) {
            const km=distanceKm(row,lat,lon);
            const knots=km*3600/(seconds*1.852);
            // Positionsrundung und unplausible Spruenge auslassen.
            if (km>=.1 && knots<=1200) {
                if (item.speed==null) item={...item,speed:knots,estimatedSpeed:true};
                if (item.track==null) item={...item,track:bearingDegrees(row,lat,lon),estimatedTrack:true};
            }
        }
        if (moved || !fresh) row.trail.push({lat,lon,at:now});
        if (row.trail.length>128) row.trail.shift();
    }
    Object.assign(row,{lat,lon,fix:now,utcSeconds,hourSeconds});
    return item;
}

export function logLine(item,now) {
    const station=groundName(item.gs);
    const header=[new Date(now).toISOString().slice(11,19)+' UTC',station,item.bitRate+' bit/s'];
    const aircraft=item.call || item.registration || item.icao || (item.ac!=null ? 'AC '+item.ac : '');
    if (aircraft) header.push((item.down ? '← ' : '→ ')+aircraft);
    const fix=item.lat==null ? '' : item.lat.toFixed(4)+'°, '+item.lon.toFixed(4)+'°';
    const altitude=item.altitude!=null ? Math.round(item.altitude)+' ft' : '';
    const speed=item.speed!=null ? (item.estimatedSpeed?'≈':'')+Math.round(item.speed)+' kn' : '';
    const track=item.track!=null ? (item.estimatedTrack?'≈':'')+Math.round(item.track)%360+'°' : '';
    return [...header,item.kind,item.version!=null ? 'v'+item.version : '',fix,altitude,speed,track,item.message].filter(Boolean).join(' · ');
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
        const report=item.lat!=null ? updatePosition(row,item,now) : item;
        if (report?.altitude!=null) Object.assign(row,{altitude:report.altitude,altitudeAt:now});
        if (report?.speed!=null) Object.assign(row,{speed:report.speed,speedAt:now,estimatedSpeed:report.estimatedSpeed});
        if (report?.track!=null) Object.assign(row,{track:report.track,trackAt:now,estimatedTrack:report.estimatedTrack});
        row.last=now;
        row.count++;
        row.hfdl=['HFDL',groundName(gs),item.bitRate+' bit/s',item.kind].join(' · ');
        if (item.message) row.message=item.message;
        return report;
    }
    remove(id) {
        this.rows.delete(id);
        for (const [k,v] of this.links) if (v===id) this.links.delete(k);
    }
    snapshot(now) {
        for (const [id,row] of this.rows) {
            if (now-row.last>lifetime) this.remove(id);
            if (now-row.altitudeAt>lifetime) delete row.altitude;
            if (now-row.speedAt>lifetime) { delete row.speed; delete row.estimatedSpeed; }
            if (now-row.trackAt>lifetime) { delete row.track; delete row.estimatedTrack; }
            if (now-row.fix>lifetime) {
                delete row.fix;
                delete row.lat;
                delete row.lon;
                delete row.distance;
                row.trail=[];
            }
        }
        return [...this.rows.values()];
    }
}
