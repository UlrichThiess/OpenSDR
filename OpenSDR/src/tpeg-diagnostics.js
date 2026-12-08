// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { translate, locale } from './i18n.js';
import { APP_VERSION } from './version.js';
import { copyText } from './clipboard.js';

const hexId = value => value == null ? '?' : `0x${value.toString(16).toUpperCase()}`;
const t = (key, ...args) => translate(key, args);
const candidateState = state => ({
    'component-unmapped': t('Dienstkomponente noch nicht zugeordnet'),
    'packet-info-missing': t('Paketinformationen fehlen (FIG 0/3)'),
    'not-tdc': t('Datentyp ist nicht TDC (DSCTy 5)'),
    'no-data-groups': t('Datengruppen sind nicht signalisiert'),
    encrypted: t('Dienst ist verschlüsselt'),
    'fec-missing': t('FEC-Signalisierung fehlt (FIG 0/14)'),
    'fec-unsupported': t('FEC-Verfahren wird nicht unterstützt'),
    'subchannel-missing': t('Subkanalbeschreibung fehlt (FIG 0/1)'),
    'protection-unsupported': t('Subkanal oder Fehlerschutz wird nicht unterstützt'),
    receiving: t('Paketempfang aktiv')
}[state] || state);

export function formatTpegDiagnostic(report) {
    const { context: c, diagnostic: d } = report, lines = [`OpenSDR ${APP_VERSION} · ${t('TPEG-Diagnose 1')}`];
    lines.push(`${c.channel || '—'} · ${(c.hz / 1e6).toFixed(3)} MHz · ${c.source || '—'}`);
    lines.push(c.playing ? t('Empfang aktiv') : t('Empfang gestoppt.'));
    if (report.error) lines.push(`${t('Letzter Fehler')}: ${report.error}`);
    if (!d) {
        lines.push(report.quality ? t('Der DAB-Worker liefert noch keine Diagnose.') : t('Warte auf IQ-Daten vom Empfänger.'));
        if (report.quality) lines.push(`FIC: ${report.quality.fibsOk || 0}/${report.quality.fibs || 0}`);
        return lines.join('\n');
    }
    const s = d.signalling, q = d.signal;
    lines.push(`${t('Stand')}: ${new Date(d.capturedAt).toLocaleTimeString(locale)} · ${d.build}`);
    lines.push(`Ensemble: ${d.ensemble.name || '—'} (${hexId(d.ensemble.id)})`);
    lines.push(`DAB: ${q.locked ? t('synchronisiert') : t('nicht synchronisiert')} · SNR ${q.snr == null ? '?' : q.snr.toFixed(1)} dB`);
    lines.push(t('FIC: {0}/{1} gültig · FIG-Parserfehler: {2}', q.fibsOk, q.fibs, s?.errors || 0));
    lines.push(t('Signalverluste: {0} · CIF-Lücken: {1}', q.lost, q.gaps));
    if (q.lostWhy) lines.push(`DAB: ${q.lostWhy}`);
    lines.push(`FIG: ${[2, 3, 8, 9, 13, 14].map(ext => `0/${ext}=${s?.figCounts[ext] || 0}`).join(' · ')}`);
    if (s?.lastError) lines.push(`${t('Letzter Fehler')}: ${s.lastError}`);
    lines.push('', t('Empfangene Datendienste'));
    if (!s?.components.length) lines.push(t('Noch keine Paketkomponenten signalisiert.'));
    for (const pc of s?.components || []) {
        const services = s.services.filter(service => service.components.some(comp => comp.scid === pc.scid)).map(service => hexId(service.sid));
        lines.push(`SId=${services.join(',') || '?'} · SCId=${pc.scid} · DSCTy=${pc.type} · DG=${Number(pc.groups)} · SubCh=${pc.sub} · Addr=${pc.address} · FEC=${new Map(s.fec).get(pc.sub) ?? '?'}`);
    }
    for (const app of s?.apps || []) {
        const [sid, scids] = app.key.split(':').map(Number);
        lines.push(`SId=${hexId(sid)} · SCIdS=${scids} · UATy=${app.types.map(type => `${type}${type === 4 ? ' (TPEG)' : ''}`).join(',') || '—'}`);
    }
    lines.push('', t('TPEG-Zuordnung'));
    if (!d.candidates.length) lines.push(t('Bisher keine TPEG-Anwendung (UATy 4) signalisiert.'));
    for (const candidate of d.candidates) lines.push(`${hexId(candidate.sid)}/${candidate.scids}: ${candidateState(candidate.state)}`);
    for (const channel of d.channels) {
        const p = channel.packet;
        lines.push('', `SubCh=${channel.sub} · ${channel.kbps} kbit/s · Interleaver=${channel.interleaver}`);
        lines.push(t('MSC: {0} Bytes · Pakete: {1} · FEC-Blöcke: {2}', p.bytes, p.packets, p.fecBlocks));
        lines.push(t('RS: {0} Bytes korrigiert · {1} Blöcke fehlerhaft · {2} Bytes ohne FEC-Synchronisation', p.corrected, p.failed, p.discarded));
        for (const stream of channel.streams) {
            const g = stream.groups, dec = stream.decoder;
            lines.push(`SId=${hexId(stream.service.sid)} · Addr=${stream.service.address}`);
            lines.push(t('Passende Pakete: {0} · Paket-CRC-Fehler im Subkanal: {1} · Sequenzlücken: {2}', g.matched, g.packetCrcErrors, g.continuityErrors));
            lines.push(t('Datengruppen: {0} vollständig, {1} weitergeleitet · CRC-Fehler: {2} · Headerfehler: {3}', g.complete, g.delivered, g.groupCrcErrors, g.headerErrors));
            lines.push(t('TPEG: {0} Frames · SNI: {1} · TEC-Meldungen: {2} · Fehler: {3}', dec.frames, dec.sniTables, dec.decoded, dec.errors));
            if (dec.encrypted) lines.push(t('Dienst ist verschlüsselt'));
            if (dec.unsupported.length) lines.push(`${t('Nicht unterstützt')}: ${dec.unsupported.join(', ')}`);
            for (const service of dec.services) for (const comp of service.components) lines.push(`SNI ${service.sid} ${service.name} · SCID=${comp.scid} · COID=${comp.coid} · AID=${comp.aid}${comp.encrypted ? ' · CA' : ''}`);
            if (Object.keys(dec.unknownComponents).length) lines.push(`SCID ohne SNI: ${JSON.stringify(dec.unknownComponents)}`);
            if (dec.lastError) lines.push(`${t('Letzter Fehler')}: ${dec.lastError.stage} ${dec.lastError.detail}`);
            if (g.lastGroup) lines.push(`${t('Letzte Datengruppe (Hex)')}: ${g.lastGroup.hex}`);
        }
    }
    lines.push('', t('Verkehrsliste: {0} aktiv · {1} aufgehoben/abgelaufen', c.active || 0, c.retired || 0));
    return lines.join('\n');
}

