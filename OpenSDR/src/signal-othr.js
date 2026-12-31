// Copyright (c) 2026 Ulrich Thiess. MIT (siehe LICENSE-MIT.txt).
import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { measureTracks } from './signal-analysis.js';

// Vergleichswerte fuer Kurzwellenradar, keine Liste von Sendefrequenzen.
// https://www.iaru-r1.org/spectrum/monitoring-system/iarums-wiki/radars/
const sweepRates = [7,10,12.5,20,25,40,1000/24,50,1000/15,1000/12,100];
const round = value=>Math.round(value*100)/100;
const median = values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];

// In AM bleibt beim Kiwi nur die Huellkurve. Kurze, steil ansteigende
// Impulse suchen. Ein einzelner Ton oder 40 Hz im Spektrum reichen nicht.
function pulses(samples,rate) {
    const width = Math.max(1,Math.round(rate*.00025));
    let sum = 0, power = 0;
    for (const x of samples) { sum+=x; power+=x*x; }
    const mean = sum/samples.length;
    const rms = Math.sqrt(power/samples.length-mean*mean);
    if (!(rms>0)) return [];
    const events = [];
    let start = -1, low = 0, end = 0;
    sum = 0;
    for (let i=0;i<samples.length;i++) {
        sum += samples[i]-(i>=width ? samples[i-width] : 0);
        if (i<width-1) continue;
        const level = (sum/width-mean)/rms;
        if (level<.5) {
            if (start>=0) {
                const duration = (end-start+1)/rate;
                if (duration>=.001 && duration<=.005) events.push({time:start/rate,duration});
                start = -1;
            }
            low = i;
        } else if (level>1.25) {
            if (start<0 && low && i-low<rate*.0005) start = i;
            end = i;
        }
    }
    return events;
}

// Momentanfrequenz aus der mittleren Phasendrehung in kurzen I/Q-Bloecken.
// Ohne gerichtete Drehung (Rauschen, Sendepausen) den Verlauf unterbrechen.
function iqFrequency(I,Q,rate,step) {
    const track = new Float32Array(Math.floor(I.length/step));
    for (let n=0;n<track.length;n++) {
        let r = 0, j = 0, power = 0;
        for (let i=n*step+1;i<(n+1)*step;i++) {
            r += I[i]*I[i-1]+Q[i]*Q[i-1];
            j += Q[i]*I[i-1]-I[i]*Q[i-1];
            power += I[i]**2+Q[i]**2+I[i-1]**2+Q[i-1]**2;
        }
        track[n] = 4*(r*r+j*j)>.45*power*power ? Math.atan2(j,r)*rate/(2*Math.PI) : NaN;
    }
    return track;
}

// Bei Einseitenbandempfang den staerksten Ton je Kurzzeitspektrum messen.
// Das sichtbare Teilstueck kann deutlich schmaler als der HF-Sweep sein.
function audioFrequency(samples,rate,step) {
    const size = 2**Math.round(Math.log2(rate*.0014)), fft = FFT.ofLength(size);
    const window = Float32Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/size));
    const data = new Float32Array(size);
    const track = new Float32Array(1+Math.floor((samples.length-size)/step));
    for (let n=0;n<track.length;n++) {
        for (let i=0;i<size;i++) data[i] = samples[n*step+i]*window[i];
        const [r,j] = fft.transform(data);
        let peak = 0, bin = 0, sum = 0;
        for (let i=0;i<=size/2;i++) {
            const p = r[i]**2+j[i]**2;
            if (p>peak) { peak=p; bin=i; }
            sum += p;
        }
        track[n] = peak>.32*sum && bin>0 && bin<size/2 ? bin*rate/size : NaN;
    }
    return track;
}

