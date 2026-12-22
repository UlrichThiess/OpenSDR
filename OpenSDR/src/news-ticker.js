// Eine gemeinsame Animation haelt Abstand und Geschwindigkeit aller Meldungen konstant.
export function initNewsTicker(element, enabled = true) {
    const viewport = element.querySelector('.news-ticker-viewport'), track = element.querySelector('.news-ticker-track');
    const entries = [], seen = new Set(), gap = 96, speed = 55;
    let animation = null, start = 0, end = 0, reduced = false;
    const position = () => animation ? start + (end - start) * (animation.effect.getComputedTiming().progress || 0) : start;
    const stop = () => { animation?.cancel(); animation = null; };
    const hide = () => { stop(); entries.length = 0; track.replaceChildren(); element.hidden = !enabled; };
    const remember = x => {
        if (reduced) { if (entries.length) seen.add(entries[0].message); return; }
        for (const entry of entries) {
            x += entry.gap;
            if (x < viewport.clientWidth) seen.add(entry.message);
            x += entry.width;
        }
    };
    const discardExited = x => {
        while (entries.length && x + entries[0].width <= 0) {
            const first = entries.shift(); seen.add(first.message); first.node.remove();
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
        if (reduced) seen.add(entries[0].message);
        animation = track.animate([{ transform: `translateX(${start}px)` }, { transform: `translateX(${end}px)` }],
            { duration: reduced ? 10000 : Math.max(1, (start - end) / speed * 1000), easing: 'linear', fill: 'forwards' });
        const active = animation;
        animation.onfinish = () => {
            if (animation !== active) return;
            if (reduced) {
                entries.shift().node.remove();
                if (entries.length) { entries[0].gap = 0; entries[0].node.style.marginLeft = '0px'; }
                run(0);
            } else { for (const entry of entries) seen.add(entry.message); hide(); }
        };
    };
    new ResizeObserver(() => { if (animation && !reduced) run(position()); }).observe(viewport);
    element.hidden = !enabled;
    // Nicht jedes Zeichen als Meldung starten. Ganze Zeilen, lange
    // Texte in Abschnitten und bei Sendepausen auch den Rest uebernehmen.
    let line = '', lineTimer;
    const discardLine = () => {
        clearTimeout(lineTimer);
        line = '';
    };
    const flushLine = () => {
        if (line.trim()) ticker.add('RTTY',line);
        discardLine();
    };
    const ticker = {
        addRtty(text) {
            if (!enabled) return;
            clearTimeout(lineTimer);
            for (const char of text) {
                if (char === '\n' || char === '\r') flushLine();
                else {
                    line += char;
                    if (line.length >= 80 || (line.length >= 48 && char === ' ')) flushLine();
                }
            }
            if (line) lineTimer = setTimeout(flushLine,1200);
        },
        setEnabled(value) {
            enabled = Boolean(value);
            element.hidden = !enabled;
            if (!enabled) {
                discardLine();
                for (const entry of entries) seen.add(entry.message);
                hide();
            }
        },
        add(_source, value) {
            const message = typeof value === 'string' ? value.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim() : '';
            if (!message || seen.has(message) || entries.some(entry => entry.message === message)) return;
            // Ausgeschaltete Meldungen nicht spaeter gesammelt nachreichen.
            if (!enabled) { seen.add(message); return; }
            let x = position();
            if (animation && !reduced) { remember(x); stop(); x = discardExited(x); }
            element.hidden = false;
            if (!entries.length) x = viewport.clientWidth;
            const length = entries.reduce((sum, entry) => sum + entry.gap + entry.width, 0);
            const spacing = entries.length ? Math.max(gap, viewport.clientWidth - x - length) : 0;
            const node = element.ownerDocument.createElement('span'); node.textContent = message;
            node.style.marginLeft = `${spacing}px`; track.append(node);
            entries.push({ message, node, gap: spacing, width: 0 });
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
