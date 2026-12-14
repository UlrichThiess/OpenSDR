export function appWorker(name) {
    const inline = document.getElementById(name);
    if (!inline || document.location.protocol !== 'file:') return new Worker(new URL('assets/' + name, document.baseURI));
    const data = Uint8Array.from(atob(inline.textContent), char => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([data], { type: 'text/javascript' }));
    try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
}
