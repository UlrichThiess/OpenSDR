export const faxTone = 1900;

// Die Abstimmfrequenz ist der unterdrueckte USB-Traeger.
// Nur die beiden Bildtoene und den Bereich dazwischen einrahmen.
export function wfaxSpan(hz) {
    const center = hz+faxTone;
    const deviation = [3855000,7880000,13882500].includes(center) ? 425 : 400;
    return {low:center-deviation, high:center+deviation};
}

export function inWfaxSpan(hz, min, max=min) {
    const {low,high} = wfaxSpan(hz);
    return (min<=hz && max>=hz) || (min<=high && max>=low);
}
