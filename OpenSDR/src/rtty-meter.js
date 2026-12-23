// Kurzes Spektrum alle Viertelbitzeiten, direkt aus dem gefilterten
// Monosignal. Der Abstand dient nur der Zuordnung zweier gemessener Peaks.
export class RttyMeter {
    constructor(rate,length,profile,center) {
        this.pcm = new Float32Array(length);
        this.frame = new Float64Array(length);
        this.window = Float64Array.from(this.frame,(_,i)=>.5-.5*Math.cos(2*Math.PI*i/length));
        this.bin = rate/length;
        this.center = this.midpoint = center;
        this.shift = profile.shiftHz;
        this.width = profile.bandwidthHz;
        this.first = Math.floor((center-this.width/2)/this.bin)-1;
        const last = Math.ceil((center+this.width/2)/this.bin)+1;
        this.coefficients = Float64Array.from({length:last-this.first+1},(_,i)=>2*Math.cos(2*Math.PI*(this.first+i)/length));
        this.amplitudes = new Float64Array(this.coefficients.length);
        // 600 ms enthalten bei 45,45 Bd gut dreieinhalb Zeichen.
        this.history = new Float64Array(Math.ceil(.6*profile.baud*4));
        this.sorted = new Float64Array(this.history.length);
        this.count = 0;
        this.low = this.high = null;
    }
    // Goertzel fuer die wenigen Frequenzlinien im Empfangsbereich.
    power(coefficient) {
        const data = this.frame;
        let a = 0, b = 0;
        for (let i=0;i<data.length;i++) {
            const next = data[i]+coefficient*a-b;
            b = a;
            a = next;
        }
        return a*a+b*b-coefficient*a*b;
    }
    peak(pos) {
        const {pcm,frame,window,coefficients,amplitudes} = this;
        let energy = 0;
        for (let i=0;i<pcm.length;i++) {
            const v = pcm[pos];
            frame[i] = v*window[i];
            energy += v*frame[i];
            if (++pos===pcm.length) pos = 0;
        }
        if (energy/pcm.length < 1e-12) return 0;
        let k = 0;
        for (let i=0;i<coefficients.length;i++) {
            amplitudes[i] = Math.sqrt(Math.max(0,this.power(coefficients[i])));
            if (amplitudes[i]>amplitudes[k]) k=i;
        }
        if (!k || k===amplitudes.length-1) return 0;
        // Interpolation des Hann-Hauptmaximums mit seinen beiden Nachbarn.
        const l = amplitudes[k-1], m = amplitudes[k], r = amplitudes[k+1];
        const bin = this.first+k+2*(r-l)/(2*m+l+r);
        const hz = bin*this.bin;
        if (Math.abs(hz-this.center)>this.width/2) return 0;
        // Nur nahezu reine Tonabschnitte werten, keine Flanken oder Rauschspitzen.
        const power = this.power(2*Math.cos(2*Math.PI*bin/pcm.length));
        return 4*power > .86*energy*pcm.length ? hz : 0;
    }
    cluster(other) {
        const a = this.sorted;
        let best = 0, count = 0, left = 0;
        // Median der dichtesten Gruppe stabiler Einzelmessungen. Fuer den
        // zweiten Peak kommen nur Werte im Bereich der gewaehlten Shift infrage.
        const tolerance = Math.max(10,this.shift*.08);
        for (let i=0;i<a.length;i++) {
            const hz = a[i];
            if (!hz || (other && Math.abs(Math.abs(hz-other)-this.shift)>tolerance)) {
                left = i+1;
                continue;
            }
            while (hz-a[left]>6) left++;
            if (i-left+1>count) { count=i-left+1; best=(i+left)>>1; }
        }
        return count>=7 ? a[best] : null;
    }
    measure(pos) {
        this.history[this.count++ % this.history.length] = this.peak(pos);
        if (this.count%8) return false;
        this.sorted.set(this.history);
        this.sorted.sort();
        const first = this.cluster();
        const second = first && this.cluster(first);
        if (second) {
            this.low = Math.min(first,second);
            this.high = Math.max(first,second);
            this.midpoint = (this.low+this.high)/2;
        } else {
            // Bei laengerem Dauerton die letzte Zuordnung erhalten. Die
            // zweite Frequenz niemals aus der ersten und der Shift ableiten.
            if (!first) this.midpoint = this.center;
            this.low = first && first<this.midpoint ? first : null;
            this.high = first && first>=this.midpoint ? first : null;
        }
        return true;
    }
}
