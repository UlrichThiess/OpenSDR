export const sstvTolerance = 250; // Hz bei der Feinabstimmung und Tonsuche

// Analoge Aktivitaetsfrequenzen in kHz, keine garantierten Sendezeiten.
// Die ISS und weitere SSTV-Downlinks kommen aus dem Satellitenverzeichnis.
export const sstvChannels = [
    [3730,'LSB'], [3735,'LSB'], [7033,'USB'], [7165,'LSB'], [7170,'LSB'], [7171,'LSB'],
    [14227,'USB'], [14230,'USB'], [14233,'USB'], [21340,'USB'], [28680,'USB'],
    [50680,'NBFM'], [50950,'USB'], [70230,'NBFM'], [70300,'NBFM'],
    [144500,'NBFM'], [144550,'USB'], [144887.5,'NBFM','PI1DFT'],
    [430950,'USB'], [432500,'USB'], [433400,'NBFM']
].map(([khz,scheme,call]) => {
    const language = scheme === 'NBFM' ? 'FM' : scheme;
    const displayName = call ? 'SSTV · ' + call : 'SSTV';
    return {
        khz, scheme, station:'SSTV', language, mode:'SSTV',
        displayName, alias:displayName + ' · ' + language, aliases:'Slow Scan Television',
        local:true, band:'local',
        country:'', width:scheme === 'NBFM' ? 15000 : 3000
    };
});

// Bei der Feinabstimmung im selben Kanal die Modulationsart beibehalten.
export function sstvScheme(hz) {
    const channel = sstvChannels.find(row => {
        const delta = hz-row.khz*1000;
        return Math.abs(delta)<=row.width/2 || (row.scheme==='USB' && delta>=0 && delta<row.width) ||
            (row.scheme==='LSB' && delta<=0 && delta>-row.width);
    });
    return channel?.scheme ?? (hz < 10e6 ? 'LSB' : hz < 50e6 ? 'USB' : 'NBFM');
}

// Auf der Skala liegt der Traeger am Rand des Seitenbands. Beim
// Abstimmen auf die Grenzfrequenz gilt der Kanal mit diesem Traeger.
export function sstvSpan(hz, width) {
    const scheme = sstvScheme(hz);
    const low = scheme === 'USB' ? hz : scheme === 'LSB' ? hz-width : hz-width/2;
    return { low, high:low+width, lsb:scheme==='LSB' };
}

// Einzelne Frequenz oder sichtbarer Ausschnitt, jeweils mit inklusiven Grenzen.
export function inSstvSpan({low,high,lsb}, min, max=min) {
    return lsb ? max > low && min <= high : max >= low && min < high;
}

export const sstvWidth = hz => sstvScheme(hz)==='NBFM' ? 15000 : 3000;
