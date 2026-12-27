import { kt } from './kiwi-i18n.js';
import { locale } from './i18n.js';

const windowMs = 3000;
const sumBytes = packets => packets.reduce((total, packet) => total + packet.bytes, 0);

// Einmal pro Sekunde die vorhandene Diagnose auswerten. Bit/ms entspricht kbit/s.
export function kiwiThroughput({ trace, noWaterfall, spectrumStatus, rateChanged = -Infinity, overloadUntil = -Infinity }) {
    const now = trace.time();
    const sound = trace.events.filter(e => e.type === 'SND' && e.bytes > 10);
    if (!sound.length) return null;
    const last = sound.at(-1), age = now - last.ms;
    const duration = Math.min(windowMs, now - sound[0].ms);
    const recent = event => event.ms > now - duration;
    const audio = sound.filter(recent);
    const rate = packets => duration > 0 ? 8 * sumBytes(packets) / duration : 0;
    const audioRate = rate(audio);
    // Beim Umschalten koennen PCM und ADPCM im selben Messfenster liegen.
    const blocks = audio.length ? audio : [last];
    const samples = blocks.reduce((sum, e) => sum + (e.bytes - 10) * (e.compressed ? 2 : .5), 0);
    const audioNeed = trace.audio.inputHz * .008 * sumBytes(blocks) / samples;
    // Die Bildrate variiert je nach Kiwi. Auch nach dem Abstimmen verworfene Zeilen belegen Bandbreite.
    const frames = noWaterfall ? [] : trace.events.filter(e => e.bytes && (e.type === 'W/F' || (e.type === 'ignored' && e.stream === 'W/F')));
    const waterfallRate = rate(frames.filter(recent));
    const newest = frames.at(-1)?.ms;
    const baseline = frames.filter(e => e.ms >= Math.max(rateChanged, newest - 20000));
    const span = newest - baseline[0]?.ms;
    const waterfallNeed = span >= 1000 ? 8 * sumBytes(baseline.slice(1)) / span : waterfallRate;
    const measured = audioRate + waterfallRate, needed = audioNeed + waterfallNeed;
    const gaps = audio.filter(e => e.sequenceGap).length;
    const resets = audio.filter(e => e.reason && e.reason !== 'Audio-Pufferstarts');
    const longest = Math.max(age, ...audio.map(e => e.intervalMs));
    // Ein komprimiertes Paket kann bereits mehr als 150 ms Ton enthalten.
    const expected = Math.max(...blocks.map(e => e.compressed ? (e.bytes - 10) * 2000 / trace.audio.inputHz : 0));
    const pauseLimit = Math.max(150, expected * 1.5);
    const levels = audio.map(e => e.aheadMs).filter(Number.isFinite);
    const minBuffer = levels.length ? Math.min(...levels) : null;
    const missing = !noWaterfall && (spectrumStatus || now - (newest ?? sound[0].ms) > 2000);
    // Ein schneller Wasserfall darf einen abgerissenen Audiostrom nicht verdecken.
    let status = 'stable';
    if (age >= 500 || resets.some(e => e.reason === 'Audio-Puffer leer')) status = 'dropouts';
    else if (duration < 1000) status = 'measuring';
    else if (audioRate < .8 * audioNeed) status = 'dropouts';
    else if (gaps || resets.length || longest >= pauseLimit || missing || audioRate < .95 * audioNeed || measured < .95 * needed) status = 'uneven';
    return { status, measured, needed, audioRate, audioNeed, waterfallRate, waterfallNeed,
        compressed: !!last.compressed, overload: now < overloadUntil, aheadMs: last.aheadMs,
        age, gaps, resets: resets.length, longest, minBuffer, missing: !!missing, noWaterfall };
}

const sampleRate = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const format = value => Number.isFinite(value) ? number.format(value) : '–';
const pair = (actual, required) => format(actual) + ' / ' + format(required);
const rate = (actual, required) => pair(actual, required) + ' kbit/s';

export function renderKiwiThroughput(element, client) {
    element.hidden = !client?.started || client.closed;
    if (element.hidden) return;
    const data = kiwiThroughput(client);
    if (!data) { element.hidden = true; return; }
    client.adaptWaterfall?.(data);
    const { audio } = client.trace;
    const status = kt(data.status);
    const value = rate(data.status === 'measuring' ? null : data.measured, data.needed);
    const percent = Math.min(100, Math.round(100 * data.measured / data.needed));
    element.dataset.status = data.status;
    element.dataset.overload = String(data.overload);
    element.querySelector('span').textContent = status;
    element.querySelector('output').textContent = format(data.status === 'measuring' ? null : data.measured) + ' kbit/s';
    element.style.setProperty('--rate-fill', percent + '%');
    element.setAttribute('aria-label', kt('dataRate'));
    element.setAttribute('aria-valuenow', String(percent));
    element.setAttribute('aria-valuetext', status + ' · ' + value + (data.overload ? ' · ' + kt('adcOverload') : ''));
    element.dataset.help = [
        kt('dataRate') + ' · ' + status + ' · ' + value,
        kt(data.overload ? 'adcOverload' : 'adcNormal'),
        kt('rateHelp'),
        'Audio · ' + rate(data.audioRate, data.audioNeed) + (data.compressed ? ' · ADPCM 4 bit · ' : ' · PCM 16 bit · ') + sampleRate.format(audio.inputHz) + ' Hz',
        kt('roundTrip') + ' · ' + format(client.latencyMs) + ' ms',
        kt('bufferNow') + ' · ' + format(data.aheadMs) + ' ms',
        data.noWaterfall ? kt('spectrumMissing') : kt('waterfallRate') + ' · ' + rate(data.waterfallRate, data.waterfallNeed),
        data.missing && client.spectrumStatus && kt(client.spectrumStatus),
        kt('audioDelay') + ' · ' + pair(data.age, data.longest) + ' ms',
        kt('bufferLevel') + ' · ' + pair(data.minBuffer, audio.targetMs) + ' ms',
        kt('gapsResets') + ' · ' + pair(data.gaps, data.resets)
    ].filter(Boolean).join('\n');
}
