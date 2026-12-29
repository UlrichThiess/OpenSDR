const checkRows = 32;
const fullSearchRows = 128;

// Beim manuellen Einstieg kann der weisse Aussenrand ueber das Ende
// der empfangenen Zeile hinausreichen. Einzelne Stoerpixel tolerieren.
// Karteninhalt rechts der Linie bestaetigt die Seite und zaehlt doppelt.
function marginWeight(line,start,end) {
    const width = line.length, gap = Math.round(width*.05);
    let dark = 0, inside = 0;
    for (let i=1; i<=gap; i++) {
        if (line[(start-i+width)%width]<176 && ++dark>3) return 0;
    }
    for (let i=end; i<end+gap; i++) {
        if (line[i%width]<176 && ++inside>=3+dark) return 2;
    }
    return 1;
}

// Neben einzelnen Linien auch den breitesten hellen Zwischenraum
// zwischen zwei kraeftigen Strichen suchen. Er kann ueber den
// Zeilenumbruch reichen. Seine Enden sind die Aussenkanten des Rahmens.
function edges(line,left) {
    const points = [], width = line.length;
    const margin = Math.round(width*.025);
    const minStroke = Math.max(2,Math.round(width*.002));
    let begin, end, gap = 0, second = 0, middle;
    function space(x) {
        const length = x-end;
        if (length>gap) {
            second = gap;
            gap = length;
            middle = (end+gap/2)%width;
        } else if (length>second) second = length;
    }
    // Eine durch den Zeilenumbruch geteilte Linie nur einmal auswerten.
    let first = 0, last = 0;
    if (line[width-1]<176) {
        while (first<width && line[first]<176) first++;
        last = first;
    } else {
        while (last>-margin && line[width+last-1]>=176) last--;
    }
    for (let x=first; x<width; x++) {
        if (line[x]>=176) continue;
        const start = x;
        let sum = 0, mass = 0;
        while (x<width+first && line[x%width]<176) {
            const dark = 223-line[x%width];
            sum += x*dark;
            mass += dark;
            x++;
        }
        if (x-start>=minStroke) {
            if (begin==null) begin = start;
            else space(start);
            end = x;
        }
        const clear = start-last>=margin;
        last = x;
        if (x-start>width*.006 || mass<78) continue;
        const center = (sum/mass)%width;
        if (left) {
            const weight = marginWeight(line,start,x);
            if (weight) left.push({x:center,weight});
        }
        if (!clear) {
            let i=x;
            while (i<x+margin && line[i%width]>=176) i++;
            if (i<x+margin) continue;
        }
        points.push(center);
    }
    if (begin!=null) space(begin+width);
    // Keine einzelne Flaeche oder gleich breiten Luecken im Gradnetz.
    if (!second || second>=gap*.95) gap = 0;
    return {points,gap,middle};
}

// Gleichbleibende Rahmenbreite trotz Schrift, Stoerungen und
// angeschnittener Linien. Die Mitte beider Kanten mittelt deren Zittern.
function pairedEdges(rows,width) {
    const votes = new Uint16Array(width);
    let best = 0, peak = 0;
    for (const {gap} of rows) {
        if (gap<width*.04 || gap>width*.55) continue;
        for (let i=gap-2; i<=gap+2; i++) {
            if (++votes[i]>peak) {
                best = i;
                peak = votes[i];
            }
        }
    }
    const points = [];
    if (peak<rows.length*.25) return points;
    for (let y=0; y<rows.length; y++) {
        const {gap,middle} = rows[y];
        if (Math.abs(gap-best)<=2) points.push({x:middle,y,weight:1});
    }
    return points;
}

function singleEdges(rows,step,margin) {
    const points = [];
    for (let y=0; y<rows.length; y+=step) {
        if (margin) {
            for (const point of rows[y].left) points.push({...point,y});
        } else {
            for (const x of rows[y].points) points.push({x,y,weight:1});
        }
    }
    return points;
}

