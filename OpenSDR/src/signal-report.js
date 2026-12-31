import { measureStanag4285 } from './signal-stanag.js';
import { measureOthr } from './signal-othr.js';
import { measureFsk } from './signal-fsk.js';
import { signalSpectrum } from './signal-analysis.js';

const utf8 = new TextEncoder();
const bytes = (length) => new DataView(new ArrayBuffer(length));
const raw = view => new Uint8Array(view.buffer);
const little = (view, offset, number) => view.setUint32(offset,number,true);
const word = (view, offset, number) => view.setUint16(offset,number,true);
const crcTable = Uint32Array.from({ length:256 },(_,n) => {
    for (let i=0;i<8;i++) n = n & 1 ? (n>>>1)^0xedb88320 : n>>>1;
    return n;
});

// Unkomprimiertes ZIP mit ASCII-Dateinamen. Kurze Signalausschnitte
// brauchen weder ZIP64 noch eine zweite grosse Kopie zum Komprimieren.
export function signalZip(files, date) {
    const data = [], directory = [];
    let offset = 0, size = 0;
    for (const [file,value] of Object.entries(files)) {
        const name = utf8.encode(file), input = typeof value === 'string' ? utf8.encode(value) : value;
        let crc = -1;
        for (const byte of input) crc = (crc>>>8)^crcTable[(crc^byte)&255];
        const header = bytes(30), record = bytes(46);
        little(header,0,0x04034b50);
        word(header,4,20);
        word(header,10,(date.getUTCHours()<<11)|(date.getUTCMinutes()<<5)|(date.getUTCSeconds()>>1));
        word(header,12,((date.getUTCFullYear()-1980)<<9)|((date.getUTCMonth()+1)<<5)|date.getUTCDate());
        little(header,14,~crc);
        little(header,18,input.length);
        little(header,22,input.length);
        word(header,26,name.length);
        little(record,0,0x02014b50);
        word(record,4,20);
        raw(record).set(raw(header).subarray(4),6);
        little(record,42,offset);
        data.push(header,name,input);
        directory.push(record,name);
        offset += 30+name.length+input.length;
        size += 46+name.length;
    }
    const end = bytes(22);
    little(end,0,0x06054b50);
    word(end,8,directory.length/2);
    word(end,10,directory.length/2);
    little(end,12,size);
    little(end,16,offset);
    return new Blob([...data,...directory,end],{type:'application/zip'});
}

// I und Q mit demselben Faktor skalieren. Die urspruengliche Amplitude
// laesst sich aus der PCM-Zahl und dem Faktor im Begleittext rekonstruieren.
export function signalWav(rate, left, right) {
    const channels = right ? 2 : 1, length = left.length*channels*2;
    const out = bytes(length+44);
    raw(out).set(utf8.encode('RIFF    WAVEfmt '));
    little(out,4,length+36);
    little(out,16,16);
    word(out,20,1);
    word(out,22,channels);
    little(out,24,rate);
    little(out,28,rate*channels*2);
    word(out,32,channels*2);
    word(out,34,16);
    raw(out).set(utf8.encode('data'),36);
    little(out,40,length);
    let peak = 0;
    for (let i=0;i<left.length;i++) peak = Math.max(peak,Math.abs(left[i]),right ? Math.abs(right[i]) : 0);
    if (!Number.isFinite(peak)) throw Error('PCM');
    const scale = peak ? 32767/peak : 1;
    for (let i=0,n=44;i<left.length;i++,n+=channels*2) {
        out.setInt16(n,Math.round(left[i]*scale),true);
        if (right) out.setInt16(n+2,Math.round(right[i]*scale),true);
    }
    return { data:raw(out), scale, peak };
}

