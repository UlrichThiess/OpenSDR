// OpenSDR integration, Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// Dieser Adapter wird hinter den unveraenderten OFFgrid-Decoder gesetzt.
// DL+-Kommandos im PAD vor der Textanzeige auswerten. Der Originaldecoder
// verwirft diese Kommandos; seine Audio- und MOT-Verarbeitung bleibt erhalten.
DabPad.prototype.dlSubfield = function (start, bytes) {
    this.dls ||= new DlsDecoder(dabCrc16, (data, charset) => {
        if (charset === 15) return new TextDecoder('utf-8').decode(data);
        if (charset === 6) return new TextDecoder('utf-16be').decode(data);
        return Array.from(data, byte => String.fromCharCode(DAB_EBU_LATIN[byte])).join('');
    });
    const revision = this.dls.revision;
    this.dls.receive(start, bytes);
    if (revision !== this.dls.revision) { this.label = this.dls.label.trim(); this.changed = true; }
};
const decodeMessage = self.onmessage;
const sendMessage = self.postMessage.bind(self);
let generation = 0, lastDls = null, lastDlsRevision = -1;
self.postMessage = (data, transfers = []) => {
    const dls = data.sel && dabRx?.sel?.pad?.dls;
    if (dls && (dls !== lastDls || dls.revision !== lastDlsRevision)) {
        data = { ...data, dls: { sid: data.sel.sid, ...dls.snapshot() } };
        lastDls = dls; lastDlsRevision = dls.revision;
    }
    sendMessage({ ...data, generation }, transfers);
};
let demo = null, demoPosition = 0, demoPhase = 0;
self.onmessage = async ({ data }) => {
    generation = data.generation ?? generation;
    try {
        if (data.init) {
            await decodeMessage({ data: { faad: data.init.faadwasm } });
            await decodeMessage({ data: { mp2: data.init.mp2wasm } });
            if (!faadMod || !mp2Mod) throw new Error('DAB audio codecs unavailable');
            self.postMessage({ ready: true });
        } else if (data.demoInit) {
            const bytes = key => Uint8Array.from(atob(data.demoInit[key]), c => c.charCodeAt(0));
            demo = dabDemoSignal({ DAB_Tu, DAB_Tg, DAB_Tn, DAB_K, DAB_FR, DAB_PRS, DAB_PERM, DAB_BIN, DAB_FFT, DAB_OUT, DAB_PCODES, DAB_PIX, DAB_IMAP, DAB_UEP, DAB_UEP_PROF, dabPrbs, dabCrc16 }, bytes('dabdemoplus'), bytes('dabdemomp2'), bytes('dabdemospi'));
            self.postMessage({ ready: true });
        } else if (data.demoRead) {
            const { length, frequency } = data.demoRead;
            const I = new Float32Array(length), Q = new Float32Array(length);
            const delta = 2 * Math.PI * (178352000 - frequency) / 2048000;
            for (let i = 0; i < length; i++, demoPosition++) {
                const frame = demo.frame(Math.floor(demoPosition / DAB_FR) % demo.frames), k = demoPosition % DAB_FR;
                const c = Math.cos(demoPhase), s = Math.sin(demoPhase);
                const gain = Math.abs(frequency - 178352000) < 200000 ? .25 : 0;
                I[i] = gain * (frame.re[k] * c - frame.im[k] * s);
                Q[i] = gain * (frame.re[k] * s + frame.im[k] * c);
                demoPhase = (demoPhase + delta) % (2 * Math.PI);
            }
            self.postMessage({ I, Q, frequency }, [I.buffer, Q.buffer]);
        } else {
            await decodeMessage({ data });
        }
    } catch (error) {
        self.postMessage({ error: String(error.message || error), fatal: true });
    }
};
