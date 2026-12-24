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
    for (let dot = ndb ? 100 : 22; dot <= 250; dot += 2) {
        let score = .14 * Math.abs(Math.log(dot / previous));
        for (const { length, gap } of history) {
            const mark = length / dot;
            const error = mark < 1.65 ? mark-1 : (mark-3)/2;
            score += Math.min(1.6,error*error);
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
        this.uncertain = false;
        this.separator = '';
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
            const boundary = pulses.findIndex((p,i) => i>0 && p.gap >= this.dot*1.95);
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
            if (group[0].gap >= 4.8*this.dot) this.endWord();
            const char = characters.get(code);
            const confidence = score/group.length;
            if (confidence < .42 || !char) {
                this.quality *= .45;
                // Keine Teilkennung aus unvollstaendigen Buchstaben bestaetigen.
                this.word += '�';
                continue;
            }
            this.quality = this.quality ? .68*this.quality + 32*confidence : 100*confidence;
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
        if (pause >= 4.8*this.dot) this.endWord();
        if (pause >= Math.max(1200,10*this.dot)) this.separator = '\n';
        if (pause >= Math.max(2000,12*this.dot)) {
            this.quality = 0;
            this.history.length = 0;
            this.lastEnd = null;
        }
    }
}
