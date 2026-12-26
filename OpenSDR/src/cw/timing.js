// Internationales Morsealphabet (ITU-R M.1677) und gaengige Umlaute.
const characters = new Map(Object.entries({
    '.-':'A', '-...':'B', '-.-.':'C', '-..':'D', '.':'E', '..-.':'F', '--.':'G', '....':'H',
    '..':'I', '.---':'J', '-.-':'K', '.-..':'L', '--':'M', '-.':'N', '---':'O', '.--.':'P',
    '--.-':'Q', '.-.':'R', '...':'S', '-':'T', '..-':'U', '...-':'V', '.--':'W', '-..-':'X',
    '-.--':'Y', '--..':'Z', '-----':'0', '.----':'1', '..---':'2', '...--':'3', '....-':'4',
    '.....':'5', '-....':'6', '--...':'7', '---..':'8', '----.':'9',
    '.-.-.-':'.', '--..--':',', '..--..':'?', '-..-.':'/', '-...-':'=', '.-.-.':'+',
    '-....-':'-', '.--.-.':'@', '-.--.':'(', '-.--.-':')', '---...':':', '.-..-.':'"',
    '.----.':"'", '..--.-':'_', '.-.-':'Ä', '---.':'Ö', '..--':'Ü', '...-.-':'⟨SK⟩',
    '........':'⟨HH⟩', '...---...':'SOS'
}));

// Punktdauer aus den letzten Tastungen und Zwischenraeumen gemeinsam bestimmen.
// Gleich lange Striche allein sind mehrdeutig. Dann helfen kurze Pausen und
// zuletzt das bisherige Tempo. Lange Pausen duerfen beliebig gedehnt sein.
function fit(history, previous, ndb) {
    let best = Infinity, unit = previous;
    // Den eingelernten Takt bei mehrdeutigen Punktfolgen bevorzugen.
    const weight = !ndb && history.length >= 6 ? 1.5 : .14;
    for (let dot = ndb ? 100 : 22; dot <= 250; dot += 2) {
        let score = weight * Math.abs(Math.log(dot / previous));
        for (const { length, gap } of history) {
            const mark = length / dot;
            const error = mark < 1.65 ? mark-1 : (mark-3)/2;
            score += Math.min(1.6,error*error);
            if (!ndb && mark>4.5) score += Math.min(3,mark-4.5);
            if (gap && gap < dot*5) {
                const space = gap / dot;
                const delta = space < 1.8 ? space-1 : (space-3)/2;
                score += .8 * Math.min(.85,delta*delta);
            }
        }
        if (score < best) { best = score; unit = dot; }
    }
    return unit;
}

export class MorseTiming {
    constructor(ndb, onText) {
        this.ndb = ndb;
        this.onText = onText;
        this.reset();
    }

    reset() {
        this.history = [];
        this.pending = [];
        this.dot = this.ndb ? 172 : 66;
        this.quality = 0;
        this.word = '';
        this.lastEnd = null;
        this.uncertain = this.missing = false;
        this.separator = '';
    }

    get letterGap() { return this.dot*(this.ndb ? 1.95 : 1.55); }
    get wordGap() { return this.dot*(this.ndb || this.history.length<4 ? 4.8 : 4.1); }

    matchesRhythm(marks) {
        const pulses = marks.map(({start,end},i) => ({
            length:end-start, gap:i ? start-marks[i-1].end : 0
        }));
        const dot = fit(pulses,this.dot,this.ndb);
        const fits = time => Math.abs(time-dot) <= .35*dot || Math.abs(time-3*dot) <= .65*dot;
        const short = gap => gap>=.4*dot && gap<=1.4*dot;
        return pulses.some(p=>short(p.gap)) &&
            pulses.every(({length,gap}) => fits(length) && (!gap || gap>=5*dot || short(gap) || Math.abs(gap-3*dot)<=dot));
    }

    mark(begin, end, clarity) {
        const length = end - begin;
        if (length < (this.ndb ? 65 : 15) || length > 900) return;
        const gap = this.lastEnd === null ? 0 : begin - this.lastEnd;
        const pulse = { length, gap, clarity };
        this.lastEnd = end;
        this.history.push(pulse);
        if (this.history.length > 18) this.history.shift();
        this.dot = fit(this.history, this.dot, this.ndb);
        this.pending.push(pulse);
        // Gleich lange Punkte mit kurzen Pausen sehen anfangs wie einzelne
        // Striche mit Zeichenpausen aus. Erst den naechsten Kontrast abwarten.
        this.uncertain = !this.ndb && this.history.length < 6 &&
            this.history.every(p=>p.length>this.dot*1.9 && (!p.gap || p.gap>this.dot*1.95));
        if (!this.uncertain && (this.history.length >= 3 || this.ndb)) this.read(false);
    }

    read(final) {
        const pulses = this.pending;
        while (pulses.length) {
            const boundary = pulses.findIndex((p,i) => i>0 && p.gap >= this.letterGap);
            if (boundary < 0 && !final && pulses.length <= 9) break;
            const group = pulses.splice(0,boundary < 0 ? pulses.length : boundary);
            let code = '', score = 0;
            for (const pulse of group) {
                const units = pulse.length/this.dot;
                const dash = units >= 1.9;
                const error = Math.abs(units - (dash ? 3 : 1)) / (dash ? 2 : 1);
                score += pulse.clarity * Math.max(0, 1-error*.75);
                code += dash ? '-' : '.';
            }
            if (group[0].gap >= this.wordGap) this.endWord();
            const char = characters.get(code);
            const confidence = score/group.length;
            if (confidence < .42 || !char) {
                this.quality *= .45;
                // Keine Teilkennung aus unvollstaendigen Buchstaben bestaetigen.
                this.word += '�';
                if (!this.ndb && this.quality && !this.missing) {
                    this.onText(this.separator+'…');
                    this.missing = true;
                    this.separator = '';
                }
                continue;
            }
            this.quality = this.quality ? .68*this.quality + 32*confidence : 100*confidence;
            // Die Luecke kann selbst die Wortgrenze enthalten.
            if (this.missing && this.separator===' ') this.separator = '';
            this.missing = false;
            this.word += char;
            this.onText(this.separator+char);
            this.separator = '';
        }
    }

    endWord() {
        if (!this.word) return;
        this.onWord?.(this.word);
        this.word = '';
        this.separator = ' ';
    }

    silence(now) {
        if (this.lastEnd === null) return;
        const pause = now-this.lastEnd;
        if (this.uncertain && pause < Math.min(1000, this.dot*11)) return;
        const initial = !this.ndb && this.history.length < 3;
        if (this.pending.length && pause >= this.dot*(initial ? 4 : 2.1)) this.read(true);
        if (pause >= this.wordGap) this.endWord();
        if (pause >= Math.max(1200,10*this.dot)) this.separator = '\n';
        if (pause >= Math.max(2000,12*this.dot)) {
            this.quality = 0;
            this.history.length = 0;
            this.lastEnd = null;
        }
    }
}
