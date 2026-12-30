import { showFlightTip, scrollReports } from './flight-tip.js';
import { bearingDegrees } from '../locator.js';
import { aircraftInfo } from './view.js';
import { drawRoute } from '../muf-map.js';
import { wrapLongitude } from '../muf.js';

// Der kuerzeste Laengenbogen liegt gegenueber der groessten Luecke.
// Damit bleiben auch Fluege beiderseits der Datumsgrenze zusammen.
export function aircraftOverview(rows) {
    let south=90, north=-90;
    const longitudes=[];
    for (const {lat,lon} of rows) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) continue;
        south=Math.min(south,lat);
        north=Math.max(north,lat);
        longitudes.push(lon);
    }
    if (!longitudes.length) return null;
    longitudes.sort((a,b)=>a-b);
    let west=longitudes[0], span=longitudes.at(-1)-west;
    for (let i=1;i<longitudes.length;i++) {
        const arc=360-(longitudes[i]-longitudes[i-1]);
        if (arc<span) { span=arc; west=longitudes[i]; }
    }
    // Platz fuer die Beschriftung lassen. Einzelpositionen wie beim Zeilenklick.
    const zoom=Math.max(1,Math.min(64,360*.8/span,180*.8/(north-south)));
    return {lat:(south+north)/2,lon:wrapLongitude(west+span/2),zoom};
}

function flightDirection(row) {
    if (Number.isFinite(row.track) || !(row.trail?.length>1)) return row.track;
    // Auch ohne brauchbare Zeitangaben kann das Symbol der Spur folgen.
    return bearingDegrees(row.trail.at(-2),row.lat,row.lon);
}

// Die Weltkarte zeichnet alle Breitengrade gleich breit.
// Die Ostkomponente des Kurses deshalb auf die Projektion umrechnen.
export function aircraftMarkers(rows,view,selected,direction = flightDirection) {
    const points=[];
    for(const row of rows) {
        if (!Number.isFinite(row.lat) || !Number.isFinite(row.lon)) continue;
        const [x,y]=view.project(row.lat,row.lon);
        if (x<0 || y<0 || x>view.width || y>view.height) continue;
        const course=(direction(row) ?? NaN)*Math.PI/180;
        const angle=Number.isFinite(course) ? Math.atan2(Math.sin(course),Math.cos(course)*Math.cos(row.lat*Math.PI/180)) : null;
        points.push({x,y,row,angle,selected:row.id===selected});
    }
    return points.sort((a,b)=>Number(b.selected)-Number(a.selected));
}

function drawTrail(ctx,view,trail,selected) {
    drawRoute(ctx,view,trail,{
        greatCircle:false, color:selected ? '#ffffff' : '#48efffb0', width:selected ? 2 : 1.2
    });
    // Nur an Messpunkten verdicken. Dichte Punkte beim Herauszoomen
    // zusammenfassen, damit die Linie zwischen ihnen erkennbar bleibt.
    const radius=selected ? 1.8 : 1.3, spacing=2*radius+2;
    let lastX, lastY;
    ctx.fillStyle=selected ? '#fff' : '#48efff';
    ctx.beginPath();
    // Die juengste Position zeigt bereits das Flugzeugsymbol.
    for (let i=trail.length-2;i>=0;i--) {
        const {lat,lon}=trail[i];
        const [x,y]=view.project(lat,lon);
        if (x<0 || y<0 || x>view.width || y>view.height) continue;
        if (lastX!=null && (x-lastX)**2+(y-lastY)**2<spacing**2) continue;
        ctx.moveTo(x+radius,y);
        ctx.arc(x,y,radius,0,2*Math.PI);
        lastX=x; lastY=y;
    }
    ctx.fill();
}

export function mapAircraft(canvas,tip,onInspect) {
    return mapTraffic(canvas,tip,{info:aircraftInfo,label:row=>row.call || row.id,direction:flightDirection,onInspect});
}

