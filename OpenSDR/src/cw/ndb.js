// Nur aus dem empfangenen Text identifizieren. Die Datenbank liefert weder
// fehlende Zeichen noch eine Vorauswahl unter den Gleichwellensendern.
export function ndbFrequency(hz) {
    return hz >= 100000 && hz <= 1750000;
}

export class NdbIdentification {
    constructor(hz) {
        this.hz = hz;
    }

    accept(word, now, stations, am) {
        if (!ndbFrequency(this.hz) || !/^[A-Z0-9]{1,4}$/.test(word)) {
            this.previous = null;
            return;
        }
        const repeated = word === this.previous && now-this.time < 35000;
        this.previous = word;
        this.time = now;
        // Seltene einstellige und nicht verzeichnete Kennungen erst nach
        // Wiederholung anzeigen. Bei CW keine normalen Kurzwoerter als NDB raten.
        if (!repeated && word.length === 1) return;
        // Erst nach einem Wort nachschlagen, nicht bei jedem Abstimmvorgang.
        if (stations !== this.source) {
            this.source = stations;
            this.channel = stations.filter(row => row.nav === 'NDB' && Math.round(row.khz*1000) === this.hz);
        }
        const matches = this.channel.filter(row => row.station.split(' ')[0] === word);
        if (!matches.length && !(am && repeated && word.length >= 2)) return;
        const sites = new Set(matches.map(row=>[row.sites?.[0]?.place,row.country].filter(Boolean).join(' · ')));
        return { id:word, confirmed:matches.length>0, sites:[...sites].filter(Boolean) };
    }
}
