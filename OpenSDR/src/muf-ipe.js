// NOAA WAM-IPE, IPE05: 4 Grad Laenge, 2 Grad Breite, von Sued nach Nord.
const nx = 90, ny = 91;
function check(value) {
    if (!value) throw new Error('WAM-IPE: unexpected grid');
}

export function modelField({ time, run, values, plot }, levels) {
    if (!Array.isArray(values) || values.length !== nx*ny || !Number.isFinite(run)
        || run > time || time-run > 48*3600000 || !values.every(v => Number.isInteger(v) && v > 0 && v <= 12000)) return null;
    const sample = (lat, lon) => {
        const x = ((lon % 360 + 360) % 360) / 4, y = Math.max(0, Math.min(90, (lat+90)/2));
        const i = Math.floor(x), j = Math.min(89, Math.floor(y)), right = (i+1) % nx;
        const row = k => values[k*nx+i]*(1-(x-i)) + values[k*nx+right]*(x-i);
        const mhz = (row(j)*(1-(y-j)) + row(j+1)*(y-j)) / 100;
        let index = 0;
        while (index < levels.length && levels[index] <= mhz) index++;
        return { mhz, index, low:mhz, high:mhz, km:0 };
    };
    return { time, run, model:true, plot:Boolean(plot), levels, sample };
}

export function ipeStamp(time) {
    return new Date(time).toISOString().slice(0,16).replace(/[-:]/g,'');
}

// Nur das dokumentierte NetCDF-Classic-Raster mit 64-Bit-Offsets akzeptieren.
// Variablen nach Namen und Dimensionen lesen, nicht nach festen Dateioffsets.
export function readIpe(buffer, { time, run, kind }) {
    const data = new DataView(buffer);
    const decoder = new TextDecoder();
    let offset = 0;
    function uint() {
        const n = data.getUint32(offset);
        offset += 4;
        return n;
    }
    function text(n = uint()) {
        check(n <= 1024);
        const value = decoder.decode(new Uint8Array(buffer,offset,n));
        offset += (n+3) & ~3;
        return value;
    }
    function list(tag, read) {
        const type = uint(), count = uint();
        check((type === tag || (!type && !count)) && count <= 64);
        return Array.from({length:count},read);
    }
    function attributes() {
        return Object.fromEntries(list(12,() => {
            const name = text();
            check(uint() === 2);
            return [name,text()];
        }));
    }
    check(buffer.byteLength <= 512000 && uint() === 0x43444602 && uint() === 0);
    const dims = list(10,() => { text(); return uint(); });
    const meta = attributes();
    check(meta.model === 'ipe' && meta.run_type === kind && meta.cadence === '05'
        && meta.init_date === ipeStamp(run).replace('T','_')+'00'
        && meta.fcst_date === ipeStamp(time).replace('T','_')+'00');
    const vars = Object.fromEntries(list(11,() => {
        const name = text(), rank = uint();
        check(rank <= 3);
        const shape = Array.from({length:rank},()=>dims[uint()]);
        const { units } = attributes();
        const type = uint(), size = uint(), high = uint(), start = uint();
        check(high === 0 && start + size <= buffer.byteLength);
        return [name,{ shape, units, type, size, start }];
    }));
    function floats(name, unit, shape) {
        const v = vars[name];
        check(v && v.type === 5 && v.units === unit && String(v.shape) === String(shape)
            && v.start >= offset && v.size === 4*shape.reduce((a,b)=>a*b));
        return i => data.getFloat32(v.start+4*i);
    }
    const lon = floats('lon','degrees_east',[nx]), lat = floats('lat','degrees_north',[ny]);
    for (let i=0;i<nx;i++) check(lon(i) === 4*i);
    for (let j=0;j<ny;j++) check(lat(j) === 2*j-90);
    const density = floats('NmF2','m-3',[ny,nx]), height = floats('HmF2','km',[ny,nx]);
    return Array.from({length:nx*ny},(_,i) => {
        // Kritische Frequenz in MHz und MUF(3000) nach Shimazaki (Naeherung).
        const foF2 = 8.98e-6 * Math.sqrt(density(i)), km = height(i);
        check(km > 80 && km < 1000 && foF2 > 0 && foF2 < 50);
        return Math.round(100 * foF2 * 1490 / (km+176));
    });
}

// Auf statischen Hosts ist der NOAA-Datendienst nicht per CORS erreichbar.
// Fuer diese Ansicht die publizierten 19 MUF-Farbstufen der SWPC-Karte lesen.
// Bei Aenderungen am Kartenformat keine vermeintlichen Frequenzen anzeigen.
export function readMufPlot(pixels, width, height) {
    check(width === 1600 && height === 900 && pixels.length === width*height*4);
    const color = (x,y) => {
        const i = 4*(y*width+x);
        return (pixels[i]<<16) | (pixels[i+1]<<8) | pixels[i+2];
    };
    const colors = new Map();
    check(color(1468,336) === 0x1d068e && color(1468,135) === 0xf3ee27);
    for (let i=0;i<19;i++) {
        const rgb = color(1468,Math.round(342-(i+.5)*213/19));
        // Die Schattierung und Landflaechen des Diagramms veraendern die Palette.
        for (const shade of [1,.8]) for (const land of [false,true]) {
            const key = [16,8,0].reduce((key,shift) => {
                const c = Math.floor(((rgb>>shift)&255)*shade);
                return (key<<8) | (land ? Math.floor(.75*c+63.75) : c);
            },0);
            colors.set(key,Math.round((i+.5)*5000/19));
        }
    }
    const values = [];
    for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) {
        const x = Math.round(867+((i+45)%nx)*6.4), y = Math.round(375-j*3.2);
        const nearby = [];
        for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) {
            const v = colors.get(color(Math.min(1441,Math.max(869,x+dx)),Math.min(373,Math.max(90,y+dy))));
            if (v) nearby.push(v);
        }
        nearby.sort((a,b) => a-b);
        values.push(nearby[nearby.length>>1] || 0);
    }
    check(values.filter(Boolean).length > .95*nx*ny);
    // Luecken durch Kartenraender und Kuesten nur aus der Nachbarschaft fuellen.
    for (let i=0;i<values.length;i++) if (!values[i]) {
        const near = [values[i-nx],values[i+nx],values[i%nx ? i-1 : i+nx-1],values[(i+1)%nx ? i+1 : i+1-nx]].filter(Boolean);
        check(near.length);
        values[i] = Math.round(near.reduce((a,b)=>a+b)/near.length);
    }
    return values;
}