// Gemeinsame Projektion, Messspuren, Beschriftung und Trefferpruefung.
export function mapTraffic(canvas,tip,{info,label:labelFor,direction=row=>row.track,onInspect,ship=false,aprs=false}) {
    let markers=[],width,height,hovered,timer,flightTip;
    function inspect(cursor) {
        const hit=cursor && markers.find(p=>Math.hypot(p.x-cursor.x,p.y-cursor.y)<10 ||
            (p.box && cursor.x>=p.box.left && cursor.x<=p.box.right && cursor.y>=p.box.top && cursor.y<=p.box.bottom));
        const id=hit?.row.id;
        if (hovered!==id) {
            clearTimeout(timer);
            hovered=id;
            flightTip=undefined;
            if (id && onInspect) timer=setTimeout(()=>onInspect(id),250);
        }
        tip.hidden=!hit;
        if (!hit) return false;
        if (hit.row.hfdl) flightTip=showFlightTip(tip,info(hit.row),flightTip);
        else tip.textContent=info(hit.row);
        tip.style.left=hit.x+'px';
        tip.style.top=hit.y+'px';
        const x=hit.x>width/2 ? 'calc(-100% - 14px)' : '14px';
        const y=hit.y>height/2 ? 'calc(-100% - 14px)' : '14px';
        tip.style.transform=`translate(${x}, clamp(${4-hit.y}px, ${y}, calc(${height-hit.y-4}px - 100%)))`;
        return true;
    }
    function draw(view,ratio,rows,enabled,selected) {
        markers=enabled && view ? aircraftMarkers(rows,view,selected,direction) : [];
        canvas.hidden=!markers.length;
        tip.hidden=true;
        if (!markers.length) { inspect(null); return; }
        ({width,height}=view);
        if (canvas.width!==Math.round(width*ratio)) canvas.width=Math.round(width*ratio);
        if (canvas.height!==Math.round(height*ratio)) canvas.height=Math.round(height*ratio);
        const ctx=canvas.getContext('2d');
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.clearRect(0,0,width,height);
        ctx.font='600 12px system-ui';
        ctx.textBaseline='middle';
        // Nur empfangene Positionen verbinden, die ausgewaehlte Spur zuletzt.
        for (let i=markers.length-1;i>=0;i--) {
            const {row,selected}=markers[i];
            if (row.trail?.length>1) drawTrail(ctx,view,row.trail,selected);
        }
        const boxes=markers.map(({x,y})=>({left:x-9,right:x+9,top:y-9,bottom:y+9}));
        for (const point of markers) {
            const {x,y,row}=point;
            const label=labelFor(row);
            const w=ctx.measureText(label).width+8;
            for (const left of [x+11,x-11-w]) {
                const right=left+w, top=y-9, bottom=y+9;
                if (left<0 || right>width || top<0 || bottom>height ||
                    boxes.some(b=>left<b.right && right>b.left && top<b.bottom && bottom>b.top)) continue;
                point.box={left,right,top,bottom};
                boxes.push(point.box);
                ctx.fillStyle=point.selected ? '#075868' : '#081a30ed';
                ctx.fillRect(left,top,w,18);
                ctx.fillStyle='#c7ffff';
                ctx.fillText(label,left+4,y);
                break;
            }
        }
        // ADS-B und HFDL verwenden denselben Flugzeugumriss, solange die Richtung fehlt.
        for (let i=markers.length-1;i>=0;i--) {
            const {x,y,angle,selected}=markers[i];
            ctx.save();
            ctx.translate(x,y);
            ctx.strokeStyle='#06192f';
            ctx.lineWidth=2.5;
            ctx.lineJoin='round';
            ctx.fillStyle=selected ? '#fff' : aprs ? '#ffbf63' : ship ? '#87f5bc' : '#48efff';
            ctx.beginPath();
            if (angle==null && (aprs || ship)) ctx.arc(0,0,4.5,0,2*Math.PI);
            else if (aprs) {
                ctx.rotate(angle);
                ctx.moveTo(0,-9);
                ctx.lineTo(6,6);
                ctx.lineTo(0,3);
                ctx.lineTo(-6,6);
                ctx.closePath();
            } else if (ship) {
                ctx.rotate(angle);
                ctx.moveTo(0,-10);
                ctx.lineTo(5,-2);
                ctx.lineTo(4,8);
                ctx.lineTo(-4,8);
                ctx.lineTo(-5,-2);
                ctx.closePath();
            } else {
                if (angle==null) {
                    ctx.strokeStyle=ctx.fillStyle;
                    ctx.fillStyle='#06192f';
                    ctx.lineWidth=2;
                }
                ctx.rotate(angle ?? Math.PI/4);
                ctx.moveTo(0,-10);
                for(const [x,y] of [[1.6,-7],[1.6,-2],[9,2],[9,4],[1.6,2],[1,6],[4,8],[4,9],[0,8],
                    [-4,9],[-4,8],[-1,6],[-1.6,2],[-9,4],[-9,2],[-1.6,-2],[-1.6,-7]]) ctx.lineTo(x,y);
                ctx.closePath();
            }
            ctx.stroke();
            ctx.fill();
            if (selected) {
                ctx.beginPath();
                ctx.arc(0,0,13,0,2*Math.PI);
                ctx.strokeStyle='#47f9ff'; ctx.lineWidth=1.5; ctx.stroke();
            }
            ctx.restore();
        }
    }
    return {draw,inspect,scroll:event=>!tip.hidden && scrollReports(flightTip?.list,event)};
}
