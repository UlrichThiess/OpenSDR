// Alle Fenster nutzen dieselben Bedienelemente und dieselbe Empfangssitzung.
// Statische, globale Listener auch in neu ausgekoppelten Fenstern registrieren.
const listeners = new WeakMap();
const children = new Set();
const overlays = new WeakSet();

export function workspaceOn(target, type, listener, options) {
    target.addEventListener(type,listener,options);
    if (!listeners.has(target)) listeners.set(target,[]);
    listeners.get(target).push({type,listener,options});
}

export function byId(id) {
    const node = document.getElementById(id);
    if (node || !children.size) return node;
    for (const doc of children) {
        const match = doc.getElementById(id);
        if (match) return match;
    }
    return null;
}

export function moveOverlay(node, origin) {
    const doc = origin.ownerDocument;
    if (doc?.body && doc!==node.ownerDocument) {
        overlays.add(node);
        doc.body.append(node);
    }
}

export function workspaceVisible() {
    if (!document.hidden) return true;
    for (const doc of children) if (!doc.hidden) return true;
    return false;
}

// Ein verdeckter Haupttab kann keine Animationsframes liefern. Ausstehende
// Zeichnungen bei einem Sichtbarkeitswechsel an ein sichtbares Fenster geben.
const frames = new Set();
function schedule(job) {
    let win = globalThis;
    if (globalThis.document?.hidden) {
        for (const doc of children) if (!doc.hidden && doc.defaultView && !doc.defaultView.closed) { win = doc.defaultView; break; }
    }
    if (win===job.win) return;
    if (job.win && !job.win.closed) job.win.cancelAnimationFrame(job.id);
    job.win = win;
    job.id = win.requestAnimationFrame(time => {
        if (job.win!==win || !frames.delete(job)) return;
        // Jedes Fenster hat einen eigenen Zeitursprung.
        job.draw(win===globalThis ? time : time+win.performance.timeOrigin-performance.timeOrigin);
    });
}
export function workspaceFrame(draw) {
    const job = {draw};
    frames.add(job);
    schedule(job);
    return job;
}
export function cancelWorkspaceFrame(job) {
    if (frames.delete(job) && !job.win.closed) job.win.cancelAnimationFrame(job.id);
}
function reschedule() {
    for (const job of frames) schedule(job);
}

export function joinWorkspace(doc) {
    const win = doc.defaultView;
    const cleanup = [];
    for (const [source,destination] of [[window,win],[document,doc]]) {
        for (const {type,listener,options} of listeners.get(source) || []) {
            destination.addEventListener(type,listener,options);
            cleanup.push(()=>destination.removeEventListener(type,listener,options));
        }
    }
    if (!children.size) document.addEventListener('visibilitychange',reschedule);
    children.add(doc);
    doc.addEventListener('visibilitychange',reschedule);
    reschedule();
    return () => {
        children.delete(doc);
        // Nur von OpenSDR verschobene Menues und Hinweise mit zuruecknehmen.
        for (const node of [...doc.body.children]) if (overlays.has(node)) {
            node.hidden = true;
            document.body.append(node);
        }
        doc.removeEventListener('visibilitychange',reschedule);
        if (!children.size) document.removeEventListener('visibilitychange',reschedule);
        for (const remove of cleanup) remove();
        reschedule();
    };
}
