import { faxTone } from './channels.js';

export const speeds = [60,90,100,120,180,240];
// Alle unterstuetzten Zeilenzeiten sind bei 1500 Messwerten/s ganzzahlig.
const rate = 1500;
export const previewLength = 3*rate;
const periods = speeds.map(speed=>rate*60/speed);

function correlation(line,n,lag) {
    let a=0, b=0, aa=0, bb=0, ab=0;
    const count = n-lag;
    for (let i=0; i<count; i++) {
        const x = line[i], y = line[i+lag];
        a+=x; b+=y; aa+=x*x; bb+=y*y; ab+=x*y;
    }
    const vx = aa-a*a/count, vy = bb-b*b/count;
    if (Math.min(vx,vy)<count*40**2) return 0;
    return (ab-a*b/count)/Math.sqrt(vx*vy);
}

// Einstieg ohne Vorlauf: gleiche Bildstrukturen in benachbarten Zeilen
// suchen. Der Ringpuffer enthaelt dabei schon die ersten Bildzeilen.
export function runningImage({buffer,weights,rate:input,time,listenFrom},line) {
    const step = input/rate;
    const n = Math.min(line.length,Math.floor((time-listenFrom)/step));
    const begin = time-Math.round(n*step);
    let valid=0, white=0, black=0;
    for (let x=0, i=begin; x<n; x++) {
        const end = begin+Math.round((x+1)*step);
        let sum=0, power=0;
        for (; i<end; i++) {
            const at = i%buffer.length, f = buffer[at]-faxTone;
            if (Math.abs(f)<570) valid++;
            sum+=weights[at]*f;
            power+=weights[at];
        }
        const v = power ? sum/power : 0;
        if (v>220) white++;
        if (v< -220) black++;
        line[x] = Math.max(-440,Math.min(440,v));
    }
    // Phasensignal (95 % Schwarz), schmale Fernschreibsignale,
    // Dauertoene und leere oder verrauschte Kanaele aussortieren.
    if (valid<(time-begin)*.79 || black>n*.88 || white<n*.005 || black<n*.005) return;
    // Ein fast vollstaendig weisses Bild mit nur wenigen Konturen
    // benoetigt mehr Vergleichszeilen als ein dicht bedruckter Abschnitt.
    const sparse = black<n*.025;
    let best = n<line.length ? .40 : .26, speed;
    for (let i=periods.length-1; i>=0; i--) {
        const period = periods[i];
        if (n<2*period || (sparse && n<3*period)) continue;
        const score = correlation(line,n,period);
        if (score<=best) continue;
        // Auch breite Flaechen korrelieren. Nur ein lokales Maximum
        // am Zeilentakt und nicht eine langsame Helligkeitsaenderung gilt.
        const left = correlation(line,n,period-24), right = correlation(line,n,period+24);
        if (score<Math.max(left,right)-.01 || score-(left+right)/2<.024) continue;
        // Der Grundtakt hat vor seinen Vielfachen Vorrang.
        best = score+.055;
        speed = speeds[i];
    }
    if (!speed) return;
    // Bei alternierenden Schwarz-Weiss-Mustern wiederholt sich erst
    // jede zweite Zeile, die dazwischenliegende ist invertiert.
    if (speed===60 && correlation(line,n,rate/2)<-.90) speed = 120;
    // Ein periodischer Zweitonwechsel hat bereits im Millisekundenbereich
    // dieselbe Aehnlichkeit wie bei einer ganzen Bildzeile.
    for (const lag of [15,30,60,75,150]) {
        if (correlation(line,n,lag)>.92 && correlation(line,n,Math.round(lag/2))<.77) return;
    }
    return {speed,begin};
}