export function initTpegDiagnostics({ root, output, button, feedback }, { getContext, copy = copyText } = {}) {
    let enabled = false, report = null, quality = null, error = null;
    function current() {
        const context = getContext();
        return { ...(report || { context, diagnostic: null }), context: { ...(report?.context || context), playing: context.playing }, quality, error };
    }
    function refresh() {
        if (!enabled) return;
        const text = formatTpegDiagnostic(current());
        if (output.textContent !== text) output.textContent = text;
    }
    button.addEventListener('click', async () => {
        const snapshot = current();
        button.disabled = true;
        try {
            await copy(formatTpegDiagnostic(snapshot) + '\n\nJSON:\n' + JSON.stringify(snapshot, null, 2));
            feedback.textContent = t('in die Zwischenablage kopiert');
        } catch { feedback.textContent = t('Der Text konnte nicht kopiert werden.'); }
        finally { button.disabled = false; }
    });
    return {
        setMode(value) {
            if (enabled !== value) { report = null; quality = null; error = null; feedback.textContent = ''; }
            enabled = value; root.hidden = !value; refresh();
        },
        receive(data) {
            if (!enabled) return;
            if (data.quality) quality = data.quality;
            if (report && !data.reset && !data.error && !data.tpeg?.diagnostic) return;
            const context = getContext();
            if (data.reset && (context.playing || report?.context.hz !== context.hz || report?.context.source !== context.source)) {
                report = null; quality = null; error = null; feedback.textContent = '';
            }
            if (data.error) error = String(data.error);
            if (data.tpeg?.diagnostic) { report = { context, diagnostic: data.tpeg.diagnostic }; error = null; }
            if (data.reset || data.error || data.tpeg?.diagnostic || !report) refresh();
        },
        refresh
    };
}
