// Eine gemeinsame Animation haelt Abstand und Geschwindigkeit aller Meldungen konstant.
export function initNewsTicker(element, enabled = true) {
    const viewport = element.querySelector('.news-ticker-viewport'), track = element.querySelector('.news-ticker-track');
    const entries = [], seen = new Set(), gap = 96, speed = 55;
    const rttyLeadSeconds = 2.5;
    let animation = null, start = 0, end = 0, reduced = false;
    let rttyBaud = 50, rttySpeed = speed;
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
    const run = (x, resize = false) => {
        const moving = animation && !reduced && entries.at(-1)?.rtty && animation.playState !== 'finished';
        if (!entries.length) { hide(); return; }
        element.hidden = false;
        reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.classList.toggle('is-static', reduced);
        for (const entry of entries) {
            if (resize || !entry.width) entry.width = entry.node.getBoundingClientRect().width;
        }
        if (!reduced) { remember(x); x = discardExited(x); }
        if (!entries.length) { hide(); return; }
        const velocity = entries.at(-1).rtty ? rttySpeed : speed;
        // Die Uhr der laufenden Animation erhalten. Hinzugefuegte und links
        // entfernte Abschnitte aendern nur die Strecke, nie das Tempo.
        const extend = moving && !reduced;
        const elapsed = extend ? animation.currentTime ?? 0 : 0;
        start = reduced ? 0 : x + elapsed * velocity / 1000;
        end = reduced ? 0 : -entries.reduce((sum, entry) => sum + entry.gap + entry.width, 0);
        const frames = [{ transform: `translateX(${start}px)` }, { transform: `translateX(${end}px)` }];
        const duration = reduced ? 10000 : Math.max(1, (start - end) / velocity * 1000);
        if (extend) {
            animation.effect.setKeyframes(frames);
            animation.effect.updateTiming({ duration });
            return;
        }
        stop();
        if (reduced) markSeen(entries[0]);
        animation = track.animate(frames, { duration, easing: 'linear', fill: 'forwards' });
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
    new ResizeObserver(() => { if (animation && !reduced) run(position(),true); }).observe(viewport);
    element.hidden = !enabled;
    // Kurze Abschnitte puffern, ohne bei jedem Zeichen die Frist neu zu starten.
    // Bei reduzierter Bewegung weiterhin ganze Zeilen zum Lesen stehen lassen.
    const rttyWideGap = ' '.repeat(4), rttyLineGap = ' '.repeat(8), broadcastLineGap = ' '.repeat(6);
    let chunk = '', separator = '', spaces = '', chunkTimer;
    const discardText = () => {
        clearTimeout(chunkTimer);
        chunkTimer = undefined;
        chunk = separator = spaces = '';
    };
    const flushText = () => {
        clearTimeout(chunkTimer);
        chunkTimer = undefined;
        if (chunk) ticker.add('RTTY',chunk,separator);
        chunk = separator = '';
    };
    const ticker = {
        addRtty(text, baud = 50) {
            if (!enabled) return;
            rttyBaud = baud;
            const stationary = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            for (const char of text) {
                if (char === '\n' || char === '\r') {
                    flushText();
                    // Auch bei mehreren Leerzeilen nur einen Abstand vormerken.
                    separator = rttyLineGap;
                    spaces = '';
                } else if (char === ' ') {
                    if (chunk.length >= 48) flushText();
                    spaces = spaces ? rttyWideGap : ' ';
                } else {
                    // Paketgrenzen und Sendepausen sind keine Zeilenwechsel.
                    if (chunk) chunk += spaces;
                    else if (!separator) separator = spaces;
                    spaces = '';
                    chunk += char;
                    if (chunk.length >= 80) flushText();
                }
            }
            if (stationary) clearTimeout(chunkTimer);
            if (chunk && (stationary || chunkTimer === undefined)) {
                chunkTimer = setTimeout(flushText,stationary ? 1200 : 400);
            }
        },
        setEnabled(value) {
            enabled = Boolean(value);
            element.hidden = !enabled;
            if (!enabled) {
                discardText();
                for (const entry of entries) markSeen(entry);
                hide();
            }
        },
        add(source, value, prefix = rttyLineGap) {
            const rtty = source === 'RTTY';
            const lineGap = rtty ? rttyLineGap : broadcastLineGap;
            const text = typeof value === 'string' ? value.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '')
                .trim().replace(/[^\S \r\n]+/g, ' ').replace(/ {2,}/g, rtty ? rttyWideGap : '  ')
                .replace(rtty ? / *[\r\n][ \r\n]*/g : / *[\r\n]+ */g, lineGap) : '';
            // Zeilenumbrueche in derselben Rundfunkmeldung nicht als neuen Inhalt werten.
            const message = text.replaceAll(lineGap,' ');
            if (!message || (!rtty && (seen.has(message) || entries.some(entry => !entry.rtty && entry.message === message)))) return;
            // Ausgeschaltete Meldungen nicht spaeter gesammelt nachreichen.
            if (!enabled) { if (!rtty) seen.add(message); return; }
            let x = position();
            if (animation && !reduced) { remember(x); x = discardExited(x); }
            element.hidden = false;
            const right = viewport.clientWidth;
            const length = entries.reduce((sum, entry) => sum + entry.gap + entry.width, 0);
            const continuation = rtty && entries.at(-1)?.rtty;
            const node = element.ownerDocument.createElement('span');
            node.textContent = continuation && !reduced ? prefix + text : text;
            track.append(node);
            if (rtty && !continuation) {
                // ITA2 mit 1 Start-, 5 Daten- und 1,5 Stoppbits. Einmalig
                // die Ziffernbreite der Laufbandschrift in Pixeln ermitteln.
                node.style.width = '10ch';
                const charWidth = node.getBoundingClientRect().width / 10;
                node.style.width = '';
                rttySpeed = charWidth > 0 ? charWidth * rttyBaud / 7.5 : speed;
            }
            if (!entries.length) x = right + (rtty ? rttyLeadSeconds * rttySpeed : 0);
            // Auch nach einer Pause bestimmt nur der empfangene Text den RTTY-Abstand.
            const spacing = entries.length && !continuation ? Math.max(gap, right - x - length) : 0;
            node.style.marginLeft = `${spacing}px`;
            entries.push({ message, rtty, node, gap: spacing, width: 0 });
            // Bei reduzierter Bewegung die bereits laufende Lesezeit nicht neu starten.
            if (!animation || !reduced) run(x);
        },
        reset() {
            discardText();
            remember(position());
            // Wiederholungsschutz gilt bis zum Neuladen, auch nach Senderwechseln.
            hide();
        }
    };
    return ticker;
}
