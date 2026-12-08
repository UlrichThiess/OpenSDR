// OpenSDR integration, Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// Dieser Adapter wird hinter den unveraenderten OFFgrid-Decoder gesetzt.
// Datendienste besitzen eigene Interleaver und laufen unabhaengig vom Audio-SId.
const originalDabFigs = DabRx.prototype.figs;
DabRx.prototype.figs = function (bytes) {
    originalDabFigs.call(this, bytes);
    (this.tpegSignalling ||= new DabTpegSignalling()).receive(bytes);
};
const originalDabForget = DabRx.prototype.forget;
DabRx.prototype.forget = function () {
    originalDabForget.call(this);
    this.tpegStates = new Map(); this.tpegSignalling = new DabTpegSignalling(); this.tpegMessages = [];
    this.tpegDiagnosticAt = null; this.tpegDiagnosticStarted = null;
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
DabRx.prototype.tpegDiagnostic = function (now) {
    this.tpegDiagnosticStarted ??= now;
    const signal = this.tpegSignalling;
    const candidates = [];
    for (const [key, apps] of signal?.apps || []) {
        if (!apps.includes(4)) continue;
        const [sid, scids] = key.split(':').map(Number), comps = signal.services.get(sid) || [], link = signal.links.get(key);
        const comp = link == null ? (scids === 0 ? comps.find(c => c.primary) : null) : comps.find(c => c.scid === link);
        const pc = comp && signal.components.get(comp.scid), sc = pc && this.subch.get(pc.sub), fec = pc && signal.fec.get(pc.sub);
        const state = !comp ? 'component-unmapped' : !pc ? 'packet-info-missing' : pc.type !== 5 ? 'not-tdc'
            : !pc.groups ? 'no-data-groups' : comp.ca ? 'encrypted' : fec === undefined ? 'fec-missing' : fec > 1 ? 'fec-unsupported'
            : !sc ? 'subchannel-missing' : !this.tpegStates?.has(pc.sub) ? 'protection-unsupported' : 'receiving';
        candidates.push({ sid, scids, scid: comp?.scid, component: pc, subchannel: sc, fec, state });
    }
    return { schema: 1, build: 'tpeg-diagnostics-1', capturedAt: now, startedAt: this.tpegDiagnosticStarted,
        ensemble: { id: this.eid ?? this.ens?.id ?? null, name: this.ens?.label || '' },
        signal: { locked: !!this.locked, frames: this.frames || 0, fibsOk: this.fibsOk || 0, fibs: this.fibs || 0,
            snr: Number.isFinite(this.snrDb) ? this.snrDb : null, gaps: this.gaps || 0, lost: this.lostCount || 0, lostWhy: this.lostWhy || null },
        signalling: signal?.diagnostic() || null, candidates,
        channels: [...(this.tpegStates || [])].map(([sub, channel]) => ({ sub, kbps: channel.kbps, interleaver: channel.ilCount,
            packet: channel.packet.diagnostic(), streams: channel.streams.map(stream => ({ service: stream.description,
                groups: { ...stream.groups.stats, lastGroup: stream.groups.lastGroup }, decoder: stream.decoder.diagnostic() })) })) };
};
DabRx.prototype.tpegSnapshot = function (now = Date.now()) {
    const channels = this.tpegSignalling?.channels() || [];
    const decoders = [...(this.tpegStates?.values() || [])].flatMap(ch => ch.streams.map(s => s.decoder));
    const first = channels[0];
    const result = { ensemble: this.eid ?? null, detected: channels.length > 0, searching: !this.ficLight,
        service: first ? { ecc: first.ecc, country: first.country } : null,
        encrypted: channels.some(c => c.ca) || decoders.some(d => d.encrypted),
        unsupported: channels.some(c => c.fec > 1) || decoders.some(d => d.unsupported.size),
        supported: decoders.some(d => [...d.services.values()].some(s => [...s.components.values()].some(c => c.aid === 5 && !c.encrypted))),
        frames: decoders.reduce((n, d) => n + d.frames, 0), messages: (this.tpegMessages || []).splice(0) };
    // Ausfuehrliche Rohdaten hoechstens einmal pro Sekunde uebertragen.
    // Empfang und normale Verkehrsmeldungen behalten ihre bisherige Taktung.
    if (this.tpegDiagnosticAt == null || now - this.tpegDiagnosticAt >= 1000 || now < this.tpegDiagnosticAt) {
        this.tpegDiagnosticAt = now; result.diagnostic = this.tpegDiagnostic(now);
    }
    return result;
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
const decodeMessage = self.onmessage;
const sendMessage = self.postMessage.bind(self);
let generation = 0, lastDls = null, lastDlsRevision = -1;
self.postMessage = (data, transfers = []) => {
    if (data.quality) data = { ...data, tpeg: dabRx.tpegSnapshot() };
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