// Geradensuche im zyklischen Zeilenraster. Die Steigung muss ueber
// einen grossen Teil des Bildes bestaetigt sein. Damit geben einzelne
// Texte, Isobaren und kurze Kanten keine Schraeglage vor.
function frameLine(rows,width,previous,kind,fullSearch=false) {
    const n = rows.length, margin = kind==='margin';
    if (n<checkRows || (margin && n<48) || (kind==='single' && n<fullSearchRows)) return;
    const pairs = kind==='single' ? [] : pairedEdges(rows,width);
    // Bei einer wiederkehrenden Rahmenbreite lieber auf weitere
    // Zeilen warten als den Schnitt an einem Meridian zu setzen.
    const paired = kind==='pair' || pairs.length>0;
    const singleMargin = margin && !paired;
    const step = paired ? 1 : Math.ceil(n/200), count = Math.ceil(n/step);
    const points = paired ? pairs : singleEdges(rows,step,margin);
    // In kurzen Ausschnitten nur durchgehende Rahmen akzeptieren.
    // Spaeter duerfen Kopf- und Fusstext einen Teil des Bildes belegen.
    let minimum = count*(margin ? .65 : .5), span = n*.65;
    if (!margin && n<=fullSearchRows) {
        minimum = count*.8;
        span = n*.8;
    } else if (!margin && paired) {
        minimum = Math.max(fullSearchRows,count*.30);
        span = n*.45;
    }
    if (points.length<minimum || points.at(-1).y-points[0].y<span) return;
    const votes = new Uint16Array(width+2);
    const peaks = singleMargin && new Uint16Array(width);
    let support = 0, slope = 0, base;
    // Ohne Schaetzung zunaechst nur +/-100 ppm durchsuchen. Den
    // aufwendigen Suchlauf bis 1000 ppm fuer groessere Abweichungen
    // im bisherigen Takt und zum Bildende beibehalten.
    const max = Math.ceil(n*width*(fullSearch && n>=fullSearchRows ? .001 : .0001));
    const center = previous==null ? 0 : Math.round(previous*n);
    const radius = previous==null ? max : 6;
    // Nur die Grobsuche ausduennen. Die Regression verwendet alle Paare.
    const stride = paired ? Math.ceil(points.length/200) : 1;
    for (let d=center-radius; d<=center+radius; d++) {
        votes.fill(0);
        const m = d/n;
        for (let j=0; j<points.length; j+=stride) {
            const p = points[j];
            const x = Math.round(p.x-p.y*m);
            votes[1+(x%width+width)%width] += p.weight;
        }
        votes[0] = votes[width];
        votes[width+1] = votes[1];
        for (let i=0; i<width; i++) {
            const score = votes[i]+votes[i+1]+votes[i+2];
            if (singleMargin && score>peaks[i]) peaks[i] = score;
            if (score>support) {
                support = score;
                slope = m;
                base = i;
            }
        }
    }
    // Randstimmen haben Gewicht 1 oder 2. Eine einzelne Linie ohne
    // erkennbaren Karteninhalt reicht auch bei voller Hoehe nicht.
    if (support*stride<(singleMargin ? count*1.1 : minimum*.96)) return;
    if (singleMargin) {
        // Bei mehreren gleich plausiblen Raendern nicht verschieben.
        for (let x=0; x<width; x++) {
            const distance = Math.abs(x-base);
            if (Math.min(distance,width-distance)>8 && peaks[x]>=support*.8) return;
        }
    }
    for (let pass=0; pass<2; pass++) {
        let sx=0, sy=0, sxy=0, syy=0, k=0, first=n, last=-1;
        let inside = 0;
        for (const {x,y,weight} of points) {
            if (last===y) continue;
            const predicted = base+slope*y;
            const value = x+width*Math.round((predicted-x)/width);
            if (Math.abs(value-predicted)>2) continue;
            sx+=value; sy+=y; sxy+=value*y; syy+=y*y;
            k++;
            if (weight===2) inside++;
            first = Math.min(first,y);
            last = y;
        }
        if (k<minimum || last-first<span) return;
        if (singleMargin && inside<count*.25) return;
        slope = (k*sxy-sx*sy)/(k*syy-sy*sy);
        base = (sx-slope*sy)/k;
    }
    // Bei zwei Raendern liegt base schon mitten im freien Streifen.
    if (singleMargin) base -= width*.02;
    return {base,slope:Math.abs(slope)*n<1 ? 0 : slope};
}

export function trackFrame(emit) {
    let rows = [], width, slope, margins, paired;
    return message=>{
        if (message.type==='start') {
            rows = [];
            width = message.width;
            margins = message.manual ? [] : null;
            slope = undefined;
            paired = false;
        }
        if (message.type==='row') {
            const left = margins && [];
            const row = edges(message.pixels,left);
            rows.push(row);
            if (margins) {
                margins.push({left,gap:row.gap,middle:row.middle});
                if (margins.length>64) margins.shift();
            }
        }
        const end = message.type==='end';
        if (!end && (message.type!=='row' || rows.length%checkRows)) return emit(message);
        const fullSearch = end || rows.length%fullSearchRows===0;
        // Beide Raender haben Vorrang vor einzelnen Meridianen. Erst
        // nach 128 Zeilen gilt ein Paar auch bei folgendem Text als sicher.
        const pair = frameLine(rows,width,paired && !end ? slope : undefined,'pair',fullSearch);
        if (pair && rows.length>=fullSearchRows) paired = true;
        if (pair || !paired) {
            const next = pair ?? frameLine(rows,width,slope,'single',fullSearch);
            if (next) message.slope = next.slope;
            else if (slope!=null && rows.length<=fullSearchRows) message.slope = 0;
            slope = next?.slope;
        }
        // Bei manuellem Start die letzten 64 Zeilen untersuchen. So
        // blockieren leere Zeilen am Anfang die Erkennung nicht.
        if (margins) {
            const line = frameLine(margins,width,slope,'margin');
            if (line) {
                // Bezugsposition ist Zeile null. Den Schnitt in den hellen
                // Streifen legen und das Bild nur einmal verschieben.
                const tilt = slope ?? line.slope;
                const origin = line.base-(rows.length-margins.length)*tilt;
                message.shift = (Math.round(origin)%width+width)%width;
                message.slope = tilt;
                margins = null;
            }
        }
        if (end) { rows = []; margins = null; }
        emit(message);
    };
}
