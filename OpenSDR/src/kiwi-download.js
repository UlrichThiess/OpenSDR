// Nur unveraenderliche Programmdateien einbetten, nie Live-DOM, Einstellungen
// oder Daten eines Empfaengers. Die lokale Kopie benoetigt keinen Webserver.
const scripts = ['vendor/runtime.js', 'assets/stations.js', 'assets/tmc.js', 'vendor/dab/runtime.js', 'assets/app.js'];
const workers = ['analog-worker.js', 'drm-worker.js', 'spectrum-3d-worker.js'];

function base64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(binary);
}

export async function portableKiwiPage(read) {
    const paths = ['index.html', 'assets/logo.png', 'assets/style.css', 'assets/OpenSDR-Fensterfokus.zip', 'assets/radio-dial-de.js', 'assets/radio-dial-eu.js', ...scripts, ...workers.map(name => 'assets/' + name)];
    const files = new Map(await Promise.all(paths.map(async path => [path, await read(path)])));
    const encode = path => base64(files.get(path));
    // Die lokale Datei bettet den Inhalt direkt ein, ohne Cache-Parameter.
    let html = new TextDecoder().decode(files.get('index.html'))
        .replace(/(\.\/assets\/(?:style\.css|app\.js|stations\.js|OpenSDR-Fensterfokus\.zip))\?v=[0-9.]+(?=")/g, '$1');
    const replace = (pattern, value) => {
        if (!html.includes(pattern)) throw new Error('Invalid OpenSDR file: ' + pattern);
        html = html.replaceAll(pattern, () => value);
    };
    replace('href="/"', 'href="https://www.opensdr.io/"');
    replace('href="./licenses.html"', 'href="https://www.opensdr.io/OpenSDR/licenses.html"');
    replace('./assets/OpenSDR-Fensterfokus.zip', 'data:application/zip;base64,' + encode('assets/OpenSDR-Fensterfokus.zip'));
    replace('./assets/logo.png', 'data:image/png;base64,' + encode('assets/logo.png'));
    replace('./assets/style.css', 'data:text/css;charset=utf-8;base64,' + encode('assets/style.css'));
    const embedded = workers.map(name => '<script type="application/octet-stream" id="' + name + '">' +
        encode('assets/' + name) + '</script>').join('\n');
    const dial = ['radio-dial-de.js', 'radio-dial-eu.js'].map(name =>
        '<script type="application/octet-stream" id="' + name + '">' + encode('assets/' + name) + '</script>').join('');
    replace('</head>', dial + embedded + '\n</head>');
    for (const path of scripts) replace('src="./' + path + '"', 'src="data:text/javascript;charset=utf-8;base64,' + encode(path) + '"');
    replace('<html lang="de"', '<html data-kiwi-local lang="de"');
    return html;
}

export async function downloadKiwiPage() {
    const html = await portableKiwiPage(async path => {
        const response = await fetch(new URL(path, document.baseURI), { mode: 'same-origin', redirect: 'error', cache: 'no-cache' });
        if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
        return new Uint8Array(await response.arrayBuffer());
    });
    const blob = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = blob; link.download = 'OpenSDR-Kiwi.html';
    try { link.click(); } finally { setTimeout(() => URL.revokeObjectURL(blob), 60000); }
}
