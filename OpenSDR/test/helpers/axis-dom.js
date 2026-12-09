// Kleine DOM-Attrappe mit globalen Capture-Listenern fuer echte Achsenbedienung.
export function withAxisDom(run) {
    const listeners = {};
    const eventFor = (name, event) => ({ button: 0, buttons: name === 'pointerup' || name === 'mouseup' ? 0 : 1,
        pointerId: 1, pointerType: 'mouse', preventDefault() {}, ...event });
    const window = {
        addEventListener(name, callback) { (listeners[name] ??= []).push(callback); },
        fire(name, event = {}) { for (const callback of listeners[name] ?? []) callback(eventFor(name, event)); }
    };
    class Element {
        constructor() { this.listeners = {}; this.dataset = {}; this.attributes = {}; this.children = []; this.classList = { add() {} }; }
        setAttribute(name, value) { this.attributes[name] = value; }
        append(child) { this.children.push(child); }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        getBoundingClientRect() { return { left: 100, top: 100, width: 300, height: 300 }; }
        setPointerCapture(id) { this.pointer = id; }
        hasPointerCapture(id) { return this.pointer === id; }
        releasePointerCapture(id = this.pointer) { this.pointer = null; this.fire('lostpointercapture', { pointerId: id }); }
        focus() {}
        fire(name, event = {}) {
            const current = eventFor(name, { target: this, ...event });
            window.fire(name, current);
            for (const callback of this.listeners[name] ?? []) callback(current);
        }
    }
    const globals = { document: { createElement: () => new Element() }, window };
    const before = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    try { return run({ Element, window }); }
    finally {
        for (const [key, descriptor] of Object.entries(before)) {
            if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
        }
    }
}
