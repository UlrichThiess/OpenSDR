// Tonfolgen in Sendereihenfolge [Dauer in ms, Frequenz in Hz].
// Den letzten Ton zuerst pruefen. Kurze Bits in der Mitte messen, bei
// laengeren Toenen beide Enden und ggf. auch die Mitte kontrollieren.
function pattern(parts) {
    const probes = [];
    let ago = 0;
    for (let i=parts.length-1;i>=0;i--) {
        const [duration,hz] = parts[i];
        if (duration<30) {
            probes.push([ago+duration/2,hz,Math.min(5,duration/2-1)]);
        } else {
            const margin = Math.min(15,duration/5);
            probes.push([ago+margin,hz,5],[ago+duration-margin,hz,5]);
            if (duration>100) probes.push([ago+duration/2,hz,5]);
        }
        ago += duration;
    }
    return (tone,delay=0) => {
        for (const [t,hz,half] of probes) if (!tone(delay+t,hz,half)) return false;
        return true;
    };
}

const visTrailer = pattern([[300,2300],[10,1200],[100,2300],[30,1200]]);
// Der Schwarzpegel dauert je nach Bildformat unterschiedlich lange.
// Nur die letzten 100 ms vor den vier Abschlusstoenen benoetigen.
const mmsstv = pattern([[100,1500],[100,1900],[100,1500],[100,1900],[100,1500]]);
// FSK-ID: 100 ms Space, Startbit und STX (0x2a, LSB zuerst).
const fskStart = pattern([[100,2100],[22,1900],[22,2100],[22,1900],
    [22,2100],[22,1900],[22,2100],[22,1900]]);

// Erst nach bestaetigten Bildzeilen suchen. Kurze Fenster im vorhandenen
// Audiopuffer messen die Tonanteile mit dem Versatz des empfangenen Bilds.
// Rueckgabe: Start der Kennungssuche in absoluten Abtastwerten.
export function pictureEnd({now,ms,colors}, {lastEnd,offset=0}) {
    if (lastEnd==null) return;
    const age = (now-lastEnd)/ms;
    if (age<36) return;
    const tone = (ago,hz,half=5) => colors.powerAt(now-(ago+half)*ms,now-(ago-half)*ms,hz+offset) > .3;

    // Einzelner 30-ms-Bildimpuls nur unmittelbar an der Zeilengrenze.
    // Zeilensyncs dauern hoechstens 20 ms, auch bei den PD-Verfahren.
    if (age<=44 && lastEnd>=0 && tone(age-6,1200) && tone(age-16,1200) &&
        tone(age-26,1200,3) && !tone(age-33,1200,3) && !tone(age+5,1200,4)) return lastEnd+30*ms;

    if (age>=435 && now>=440*ms && visTrailer(tone)) return now;

    // Der VOX-Vorspann vor einem neuen Bild setzt sich mit 2300 Hz
    // fort. Diesen Folgeton abwarten, bevor das Bild abgeschlossen wird.
    const delay = 27;
    if (age>=420 && now>=(500+delay)*ms && mmsstv(tone,delay) && !tone(8,2300)) return now-delay*ms;

    // Der FSK-Vorlauf liegt bei 1500 oder 1900 Hz. Die ersten Bits
    // fuer den Kennungsdecoder nochmals aus dem Audiopuffer lesen.
    if (age>=530 && now>=530*ms && fskStart(tone)) {
        for (const hz of [1500,1900]) {
            if (tone(274,hz) && tone(394,hz) && tone(520,hz)) return now-300*ms;
        }
    }
}
