import { stanagScheme } from './stanag/channels.js';
import { sstvScheme } from './sstv/channels.js';
import { aprsScheme } from './aprs/channels.js';

export const hasChannelSpan = mode => mode==='HFDL' || mode==='APRS' || mode==='SSTV' || mode==='STANAG';

// Gemeinsame Wahl fuer Empfaenger, Filter, Pegelmesser und Skala.
export function channelScheme(mode,hz) {
    if (mode==='DRM') return 'AM';
    if (mode==='DMR') return 'NBFM';
    if (mode==='STANAG') return stanagScheme(hz);
    if (mode==='HFDL') return 'USB';
    if (mode==='SSTV') return sstvScheme(hz);
    if (mode==='APRS') return aprsScheme(hz);
    return mode;
}

// Auf der Skala liegt der Traeger am Rand des Seitenbands. Beim
// Abstimmen auf die Grenzfrequenz gilt der Kanal mit diesem Traeger.
export function channelSpan(mode, hz, width) {
    const scheme = channelScheme(mode,hz);
    const low = scheme === 'USB' ? hz : scheme === 'LSB' ? hz-width : hz-width/2;
    return { low, high:low+width, lsb:scheme==='LSB' };
}

// Einzelne Frequenz oder sichtbarer Ausschnitt, jeweils mit inklusiven Grenzen.
export function inChannelSpan({low,high,lsb}, min, max=min) {
    return lsb ? max > low && min <= high : max >= low && min < high;
}
