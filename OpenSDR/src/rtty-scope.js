// Kurze Nachleuchtzeit. Im Audiopfad nur die schon vorhandenen
// komplexen Tonmessungen des Decoders in einen Ringpuffer kopieren.
export class RttyScope {
    constructor(baud,ticks) {
        this.lag = Math.round(ticks/4);
        this.size = Math.ceil(.48*baud*ticks)+this.lag;
        this.level = new Float32Array(this.size);
        this.re = new Float32Array(this.size);
        this.im = new Float32Array(this.size);
        this.x = new Float32Array(this.size);
        this.y = new Float32Array(this.size);
        this.next = 0;
    }
    sample(tone,value) {
        const i = this.next;
        this.level[i] = value;
        this.re[i] = tone.re;
        this.im[i] = tone.im;
        this.x[i] = tone.x;
        this.y[i] = tone.y;
        this.next = (i+1)%this.size;
    }
    // Phasendrehung relativ zum Sollton innerhalb einer Viertelbitzeit.
    // Nur stabile Abschnitte desselben Tons vergleichen, keine Umschaltflanken.
    trace(polarity,plot) {
        const {lag,size,level,re,im,x,y} = this;
        for (let n=lag;n<size;n++) {
            const i = (this.next+n)%size, j = (i+size-lag)%size;
            if (level[i]*level[j] < .28 || Math.abs(level[i]-level[j]) > .16) continue;
            const power = re[i]*re[i]+im[i]*im[i];
            const previous = re[j]*re[j]+im[j]*im[j];
            if (!(power>0 && previous>0)) continue;
            const scale = 1/Math.sqrt(power*previous);
            const c = (re[i]*re[j]+im[i]*im[j])*scale;
            const s = (re[i]*im[j]-im[i]*re[j])*scale;
            // Die momentane Phase des empfangenen Tons liefert die XY-Punkte.
            // Die Quadraturkomponente zeichnet die schmale Achse der Ellipse.
            const gain = Math.sqrt(Math.min(1,Math.abs(level[i]))/power);
            const u = (re[i]*x[i]+im[i]*y[i])*gain;
            const v = (re[i]*y[i]-im[i]*x[i])*gain;
            const a = u*c-.15*v*s, b = u*s+.15*v*c;
            const dx = -.11*(v*c+.15*u*s), dy = .11*(.15*u*c-v*s);
            const mark = level[i]*polarity>0;
            if (mark) plot(a,b,dx,dy,n/size);
            else plot(-b,a,-dy,dx,n/size);
        }
    }
}

export function paintRttyScope(canvas,scope,polarity) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const center = canvas.width/2, radius = center*.84;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if (!scope) return;
    ctx.setTransform(radius,0,0,-radius,center,center);
    ctx.lineCap = 'round';
    ctx.lineWidth = .032;
    let layer = -1;
    ctx.beginPath();
    scope.trace(polarity,(x,y,dx,dy,age)=>{
        // Kurze Tangenten an den Messpunkten statt Verbindungslinien
        // quer durch die Figur beim Wechsel zwischen Mark und Space.
        const band = Math.floor(age*6);
        if (layer !== band) {
            ctx.stroke();
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(86,255,158,'+(.18+band*.13)+')';
            layer = band;
        }
        ctx.moveTo(x-dx,y-dy);
        ctx.lineTo(x+dx,y+dy);
    });
    ctx.stroke();
}