// Gerade an jedes zusammenhaengende Stueck anpassen. Spruenge zwischen
// FSK-Toenen sowie nur langsam driftende Traeger sind keine Frequenzrampen.
function sweeps(I,rate,Q) {
    const step = Math.round(rate*(Q ? .00025 : .0005));
    const f = Q ? iqFrequency(I,Q,rate,step) : audioFrequency(I,rate,step);
    const events = [];
    let start = 0;
    for (let i=0;i<=f.length;i++) {
        if (Number.isFinite(f[i]) && (i===start || Math.abs(f[i]-f[i-1])<(Q ? 3500 : 1800))) continue;
        const length = i-start;
        if (length>=8 && length*step<=rate*.16) {
            let sum = 0, square = 0, cross = 0;
            for (let k=0;k<length;k++) {
                const hz = f[start+k];
                sum += hz;
                square += hz*hz;
                cross += (k-(length-1)/2)*hz;
            }
            const variance = length*(length*length-1)/12;
            const span = cross*length/variance;
            if (Math.abs(span)>=(Q ? 5500 : 2600) &&
                cross*cross>(Q ? .95 : .90)*variance*(square-sum*sum/length)) {
                events.push({time:start*step/rate,duration:length*step/rate,span});
            }
        }
        start = Number.isFinite(f[i]) ? i : i+1;
    }
    return events;
}

// Nur Serien mit gleichem Abstand, aehnlicher Laenge und gleicher
// Sweep-Richtung zaehlen. Den Takt aus den Zeitpunkten messen, nicht
// den Vergleichswert als Messergebnis ausgeben.
function train(events,pattern,input) {
    const envelope = pattern==='pulse';
    let best = null;
    for (let i=0;i<events.length-1;) {
        const first = events[i], interval = events[i+1].time-first.time;
        const tolerance = envelope ? .0005 : .0012;
        let end = i+1;
        while (end<events.length) {
            const event = events[end];
            if (Math.abs(event.time-events[end-1].time-interval)>tolerance ||
                Math.abs(event.duration/first.duration-1)>.25 ||
                (!envelope && Math.abs(event.span/first.span-1)>.25)) break;
            end++;
        }
        const count = end-i;
        if (count>=(envelope ? 32 : 8) && count>(best?.count || 0)) {
            const period = (events[end-1].time-first.time)/(count-1);
            const series = events.slice(i,end);
            const duration = median(series.map(e=>e.duration));
            const hz = 1/period;
            const pulsed = Math.abs(hz-40)<.25 && duration/period<.24;
            if ((envelope ? pulsed : sweepRates.some(rate=>Math.abs(hz-rate)<rate*.012)) &&
                series.every((e,k)=>Math.abs(e.time-first.time-k*period)<tolerance)) {
                best = {format:'OTHR',input,pattern,repetitionHz:round(hz),periodMs:round(period*1000),count};
                if (!envelope) {
                    best.sweepSpanHz = Math.round(Math.abs(median(series.map(e=>e.span))));
                    best.direction = first.span>0 ? 'up' : 'down';
                }
                // Ein im Seitenband sichtbares Teilstueck belegt keine Sendepause.
                if (pulsed && (envelope || input==='iq.wav')) {
                    best.pulseMs = round(duration*1000);
                    if (envelope || (best.sweepSpanHz>=9000 && best.sweepSpanHz<=16000)) {
                        best.candidate = '29B6 Kontayner';
                    }
                }
            }
        }
        i = Math.max(i+1,end-1);
    }
    return best;
}

export function analyzeOthr(I,rate,Q=null) {
    if (!(rate>=6000 && rate<=192000) || I.length<rate*.5) return null;
    if (!Q) {
        const result = train(pulses(I,rate),'pulse','audio.wav');
        if (result) return result;
    }
    return train(sweeps(I,rate,Q),'sweep',Q ? 'iq.wav' : 'audio.wav');
}

export function measureOthr(recording) {
    const hz = recording.config.frequencyHz;
    if (hz<3000000 || hz>32000000) return null;
    // Bei vorhandenem I/Q ist die Frequenzrampe pruefbar. Dann niemals
    // allein aus der Huellkurve des demodulierten Tons auf Radar schliessen.
    return measureTracks(recording.Q && recording.count ? {...recording,audioCount:0} : recording,analyzeOthr);
}
