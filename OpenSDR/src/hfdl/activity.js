import { language } from '../i18n.js';
import { groundStations, stationName, systemTableVersion } from './stations.js';

// Eine SPDU nennt die eigene Station und wechselnde Nachbarstationen.
// Zehn Minuten lassen bei 32 s je Rahmen etwas mehr als zwei Umlaeufe zu.
const lifetime=10*60*1000;
const active={
    de:'Aktiv gemeldet', en:'Reported active', fr:'Signalée active', it:'Segnalata attiva',
    es:'Actividad anunciada', nl:'Actief gemeld', pl:'Zgłoszona aktywność', pt:'Atividade anunciada'
};

export class HfdlActivity {
    reports=new Map();
    revision=0;

    receive(item,hz,now) {
        if (item.kind!=='SPDU' || !groundStations[item.gs]) return;
        // Bei einer fremden Tabellenversion sind die Bitpositionen unsicher.
        // Dann ist nur die tatsaechlich empfangene Frequenz der Quelle belegt.
        if (item.version!==systemTableVersion) {
            const khz=hz/1000;
            if (groundStations[item.gs].channels.includes(khz)) this.save(item.gs,[khz],item.gs,now);
            return;
        }
        const seen=new Set();
        for (const {id,mask} of item.stations || []) {
            const gs=groundStations[id];
            if (!gs || seen.has(id)) continue;
            seen.add(id);
            const channels=gs.channels.filter((_,bit)=>mask & (1<<bit));
            this.save(id,channels,item.gs,now);
        }
    }

    save(id,channels,source,now) {
        // Jede Maske ersetzt die vorherige Meldung fuer genau diese Station.
        if (channels.length) {
            const utc=new Date(now).toISOString().slice(11,19)+' UTC';
            const label=[active[language],'SPDU',stationName(source),utc].join(' · ');
            this.reports.set(id,{channels,label,now});
        } else if (!this.reports.delete(id)) return;
        this.revision++;
    }

    expire(now) {
        for (const [id,report] of this.reports) {
            if (now-report.now<lifetime) continue;
            this.reports.delete(id);
            this.revision++;
        }
    }

    label(row) {
        const report=this.reports.get(row.hfdl);
        return report?.channels.includes(row.khz) ? report.label : '';
    }
}
