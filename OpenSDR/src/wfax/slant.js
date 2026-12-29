// Der senkrechte Kartenrahmen ist schmal und hat auf mindestens einer
// Seite einen hellen Rand. Nur solche Kanten im Worker behalten.
function edges(line) {
    const points = [], width = line.length;
    const margin = Math.round(width*.025);
    let last = -margin;
    for (let x=0; x<width; x++) {
        if (line[x]>=176) continue;
        const start = x;
        let sum = 0, mass = 0;
        while (x<width && line[x]<176) {
            const dark = 223-line[x];
            sum += x*dark;
            mass += dark;
            x++;
        }
        const clear = start-last>=margin;
        last = x;
        if (x-start>width*.006 || mass<78) continue;
        if (!clear || start<margin) {
            let i=x;
            while (i<x+margin && line[i]>=176) i++;
            if (i<x+margin) continue;
        }
        points.push(sum/mass);
    }
    return points;
}

// Geradensuche im zyklischen Zeilenraster. Die Steigung muss ueber
// einen grossen Teil des Bildes bestaetigt sein. Damit geben einzelne
// Texte, Isobaren und kurze Kanten keine Schraeglage vor.
function frameSlope(rows,width,previous) {
    const n = rows.length;
    if (n<128) return;
    const step = Math.ceil(n/200), points = [];
    for (let y=0; y<n; y+=step) {
        for (const x of rows[y]) points.push({x,y});
    }
    const count = Math.ceil(n/step);
    if (points.length<count/2) return;
    const votes = new Uint16Array(width+2);
    let support = 0, slope = 0, base;
    // Maximal 0,1 Prozent Taktfehler. Erst auf rund ein Pixel
    // aufloesen, anschliessend die Linie mit Subpixelwerten einpassen.
    const max = Math.ceil(n*width*.001);
    const center = previous==null ? 0 : Math.round(previous*n);
    const radius = previous==null ? max : 6;
    for (let d=center-radius; d<=center+radius; d++) {
        votes.fill(0);
        const m = d/n;
        for (let j=0; j<points.length; j++) {
            const p = points[j];
            const x = Math.round(p.x-p.y*m);
            votes[1+(x<0 ? x+width : x>=width ? x-width : x)]++;
        }
        votes[0] = votes[width];
        votes[width+1] = votes[1];
        for (let i=0; i<width; i++) {
            const score = votes[i]+votes[i+1]+votes[i+2];
            if (score>support) {
                support = score;
                slope = m;
                base = i;
            }
        }
    }
    if (support<count*.48) return;
    for (let pass=0; pass<2; pass++) {
        let sx=0, sy=0, sxy=0, syy=0, k=0, first=n, last=-1;
        for (const {x,y} of points) {
            if (last===y) continue;
            const predicted = base+slope*y;
            const value = x+width*Math.round((predicted-x)/width);
            if (Math.abs(value-predicted)>2) continue;
            sx+=value; sy+=y; sxy+=value*y; syy+=y*y;
            k++;
            first = Math.min(first,y);
            last = y;
        }
        if (k<count*.5 || last-first<n*.65) return;
        slope = (k*sxy-sx*sy)/(k*syy-sy*sy);
        base = (sx-slope*sy)/k;
    }
    return Math.abs(slope)*n<1 ? 0 : slope;
}

export function trackFrame(emit) {
    let rows = [], width, slope;
    return message=>{
        if (message.type==='start') {
            rows = [];
            width = message.width;
            slope = undefined;
        }
        if (message.type==='row') {
            rows.push(edges(message.pixels));
        }
        if ((message.type==='row' && rows.length%128===0) || (message.type==='end' && rows.length%128)) {
            const next = frameSlope(rows,width,slope);
            if (next!=null) message.slope = next;
            slope = next;
        }
        if (message.type==='end') rows = [];
        emit(message);
    };
}
