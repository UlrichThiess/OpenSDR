// Nur neue Empfangsmeldungen, keine gespeicherte Historie oder Statushinweise.
export function initNewsTicker(element) {
    const text = element.querySelector('span'), queue = [], seen = new Set();
    let animation = null, current = '', startProgress = 0;
    const run = (progress = 0) => {
        animation?.cancel(); animation = null;
        if (!current) current = queue.shift() || '';
        element.hidden = !current;
        if (!current) { text.textContent = ''; return; }
        text.textContent = current; element.title = current;
        startProgress = progress;
        const width = element.clientWidth, length = text.getBoundingClientRect().width;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const from = width - (width + length) * progress;
        animation = text.animate(reduced ? [{ transform: 'none' }, { transform: 'none' }]
            : [{ transform: `translateX(${from}px)` }, { transform: `translateX(${-length}px)` }],
        { duration: reduced ? 10000 : Math.max(1000, (width + length) / 55 * 1000 * (1 - progress)), easing: 'linear', fill: 'forwards' });
        const active = animation;
        animation.onfinish = () => { if (animation === active) { current = ''; run(); } };
    };
    new ResizeObserver(() => {
        if (!animation) return;
        // Bei Groessenaenderungen die laufende Meldung nicht wieder vorne beginnen.
        const progress = animation.effect.getComputedTiming().progress || 0;
        run(startProgress + (1 - startProgress) * progress);
    }).observe(element);
    return {
        add(source, value) {
            const message = typeof value === 'string' ? value.trim() : '';
            if (!message) return;
            const item = `${source} · ${message}`;
            if (seen.has(item)) return;
            seen.add(item);
            if (seen.size > 128) seen.delete(seen.values().next().value);
            queue.push(item);
            if (queue.length > 8) queue.shift();
            if (!current) run();
        },
        reset() {
            animation?.cancel(); animation = null; current = '';
            queue.length = 0; seen.clear(); text.textContent = ''; element.title = ''; element.hidden = true;
        }
    };
}
