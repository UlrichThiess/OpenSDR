// Drei Originalzeilen genuegen. Paare entlang einer Kontur stuetzen
// auch eine nur ein Pixel breite Linie. Ausreisser ohne solche Nachbarn
// durch die Umgebung ersetzen, kleine Schwankungen vorsichtig mitteln.
export function cleanLine(above, line, below) {
    const out = line.slice();
    if (!above || !below || !line.some(Boolean)) return out;
    for (let x=1; x<line.length-1; x++) {
        const c = line[x];
        let sum = 2*c, weight = 2, dark = 0, light = 0, total = 0;
        for (let k=0; k<9; k++) {
            if (k===4) continue;
            const y = k<3 ? above : k<6 ? line : below;
            const v = y[x+k%3-1], diff = v-c;
            total += v;
            if (diff>64) light++;
            else if (diff < -64) dark++;
            else {
                const w = 1-Math.abs(diff)/64;
                sum += w*v;
                weight += w;
            }
        }
        out[x] = light>=7 || dark>=7 ? total/8 : sum/weight;
    }
    return out;
}

// Eine Zeile Vorschau im Worker. Bei Bildende muss die letzte Zeile
// vor dem Endereignis zum PNG-Export gelangen. Nur Kopien uebertragen.
export function filteredRows(emit) {
    let above, pending;
    function flush(next) {
        if (!pending) return;
        emit({...pending,pixels:cleanLine(above,pending.pixels,next)});
        above = pending.pixels;
    }
    return message=>{
        if (message.type==='row') {
            flush(message.pixels);
            pending = message;
        } else {
            flush();
            above = pending = undefined;
            emit(message);
        }
    };
}
