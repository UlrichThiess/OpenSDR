export const faxTone = 1900;

// Die Abstimmfrequenz ist der unterdrueckte USB-Traeger.
// Den nominalen Audio-Durchlass inklusive der Seitenbaender markieren.
export const faxPassband = {low:1200,high:2600};
export function wfaxSpan(hz) {
    return {low:hz+faxPassband.low, high:hz+faxPassband.high};
}

export function faxDeviation(hz) {
    return [3855000,7880000,13882500].includes(hz+faxTone) ? 425 : 400;
}

export function inWfaxSpan(hz, min, max=min) {
    const {low,high} = wfaxSpan(hz);
    return (min<=hz && max>=hz) || (min<=high && max>=low);
}
