export const faxTone = 1900;

export const faxPassband = {low:1200,high:2600};
export const faxSignalWidth = 3000;
const pinneberg = new Map([[3855000,'DDH3'],[7880000,'DDK3'],[13882500,'DDK6']]);

// Die Radioskala umfasst den HF-Kanal einschliesslich der Seitenbaender.
// Bezug ist die Bildmitte, nicht der unterdrueckte USB-Traeger oder der NF-Filter.
export function wfaxSpan(hz, width=faxSignalWidth) {
    // Breite manuelle Filter bleiben vollstaendig im oberen Seitenband.
    const low = hz+Math.max(0,faxTone-Math.floor(width/2));
    return {low, high:low+width};
}

export function faxDeviation(hz) {
    return pinneberg.has(hz+faxTone) ? 425 : 400;
}

// EiBi nennt mitunter nur den Betreiber oder den Ort. Zuordnungen
// immer auch mit der jeweiligen Bildmitte abgleichen.
export function faxCallSign(call,hz) {
    if (call==='St.Peterburg' && hz+faxTone===2640000) return 'UGC';
    if (call==='DWD') return pinneberg.get(hz+faxTone) || '';
    return /^[A-Z0-9]{3,8}$/.test(call) ? call : '';
}

export function inWfaxSpan(hz, min, max=min) {
    const {low,high} = wfaxSpan(hz);
    return (min<=hz && max>=hz) || (min<=high && max>=low);
}
