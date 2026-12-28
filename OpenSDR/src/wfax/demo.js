// Kurzes Graustufen-Testbild mit eigenem Vorlauf und Endsignal.
// Der Empfaenger erhaelt wie beim Funkempfang nur die I/Q-Daten.
export class WfaxDemo {
    time = 0;
    phase = 0;
    read(I,Q,rate) {
        for (let i=0; i<I.length; i++) {
            const t = this.time;
            this.time += 1/rate;
            if (this.time>=26) this.time -= 26;
            if (t>=25) continue;
            const x = t*2%1, y = Math.floor(t*2)-14;
            let value;
            if (t<2) value = Number(t*300%1<.5);
            else if (t<6.5) value = Number(x<.025 || x>.975);
            else if (t<7) value = 1;
            else if (t<23) value = y<16 ? Math.floor(x*8)/7 : y<24 ? 1-x : (Math.floor(x*32)+y)%2;
            else value = Number(t*450%1<.5);
            this.phase = (this.phase+2*Math.PI*(1475+value*850)/rate)%(2*Math.PI);
            I[i] = .35*Math.cos(this.phase);
            Q[i] = .35*Math.sin(this.phase);
        }
    }
}
