// Robot-36-Pruefmuster im I/Q-Testempfaenger. Acht Farbbalken in
// BT.601, darunter Grautreppe und gegenlaeufige Helligkeitsverlaeufe.
const bars = [
    [235,128,128], [210,146,16], [170,16,166], [145,34,54],
    [106,222,202], [81,240,90], [41,110,240], [16,128,128]
];
function tone(t) {
    if (t<300) return 1900;
    if (t<310) return 1200;
    if (t<610) return 1900;
    if (t<640) return 1200;
    if (t<880) return (136 >> Math.floor((t-640)/30))&1 ? 1100 : 1300;
    if (t<910) return 1200;
    const pos = t-910, y = Math.floor(pos/150), ms = pos-y*150;
    if (ms<9) return 1200;
    if (ms<12) return 1500;
    if (ms>=100 && ms<104.5) return y%2 ? 2300 : 1500;
    if (ms>=104.5 && ms<106) return 1900;
    const part = ms<100 ? 0 : 1+y%2;
    const x = part ? (ms-106)/44 : (ms-12)/88;
    const column = Math.min(7,Math.floor(8*x));
    const level = y<160 ? bars[column][part] : part ? 128 :
        16 + 219*(y<200 ? column/7 : y<220 ? 1-x : x);
    return 1500+level*800/255;
}

// Der Decoder erhaelt keine Bilddaten aus dem Testgenerator.
export class SstvDemo {
    phase = 0;
    position = 0;
    read(I,Q,rate) {
        const step = 1000/rate;
        for (let i=0; i<I.length; i++) {
            if (this.position>=38000) this.position -= 38000;
            const t = this.position-250;
            this.position += step;
            if (t<0 || t>=36910) continue;
            this.phase = (this.phase+2*Math.PI*tone(t)/rate)%(2*Math.PI);
            I[i] = .35*Math.cos(this.phase);
            Q[i] = .35*Math.sin(this.phase);
        }
    }
}
