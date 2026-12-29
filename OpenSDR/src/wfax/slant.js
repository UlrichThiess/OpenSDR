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

// Der senkrechte Kartenrahmen ist schmal und hat auf mindestens einer
// Seite einen hellen Rand. Nur solche Kanten im Worker behalten.
function edges(line,left) {
    const points = [], width = line.length;
    const margin = Math.round(width*.025);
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
    return points;
}

// Geradensuche im zyklischen Zeilenraster. Die Steigung muss ueber
// einen grossen Teil des Bildes bestaetigt sein. Damit geben einzelne
// Texte, Isobaren und kurze Kanten keine Schraeglage vor.
function frameLine(rows,width,previous,margin=false) {
    const n = rows.length;
    if (n < (margin ? 48 : 128)) return;
    const step = Math.ceil(n/200), points = [];
    for (let y=0; y<n; y+=step) {
        for (const point of rows[y]) points.push(margin ? {...point,y} : {x:point,y,weight:1});
    }
    const count = Math.ceil(n/step);
    if (points.length<count/2) return;
    const votes = new Uint16Array(width+2);
    const peaks = margin && new Uint16Array(width);
    let support = 0, slope = 0, base;
    // Ohne gemessene Steigung im kurzen Ausschnitt nur fast senkrechte
    // Linien zulassen (100 ppm). Ueber das ganze Bild bis zu 1000 ppm.
    const max = Math.ceil(n*width*(margin ? .0001 : .001));
    const center = previous==null ? 0 : Math.round(previous*n);
    const radius = previous==null ? max : 6;
    for (let d=center-radius; d<=center+radius; d++) {
        votes.fill(0);
        const m = d/n;
        for (let j=0; j<points.length; j++) {
            const p = points[j];
            const x = Math.round(p.x-p.y*m);
            votes[1+(x<0 ? x+width : x>=width ? x-width : x)] += p.weight;
        }
        votes[0] = votes[width];
        votes[width+1] = votes[1];
        for (let i=0; i<width; i++) {
            const score = votes[i]+votes[i+1]+votes[i+2];
            if (margin && score>peaks[i]) peaks[i] = score;
            if (score>support) {
                support = score;
                slope = m;
                base = i;
            }
        }
    }
    // Randstimmen haben Gewicht 1 oder 2. Eine einzelne Linie ohne
    // erkennbaren Karteninhalt reicht auch bei voller Hoehe nicht.
    if (support<count*(margin ? 1.1 : .48)) return;
    if (margin) {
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
        if (k<count*(margin ? .65 : .5) || last-first<n*.65) return;
        if (margin && inside<count*.25) return;
        slope = (k*sxy-sx*sy)/(k*syy-sy*sy);
        base = (sx-slope*sy)/k;
    }
    return {base,slope:Math.abs(slope)*n<1 ? 0 : slope};
}

export function trackFrame(emit) {
    let rows = [], width, slope, margins;
    return message=>{
        if (message.type==='start') {
            rows = [];
            width = message.width;
            margins = message.manual ? [] : null;
            slope = undefined;
        }
        if (message.type==='row') {
            const left = margins && [];
            rows.push(edges(message.pixels,left));
            if (margins) {
                margins.push(left);
                if (margins.length>64) margins.shift();
            }
        }
        if ((message.type==='row' && rows.length%128===0) || (message.type==='end' && rows.length%128)) {
            const next = frameLine(rows,width,slope)?.slope;
            if (next!=null) message.slope = next;
            slope = next;
        }
        // Bei manuellem Start die letzten 64 Zeilen untersuchen. So
        // blockieren leere Zeilen am Anfang die Erkennung nicht.
        if (margins && (message.type==='end' || (message.type==='row' && rows.length%32===0))) {
            const line = frameLine(margins,width,slope,true);
            if (line) {
                // Bezugsposition ist Zeile null. Den Schnitt in den hellen
                // Streifen legen und das Bild nur einmal verschieben.
                const tilt = slope ?? line.slope;
                const origin = line.base-(rows.length-margins.length)*tilt;
                message.shift = (Math.round(origin-width*.02)%width+width)%width;
                message.slope = tilt;
                margins = null;
            }
        }
        if (message.type==='end') { rows = []; margins = null; }
        emit(message);
    };
}
