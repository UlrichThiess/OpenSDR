// PTB, DCF77-Zeitcode: Die Sekunden 21 bis 58 beschreiben die Folgeminute.
// Die Empfangsuhr wird ausschliesslich aus den empfangenen Marken aufgebaut.
export const dcfFrequency = 77500;
export const dcfTone = 600;
export const dcfWidth = 100;

export function decodeMinute(bits) {
    if (bits.length !== 59 && !(bits.length === 60 && bits[19] === 1 && bits[59] === 0)) return null;
    if (bits.some(bit => bit !== 0 && bit !== 1) || bits[0] || !bits[20] || bits[17] === bits[18]) return null;
    for (const [low,high] of [[21,28],[29,35],[36,58]]) {
        let parity = 0;
        for (let i=low; i<=high; i++) parity ^= bits[i];
        if (parity) return null;
    }
    const field = (start,length) => {
        let value = 0;
        for (let i=0; i<length; i++) value |= bits[start+i] << i;
        return value;
    };
    const bcd = (start,length) => {
        const units = field(start,4), tens = field(start+4,length-4);
        return units > 9 || tens > 9 ? NaN : tens*10+units;
    };
    const minute = bcd(21,7), hour = bcd(29,6), day = bcd(36,6);
    const weekday = field(42,3), month = bcd(45,5), year = 2000+bcd(50,8);
    const local = Date.UTC(year,month-1,day,hour,minute);
    const date = new Date(local);
    if (!Number.isFinite(local) || hour > 23 || minute > 59 || month < 1 || month > 12 ||
        date.getUTCDate() !== day || (date.getUTCDay() || 7) !== weekday) return null;
    const summer = !!bits[17];
    return { local, utc:local-(summer ? 2 : 1)*3600000, summer, change:!!bits[16], leap:!!bits[19] };
}

// Der schmale CW-Empfang macht die Absenkung des Traegers als Tonpause
// messbar. 10-ms-Fenster enthalten exakt sechs Perioden bei 600 Hz.
export class Dcf77Decoder {
    constructor(rate, emit) {
        this.emit = emit;
        this.size = Math.round(rate/100);
        this.coeff = 2*Math.cos(2*Math.PI*dcfTone/rate);
        this.q1 = this.q2 = this.n = this.tick = this.high = this.stable = 0;
        this.bits = [];
        this.scores = [];
        this.quality = 0;
    }
    push(samples) {
        let {q1,q2,n} = this;
        for (let i=0; i<samples.length; i++) {
            const v = samples[i]+this.coeff*q1-q2;
            q2 = q1; q1 = v;
            if (++n === this.size) {
                this.level(2*Math.sqrt(Math.max(0,q1*q1+q2*q2-this.coeff*q1*q2))/n);
                n = q1 = q2 = 0;
            }
        }
        this.q1 = q1; this.q2 = q2; this.n = n;
    }
    lost() {
        this.bits.length = 0;
        this.scores.length = 0;
        this.quality = 0;
        this.last = this.start = this.clock = null;
        this.aligned = false;
        this.emit({status:'lost',quality:0});
    }
    level(amplitude) {
        const now = ++this.tick;
        // Den Bezugspegel nur am unabgesenkten Traeger nachfuehren.
        if (this.start == null) {
            this.high += (amplitude-this.high)*(amplitude > this.high ? .18 : .025);
            if (this.high > 1e-8 && amplitude < .55*this.high) {
                if (++this.stable >= 2) {
                    this.start = now-1;
                    this.stable = 0;
                    this.lowSum = this.lowCount = 0;
                }
            } else this.stable = 0;
        } else if (amplitude > .67*this.high) {
            if (++this.stable >= 2) {
                const start = this.start, width = now-1-start;
                this.start = null;
                this.stable = 0;
                if (width >= 6 && width <= 24 && width !== 15) this.pulse(start,width);
            }
        } else {
            this.stable = 0;
            // Resttraeger innerhalb der Marke messen, ohne die Flanken.
            this.lowSum += amplitude;
            this.lowCount++;
        }
        if ((this.start != null && now-this.start > 30) || (this.last != null && now-this.last > 230)) {
            this.lost();
            this.high = amplitude; this.stable = 0;
        } else if (this.clock && this.bits.length >= 59 && now-this.last === 110 && this.start == null) {
            this.emit({status:'locked',clock:this.clock,second:this.bits.length,bits:this.bits.join(''),quality:this.quality});
        }
    }
    measureQuality(offset,width) {
        // 10-ms-Schritte. Abweichungen ab 90 ms im Takt oder 50 ms
        // in der Dauer liegen ausserhalb der Erkennungstoleranz.
        const timing = 1 - Math.abs(offset)/9;
        const duration = 1 - Math.min(Math.abs(width-10),Math.abs(width-20))/5;
        // Bis 20 % Resttraeger volle Wertung, ab der Erkennungsschwelle keine.
        const rest = this.lowSum / (this.lowCount*this.high);
        const depth = Math.max(0,Math.min(1,(.55-rest)/.35));
        this.scores.push(100 * timing * duration * depth);
        if (this.scores.length > 8) this.scores.shift();
        this.quality = Math.round(this.scores.reduce((sum,v)=>sum+v,0)/this.scores.length);
    }
    pulse(start,width) {
        const interval = start-this.last;
        if (this.last != null && Math.abs(interval-200) <= 8) {
            // Nur eine verfruehte Minutenluecke bedeutet Markenausfall.
            if (this.aligned && this.bits.length < 59) {
                this.scores.length = 0;
                this.quality = 0;
            } else this.measureQuality(interval-200,width);
            const clock = decodeMinute(this.bits);
            this.invalid = !clock && this.aligned;
            this.clock = clock;
            this.aligned = true;
            this.bits.length = 0;
        } else if (this.last != null) {
            if (Math.abs(interval-100)>8 || this.bits.length >= 60) this.lost();
            else this.measureQuality(interval-100,width);
        }
        this.last = start;
        const bit = Number(width > 15);
        this.bits.push(bit);
        const status = this.clock ? 'locked' : this.invalid ? 'invalid' : this.aligned ? 'receiving' : 'waiting';
        this.emit({status,clock:this.clock,second:this.bits.length-1,aligned:this.aligned,
            width:width*10,bit,bits:this.bits.join(''),quality:this.quality});
        this.invalid = false;
    }
}
