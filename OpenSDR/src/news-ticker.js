// Eine gemeinsame Animation haelt Abstand und Geschwindigkeit aller Meldungen konstant.
export function initNewsTicker(element, enabled = true) {
    const viewport = element.querySelector('.news-ticker-viewport'), track = element.querySelector('.news-ticker-track');
    const entries = [], seen = new Set(), gap = 96, speed = 55;
    let animation = null, start = 0, end = 0, reduced = false;
    const position = () => animation ? start + (end - start) * (animation.effect.getComputedTiming().progress || 0) : start;
    const stop = () => { animation?.cancel(); animation = null; };
    const hide = () => { stop(); entries.length = 0; track.replaceChildren(); element.hidden = !enabled; };
    // RTTY ist ein fortlaufender Text. Wiederholte Zeilen gehoeren zur Sendung.
    const markSeen = entry => { if (!entry.rtty) seen.add(entry.message); };
    const remember = x => {
        if (reduced) { if (entries.length) markSeen(entries[0]); return; }
        for (const entry of entries) {
            x += entry.gap;
            if (x < viewport.clientWidth) markSeen(entry);
            x += entry.width;
        }
    };
    const discardExited = x => {
        while (entries.length && x + entries[0].width <= 0) {
            const first = entries.shift(); markSeen(first); first.node.remove();
            x += first.width;
            if (entries.length) { x += entries[0].gap; entries[0].gap = 0; entries[0].node.style.marginLeft = '0px'; }
        }
        return x;
    };
    const run = x => {
        stop();
        if (!entries.length) { hide(); return; }
        element.hidden = false;
        reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.classList.toggle('is-static', reduced);
        for (const entry of entries) entry.width = entry.node.getBoundingClientRect().width;
        if (!reduced) { remember(x); x = discardExited(x); }
        if (!entries.length) { hide(); return; }
        start = reduced ? 0 : x;
        end = reduced ? 0 : -entries.reduce((sum, entry) => sum + entry.gap + entry.width, 0);
        if (reduced) markSeen(entries[0]);
        animation = track.animate([{ transform: `translateX(${start}px)` }, { transform: `translateX(${end}px)` }],
            { duration: reduced ? 10000 : Math.max(1, (start - end) / speed * 1000), easing: 'linear', fill: 'forwards' });
        const active = animation;
        animation.onfinish = () => {
            if (animation !== active) return;
            if (reduced) {
                entries.shift().node.remove();
                if (entries.length) { entries[0].gap = 0; entries[0].node.style.marginLeft = '0px'; }
                run(0);
            } else { for (const entry of entries) markSeen(entry); hide(); }
        };
    };
    new ResizeObserver(() => { if (animation && !reduced) run(position()); }).observe(viewport);
    element.hidden = !enabled;
    // Nicht jedes Zeichen als Meldung starten. Ganze Zeilen, lange
    // Texte in Abschnitten und bei Sendepausen auch den Rest uebernehmen.
    let line = '', separator = '', spaces = '', lineTimer;
    const discardLine = () => {
        clearTimeout(lineTimer);
        line = separator = spaces = '';
    };
    const flushLine = () => {
        if (line) ticker.add('RTTY',line,separator);
        line = separator = '';
    };
    const ticker = {
        addRtty(text) {
            if (!enabled) return;
            clearTimeout(lineTimer);
            for (const char of text) {
                if (char === '\n' || char === '\r') {
                    flushLine();
                    separator = ' '.repeat(10);
                    spaces = '';
                } else if (char === ' ') {
                    if (line.length >= 48) flushLine();
                    if (spaces.length < 3) spaces += ' ';
                } else {
                    // Paketgrenzen und Sendepausen sind keine Zeilenwechsel.
                    if (line) line += spaces;
                    else if (!separator) separator = spaces;
                    spaces = '';
                    line += char;
                    if (line.length >= 80) flushLine();
                }
            }
            if (line) lineTimer = setTimeout(flushLine,1200);
        },
        setEnabled(value) {
            enabled = Boolean(value);
            element.hidden = !enabled;
            if (!enabled) {
                discardLine();
                for (const entry of entries) markSeen(entry);
                hide();
            }
        },
        add(source, value, prefix = ' '.repeat(10)) {
            const rtty = source === 'RTTY';
            const message = typeof value === 'string' ? value.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[^\S ]+/g, ' ').replace(/ {4,}/g, '   ').trim() : '';
            if (!message || (!rtty && (seen.has(message) || entries.some(entry => !entry.rtty && entry.message === message)))) return;
            // Ausgeschaltete Meldungen nicht spaeter gesammelt nachreichen.
            if (!enabled) { if (!rtty) seen.add(message); return; }
            let x = position();
            if (animation && !reduced) { remember(x); stop(); x = discardExited(x); }
            element.hidden = false;
            if (!entries.length) x = viewport.clientWidth;
            const length = entries.reduce((sum, entry) => sum + entry.gap + entry.width, 0);
            const continuation = rtty && entries.at(-1)?.rtty;
            const spacing = entries.length && !continuation ? Math.max(gap, viewport.clientWidth - x - length) : 0;
            const node = element.ownerDocument.createElement('span'); node.textContent = continuation && !reduced ? prefix + message : message;
            node.style.marginLeft = `${spacing}px`; track.append(node);
            entries.push({ message, rtty, node, gap: spacing, width: 0 });
            // Bei reduzierter Bewegung die bereits laufende Lesezeit nicht neu starten.
            if (!animation || !reduced) run(x);
        },
        reset() {
            discardLine();
            remember(position());
            // Wiederholungsschutz gilt bis zum Neuladen, auch nach Senderwechseln.
            hide();
        }
    };
    return ticker;
}
