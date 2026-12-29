import { sstvScheme } from './sstv/channels.js';
import { aprsScheme } from './aprs/channels.js';

// Auf der Skala liegt der Traeger am Rand des Seitenbands. Beim
// Abstimmen auf die Grenzfrequenz gilt der Kanal mit diesem Traeger.
export function channelSpan(mode, hz, width) {
    const scheme = mode==='HFDL' ? 'USB' : mode==='APRS' ? aprsScheme(hz) : sstvScheme(hz);
    const low = scheme === 'USB' ? hz : scheme === 'LSB' ? hz-width : hz-width/2;
    return { low, high:low+width, lsb:scheme==='LSB' };
}

// Einzelne Frequenz oder sichtbarer Ausschnitt, jeweils mit inklusiven Grenzen.
export function inChannelSpan({low,high,lsb}, min, max=min) {
    return lsb ? max > low && min <= high : max >= low && min < high;
}