async function waterfall(spectrum, seconds) {
    if (spectrum.height < 2 || typeof OffscreenCanvas === 'undefined') return null;
    const { width, height, levels, startHz, binHz } = spectrum;
    const image = new OffscreenCanvas(width+100,height+88), ctx = image.getContext('2d');
    if (!ctx || !image.convertToBlob) return null;
    ctx.fillStyle = '#0c1724';
    ctx.fillRect(0,0,image.width,image.height);
    const pixels = ctx.createImageData(width,height);
    // Bezugswert ist der staerkste einzelne Messpunkt des gesamten Ausschnitts.
    const floor = Math.min(-25, levels.filter((_,i)=>!(i%47)).sort()[Math.floor(levels.length/470)] - 3);
    const colors = [[9,20,42],[19,75,139],[22,178,180],[240,218,87],[255,104,61],[255,255,255]];
    for (let i=0;i<levels.length;i++) {
        const t = Math.max(0, Math.min(5,5*(1-levels[i]/floor))), k = Math.min(4,Math.floor(t));
        for (let c=0;c<3;c++) pixels.data[i*4+c] = colors[k][c]+(colors[k+1][c]-colors[k][c])*(t-k);
        pixels.data[i*4+3] = 255;
    }
    ctx.putImageData(pixels,64,37);
    ctx.font = '15px monospace';
    ctx.fillStyle = '#e2f0fc';
    ctx.fillText((startHz ? 'I/Q   offset' : 'Audio')+' [Hz]     '+Math.round(floor)+' … 0 dB rel.',64,24);
    ctx.textAlign = 'center';
    for (let n=0;n<=8;n++) {
        const x = width*n/8;
        ctx.fillRect(64+x,37+height,1,6);
        ctx.fillText(String(Math.round(startHz+x*binHz)),64+x,height+62);
    }
    ctx.textAlign = 'right';
    for (let n=0;n<=4;n++) ctx.fillText((n*seconds/4).toFixed(2)+'s',60,42+height*n/4);
    return new Uint8Array(await (await image.convertToBlob({type:'image/png'})).arrayBuffer());
}

export function analyzeRecording(recording) {
    const stanag4285 = measureStanag4285(recording);
    const othr = stanag4285 ? null : measureOthr(recording);
    return {stanag4285, othr, fsk:stanag4285 || othr ? null : measureFsk(recording)};
}

export async function makeSignalReport(recording, analysis = analyzeRecording(recording)) {
    const { count, audioCount, plan, config, gaps } = recording;
    if (!count && !audioCount) throw Error('empty');
    // Die Puffer sind fuer die maximale Dauer reserviert. Beim vorzeitigen
    // Stopp nur den belegten Teil als WAV, Spektrum und Wasserfall ausgeben.
    const audio = recording.audio?.subarray(0,audioCount);
    const I = count ? recording.I.subarray(0,count) : audio;
    const Q = count ? recording.Q?.subarray(0,count) : null;
    const rate = count ? plan.rate : config.audioHz;
    const spectrum = signalSpectrum({ I, Q, plan:{ rate } });
    const files = {}, tracks = {};
    function add(name,rate,left,right,content) {
        // WAV verlangt ganzzahlige Hz. Messwerte und Dauer behalten den realen Takt.
        const wavRate = Math.round(rate);
        const { data, scale, peak } = signalWav(wavRate,left,right);
        files[name] = data;
        tracks[name] = { content, sampleRateHz:wavRate, samples:left.length, durationSeconds:left.length/rate,
            peak, pcmUnitsPerInputUnit:scale };
    }
    if (Q) add('iq.wav',plan.rate,I,Q,'Baseband PCM16, L=I, R=Q. Center = frequencyHz');
    else if (plan.kiwi) add('audio.wav',plan.rate,I,null,'KiwiSDR mono PCM16 before local resampling and filtering. No IQ.');
    if (audioCount) add('audio.wav',config.audioHz,audio,null,'Demodulated mono PCM16 before output volume');
    const info = { ...config, tracks, gapPositionsSamples:gaps, ...analysis, spectrum:{
        input:Q ? 'iq.wav' : 'audio.wav', axis: Q ? 'offset from frequencyHz' : 'audio frequency',
        fft:2048, window:'Hann', binHz:spectrum.binHz, frames:spectrum.height, peaksRelativeToMeanSpectrumMax:spectrum.strongest
    }};
    files['spectrum.csv'] = spectrum.csv;
    try {
        const png = await waterfall(spectrum,I.length/rate);
        if (png) files['waterfall.png'] = png;
    } catch { /* Spektrum und WAV auch ohne Canvas-Export erhalten. */ }
    files['signal.json'] = JSON.stringify(info,null,2)+'\n';
    return signalZip(files,new Date(config.utc));
}
