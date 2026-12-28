// Zwei fiktive Schiffe fuer die Betriebsart Testsignal. Es werden nur
// lokale I/Q-Puffer erzeugt. Auch der Test durchlaeuft den ganzen Decoder.
export function demoPacket(channel, step, info = false) {
    const data = new Uint8Array(info ? 53 : 21);
    function put(start, width, value) {
        for (let i=0; i<width; i++) data[(start+i)>>3] |= ((value >>> (width-1-i))&1) << (7-((start+i)&7));
    }
    function write(start, value) {
        for (let i=0; i<value.length; i++) put(start+i*6,6,value.charCodeAt(i)&63);
    }
    put(0,6,info ? 5 : 1);
    put(8,30,999000000+channel);
    const north = channel === 1;
    if (info) {
        write(70,north ? 'TEST1' : 'TEST2');
        write(112,north ? 'DEMO RHEIN' : 'DEMO BASEL');
        put(232,8,north ? 70 : 60);
        put(240,9,65);
        put(249,9,20);
        put(258,6,5);
        put(264,6,6);
        put(294,8,21);
        write(302,north ? 'BREISACH' : 'BASEL');
    } else {
        // Kurzer Ausschnitt des Grand Canal d'Alsace (IGN BD CARTHAGE).
        // Auf der Strecke pendeln, damit der Test auch nach Stunden im
        // Kartenausschnitt bleibt und keine Positionsspruenge entstehen.
        const t = (step + (north ? 0 : 760)) % 1520;
        const d = Math.min(t,1520-t)/760;
        const course = t < 760 ? 25 : 205;
        put(50,10,north ? 90 : 80);
        put(61,28,Math.round((7.55296+d*.00902)*600000));
        put(89,27,Math.round((47.87995+d*.01333)*600000));
        put(116,12,course*10);
        put(128,9,course);
    }
    return data;
}

export function demoBurst(data,offsetHz,corrupt=false) {
    const bits = Array.from({length:24},(_,i)=>i&1);
    const flag = [0,1,1,1,1,1,1,0];
    bits.push(...flag);
    let crc = 65535, ones = 0;
    function write(byte) {
        for (let i=0; i<8; i++) {
            const b = (byte>>i)&1;
            bits.push(b);
            ones = b ? ones+1 : 0;
            if (ones === 5) { bits.push(0); ones = 0; }
        }
    }
    for (const byte of data) {
        crc ^= byte;
        for (let i=0; i<8; i++) crc = crc&1 ? (crc>>>1)^0x8408 : crc>>>1;
        write(byte);
    }
    write(~crc ^ Number(corrupt));
    write(~crc >> 8);
    bits.push(...flag,0,1,0,1,0,1,0,1);
    let sign = 1;
    const levels = bits.map(bit=>sign *= bit ? 1 : -1);
    // Gaussfilter BT=0,4 mit 10 Stuetzstellen pro Symbol.
    const sigma = Math.sqrt(Math.log(2))*10/(2*Math.PI*.4);
    const taps = Array.from({length:31},(_,i)=>Math.exp(-.5*((i-15)/sigma)**2));
    const sum = taps.reduce((a,b)=>a+b,0);
    const I = new Float32Array(bits.length*250), Q = new Float32Array(I.length);
    let angle = 0;
    for (let i=0; i<I.length; i+=25) {
        let v = 0;
        for (let j=0; j<taps.length; j++) v += taps[j]*(levels[Math.floor((i/25+j-15)/10)] || 0);
        const delta = 2*Math.PI*(offsetHz + 2400*v/sum)/2400000;
        for (let k=i; k<i+25; k++) {
            I[k] = .34*Math.cos(angle);
            Q[k] = .34*Math.sin(angle);
            angle += delta;
        }
    }
    return {I,Q};
}

export class AisDemo {
    cursor = 0;
    step = 0;
    read(I,Q) {
        let p = 0;
        while (p<I.length) {
            if (!this.cursor) {
                this.bursts = [1,2].map(ch=>demoBurst(demoPacket(ch,this.step,this.step%12===1),ch===1 ? -24750 : 24600));
                this.step++;
            }
            const n = Math.min(I.length-p,1200000-this.cursor);
            for (const burst of this.bursts) {
                const end = Math.min(n,burst.I.length-this.cursor);
                for (let k=0; k<end; k++) {
                    I[p+k] += burst.I[this.cursor+k];
                    Q[p+k] += burst.Q[this.cursor+k];
                }
            }
            p += n;
            this.cursor = (this.cursor+n)%1200000;
        }
    }
}
