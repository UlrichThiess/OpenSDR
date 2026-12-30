// Nur das fertig geladene Hauptfenster meldet sich beim eigenen Webserver.
// Die Kennung lebt im Arbeitsspeicher dieser Seite, auch im Zurueck-Cache.
export function trackAppWindow(win = window) {
    if (!win.crypto?.getRandomValues || !win.fetch || win.top !== win || !/^https?:$/.test(win.location.protocol) ||
        win.document.body.dataset.opensdrWindow === 'popup' || win.document.documentElement.hasAttribute('data-kiwi-local')) return;
    const endpoint = new URL('../usage.php', win.location.href);
    const bytes = win.crypto.getRandomValues(new Uint8Array(16));
    const id = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    let seq = 0, acknowledged = false, active = false, stopped = false, timer;

    async function send(action) {
        if (stopped) return;
        try {
            const response = await win.fetch(endpoint, {
                method: 'POST', mode: 'same-origin', credentials: 'omit', cache: 'no-store',
                referrerPolicy: 'no-referrer', redirect: 'error', keepalive: action !== 'live',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, action, seq: ++seq }),
                signal: AbortSignal.timeout(10000)
            });
            // Rein statische Installationen haben keinen Zaehler.
            if ([403, 404, 405, 501].includes(response.status) ||
                (response.ok && !response.headers.get('content-type')?.includes('application/json'))) {
                stopped = true;
                win.clearInterval(timer);
            } else if (response.ok && action === 'start') acknowledged = true;
        } catch { /* Der Empfang ist vom Zaehler unabhaengig. */ }
    }
    const refresh = () => send(acknowledged ? 'live' : 'start');
    function enter() {
        if (active || stopped) return;
        active = true;
        timer = win.setInterval(refresh, 45000);
        refresh();
    }
    win.addEventListener('pagehide', () => {
        if (!active) return;
        active = false;
        win.clearInterval(timer);
        send('end');
    });
    win.addEventListener('pageshow', event => { if (event.persisted) enter(); });
    win.document.addEventListener('visibilitychange', () => {
        if (active && !win.document.hidden) refresh();
    });
    if (win.document.prerendering) win.document.addEventListener('prerenderingchange', enter, { once: true });
    else enter();
}
