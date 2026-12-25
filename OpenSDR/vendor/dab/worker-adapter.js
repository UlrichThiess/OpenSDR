// OpenSDR integration, Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// Dieser Adapter wird hinter den unveraenderten OFFgrid-Decoder gesetzt.
// Datendienste besitzen eigene Interleaver und laufen unabhaengig vom Audio-SId.
let dabTimings = null, dabMeasurement, dabStarted = 0, dabBlockMs = 0;
const originalDabFigs = DabRx.prototype.figs;
DabRx.prototype.figs = function (bytes) {
    originalDabFigs.call(this, bytes);
    (this.tpegSignalling ||= new DabTpegSignalling()).receive(bytes);
};
const originalDabForget = DabRx.prototype.forget;
DabRx.prototype.forget = function () {
    originalDabForget.call(this);
    this.tpegStates = new Map(); this.tpegSignalling = new DabTpegSignalling(); this.tpegMessages = [];
};
const originalDabStep = DabRx.prototype.step;
DabRx.prototype.step = function () {
    const result = originalDabStep.call(this);
    if (!this.locked) for (const channel of this.tpegStates?.values() || []) {
        channel.il.fill(null); channel.ilCount = 0; channel.packet.reset();
    }
    return result;
};
DabRx.prototype.tpegPrepare = function () {
    this.tpegStates ||= new Map(); this.tpegMessages ||= [];
    const descriptions = this.tpegSignalling?.channels() || [], wanted = new Map();
    for (const description of descriptions) {
        if (description.ca || ![0, 1].includes(description.fec)) continue;
        const sc = this.subch.get(description.sub);
        if (!sc || !sc.eep || sc.start + sc.size > 864 || sc.size <= 0 || ![0, 1].includes(sc.eep.opt)) continue;
        if (!wanted.has(description.sub)) wanted.set(description.sub, []);
        wanted.get(description.sub).push(description);
    }
    for (const sub of this.tpegStates.keys()) if (!wanted.has(sub)) this.tpegStates.delete(sub);
    for (const [sub, services] of wanted) {
        const key = JSON.stringify([this.subch.get(sub), services]);
        if (this.tpegStates.get(sub)?.key === key) continue;
        const state = this.dataChannel(sub);
        if (!state || !Number.isInteger(state.kbps) || state.kbps <= 0) continue;
        state.key = key;
        state.streams = services.map(description => {
            const decoder = new TpegDecoder();
            return { description, decoder, groups: new DabPacketGroups(description.address, bytes => {
                for (const message of decoder.receive(bytes)) {
                    this.tpegMessages.push({ ...message, dabService: description.sid, dabComponent: description.scids });
                    if (this.tpegMessages.length > 4096) this.tpegMessages.shift();
                }
            }) };
        });
        state.packet = new DabPacketChannel(services[0].fec === 1,
            packet => { for (const stream of state.streams) stream.groups.packet(packet); },
            () => { for (const stream of state.streams) stream.groups.reset(); });
        this.tpegStates.set(sub, state);
    }
};
DabRx.prototype.tpegDecode = function (soft, pre) {
    for (const channel of this.tpegStates?.values() || []) {
        // Derselbe verlorene CIF wie im Audiopfad setzt auch die Paketfolge zurueck.
        if (pre || !channel.ilCount) channel.packet.reset();
        const result = this.audio(soft, channel, pre);
        for (const bytes of result?.data || []) channel.packet.receive(bytes);
    }
};
DabRx.prototype.tpegSnapshot = function () {
    const channels = this.tpegSignalling?.channels() || [];
    const decoders = [...(this.tpegStates?.values() || [])].flatMap(ch => ch.streams.map(s => s.decoder));
    const first = channels[0];
    return { ensemble: this.eid ?? null, detected: channels.length > 0, searching: !this.ficLight,
        service: first ? { ecc: first.ecc, country: first.country } : null,
        encrypted: channels.some(c => c.ca) || decoders.some(d => d.encrypted),
        unsupported: channels.some(c => c.fec > 1) || decoders.some(d => d.unsupported.size),
        supported: decoders.some(d => [...d.services.values()].some(s => [...s.components.values()].some(c => c.aid === 5 && !c.encrypted))),
        errors: decoders.reduce((n, d) => n + d.errors, 0),
        frames: decoders.reduce((n, d) => n + d.frames, 0), messages: (this.tpegMessages || []).splice(0) };
};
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
// Teilzeiten nur waehrend einer angeforderten Messung erfassen.
function timeDabMethod(prototype, method, label) {
    const original = prototype[method];
    prototype[method] = function (...args) {
        if (!dabTimings) return original.apply(this, args);
        const start = performance.now();
        try { return original.apply(this, args); }
        finally { dabTimings[label] += performance.now() - start; }
    };
}
timeDabMethod(DabPad.prototype, 'dlSubfield', 'DLS Worker');
timeDabMethod(DabRx.prototype, 'tpegPrepare', 'TPEG Kanalsuche Worker');
timeDabMethod(DabRx.prototype, 'tpegDecode', 'TPEG Kanaldecoder Worker');
timeDabMethod(DabRx.prototype, 'tpegSnapshot', 'TPEG Meldungen Worker');
timeDabMethod(DabRx.prototype, 'push', 'DAB OFDM + Kanaldecoder Worker');
let dabPassband, dabPassbandGeneration;
const decodeMessage = self.onmessage;
const sendMessage = self.postMessage.bind(self);
let generation = 0, lastDls = null, lastDlsRevision = -1;
self.postMessage = (data, transfers = []) => {
    if (data.quality) data = { ...data, tpeg: dabRx.tpegSnapshot(), blockDurationMs: dabBlockMs,
        decoderDiagnostics: { dlsCrcErrors: dabRx?.sel?.pad?.dls?.crcErrors || 0 } };
    const dls = data.sel && dabRx?.sel?.pad?.dls;
    if (dls && (dls !== lastDls || dls.revision !== lastDlsRevision)) {
        data = { ...data, dls: { sid: data.sel.sid, ...dls.snapshot() } };
        lastDls = dls; lastDlsRevision = dls.revision;
    }
    if (data.quality && dabTimings) {
        dabTimings['DAB Codec + Nachbereitung Worker'] = Math.max(0, data.workMs - dabTimings['DAB OFDM + Kanaldecoder Worker']);
        dabTimings['DAB Verarbeitung Worker'] = performance.now() - dabStarted;
        data = { ...data, measurement: dabMeasurement, timings: { ...dabTimings } };
    }
    sendMessage({ ...data, generation }, transfers);
};
let demo = null, demoPosition = 0, demoPhase = 0;
self.onmessage = async ({ data }) => {
    generation = data.generation ?? generation;
    dabBlockMs = data.re ? data.re.length / 2048000 * 1000 : 0;
    dabMeasurement = data.re && Number.isSafeInteger(data.measurement) ? data.measurement : undefined;
    dabTimings = dabMeasurement === undefined ? null : {
        'DLS Worker': 0, 'TPEG Kanalsuche Worker': 0, 'TPEG Kanaldecoder Worker': 0, 'TPEG Meldungen Worker': 0,
        'DAB OFDM + Kanaldecoder Worker': 0
    };
    dabStarted = dabTimings ? performance.now() : 0;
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
            if (data.re && data.bandwidthHz) {
                dabPassband ??= new DigitalPassband();
                dabPassband.set(2048000, data.bandwidthHz);
                if (dabPassbandGeneration !== data.generation) dabPassband.reset();
                dabPassbandGeneration = data.generation;
                dabPassband.process(data.re, data.im);
            }
            await decodeMessage({ data });
        }
    } catch (error) {
        self.postMessage({ error: String(error.message || error), fatal: true });
    } finally { dabTimings = null; dabMeasurement = undefined; }
};
