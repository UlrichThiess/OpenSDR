export const faxTone = 1900;

export const faxPassband = {low:1200,high:2600};
export const faxSignalWidth = 3000;
const pinneberg = new Map([[3855000,'DDH3'],[7880000,'DDK3'],[13882500,'DDK6']]);

// Die Radioskala umfasst den HF-Kanal einschliesslich der Seitenbaender.
// Bezug ist die Bildmitte, nicht der unterdrueckte USB-Traeger oder der NF-Filter.
export function wfaxSpan(hz) {
    const center = hz+faxTone;
    return {low:center-faxSignalWidth/2, high:center+faxSignalWidth/2};
}

export function faxDeviation(hz) {
    return pinneberg.has(hz+faxTone) ? 425 : 400;
}

// EiBi nennt bei Pinneberg nur den Betreiber. Ortsnamen ohne
// Rufzeichen (z.B. St.Peterburg) nicht als Kennung uebernehmen.
export function faxCallSign(call,hz) {
    if (call==='DWD') return pinneberg.get(hz+faxTone) || '';
    return /^[A-Z0-9]{3,8}$/.test(call) ? call : '';
}

export function inWfaxSpan(hz, min, max=min) {
    const {low,high} = wfaxSpan(hz);
    return (min<=hz && max>=hz) || (min<=high && max>=low);
}
