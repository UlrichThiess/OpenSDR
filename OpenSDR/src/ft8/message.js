const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits = '0123456789';
const alpha = ' ' + digits + letters;
const callChars = alpha + '/';
const tokens = 2063592;
const endings = ['', 'RRR', 'RR73', '73'];

function unpack(value, fields) {
    let text = '';
    for (let i = fields.length - 1; i >= 0; i--) {
        const base = BigInt(fields[i].length);
        text = fields[i][Number(value % base)] + text;
        value /= base;
    }
    return value ? '' : text.trim();
}

// Kurze Rufzeichenverweise nur bei eindeutiger Zuordnung in diesem
// Empfang aufloesen. Kollisionen und unbekannte Zeichen bleiben sichtbar.
export class Ft8Calls {
    constructor() {
        this.calls = new Map();
    }
    remember(call) {
        let n = 0n;
        for (const char of call.padEnd(11)) n = 38n * n + BigInt(callChars.indexOf(char));
        const hash = BigInt.asUintN(64, n * 47055833459n);
        if (this.calls.size >= 12288) this.calls.clear();
        for (const length of [10,12,22]) {
            const key = length + '/' + (hash >> BigInt(64-length));
            const old = this.calls.get(key);
            this.calls.set(key, old === undefined || old === call ? call : null);
        }
        return call;
    }
    lookup(length, index) {
        return '<' + (this.calls.get(length + '/' + index) || '...') + '>';
    }
    read(n, suffix = '') {
        if (n < 3) return ['DE','QRZ','CQ'][n];
        if (n < 1003) return 'CQ ' + String(n-3).padStart(3,'0');
        if (n < 532444) return ('CQ ' + unpack(BigInt(n-1003), Array(4).fill(' '+letters))).trim();
        if (n < tokens) return '';
        n -= tokens;
        if (n < 4194304) return this.lookup(22,n);
        const tail = ' ' + letters;
        const call = unpack(BigInt(n-4194304), [alpha, digits+letters, digits, tail, tail, tail])
            .replace(/^3D0/, '3DA0').replace(/^Q(?=[A-Z])/, '3X');
        return call.length >= 3 && !call.includes(' ') ? this.remember(call + suffix) : '';
    }
}

const signed = n => (n < 0 ? '-' : '+') + String(Math.abs(n)).padStart(2,'0');
function exchange(grid, reply) {
    if (grid < 32400) return (reply ? 'R ' : '') +
        unpack(BigInt(grid), [letters.slice(0,18),letters.slice(0,18),digits,digits]);
    const code = grid - 32400;
    if (code >= 1 && code <= 4) return endings[code-1];
    if (code < 5 || code > 120) return null;
    const db = code - 35;
    return (reply ? 'R' : '') + signed(db > 50 ? db-101 : db);
}

export function unpackFt8(bits, calls = new Ft8Calls()) {
    const field = (start,count) => {
        let value = 0;
        for (let i = start; i < start+count; i++) value = value*2 + bits[i];
        return value;
    };
    const large = (start,count) => BigInt('0b'+bits.subarray(start,start+count).join(''));
    const type = field(74,3);
    if (type === 1 || type === 2) {
        const suffix = type === 1 ? '/R' : '/P';
        const to = calls.read(field(0,28), bits[28] ? suffix : '');
        const from = calls.read(field(29,28), bits[57] ? suffix : '');
        const report = exchange(field(59,15), bits[58]);
        if (to && from && report !== null) return [to,from,report].filter(Boolean).join(' ');
    }
    if (type === 4) {
        const call = unpack(large(12,58),Array(11).fill(callChars));
        if (call.length < 3 || call.includes(' ')) return;
        calls.remember(call);
        if (bits[73]) return 'CQ ' + call;
        const other = calls.lookup(12,field(0,12));
        return [(bits[70] ? call : other),(bits[70] ? other : call),endings[field(71,2)]].filter(Boolean).join(' ');
    }
    if (type === 0) {
        const subtype = field(71,3);
        if (!subtype) return unpack(large(0,71),Array(13).fill(alpha+'+-./?'));
        if (subtype === 5) return large(0,71).toString(16).padStart(18,'0').toUpperCase();
        if (subtype === 1) {
            const a = calls.read(field(0,28)), b = calls.read(field(28,28));
            if (a && b) return a+' RR73; '+b+' '+calls.lookup(10,field(56,10))+' '+signed(2*field(66,5)-30);
        }
    }
}

// Ausschliesslich die Rufzeichenfelder des jeweiligen Nachrichtentyps
// markieren. Freitext, Telemetrie und CQ-Zusaetze sind keine Rufzeichen.
export function messageFields(text, bits) {
    const type = bits[74]*4 + bits[75]*2 + bits[76];
    const fields = text.split(' ');
    const call = token => {
        if (!token || ['DE','CQ','QRZ','<...>'].includes(token)) return '';
        return token.replace(/^<|>$/g,'');
    };
    if (type === 1 || type === 2) {
        const to = fields[0];
        // Ein gerichteter CQ-Ruf hat ein zusaetzliches Wort vor dem Absender.
        const directed = to === 'CQ' && /^(?:[A-Z]{1,4}|[0-9]{3})$/.test(fields[1]);
        const sender = call(fields[directed ? 2 : 1]);
        const grid = fields.at(-1);
        const located = sender && fields.length > (directed ? 3 : 2) &&
            grid !== 'RR73' && /^[A-R]{2}[0-9]{2}$/.test(grid);
        return { calls:[call(to),sender].filter(Boolean), ...(located && {sender,grid}) };
    }
    if (type === 4) return { calls:fields.slice(0,2).map(call).filter(Boolean) };
    if (!type && bits[73] && !bits[72] && !bits[71]) {
        // DXpedition: Beide Adressaten sprechen mit der Expedition,
        // niemals miteinander, auch wenn deren Rufzeichen unbekannt ist.
        const recipients = [fields[0],fields[2]].map(call).filter(Boolean);
        const sender = call(fields[3]);
        return {
            calls: [...recipients,sender].filter(Boolean),
            contacts: sender ? recipients.map(to => [to,sender]) : []
        };
    }
    return { calls:[] };
}
