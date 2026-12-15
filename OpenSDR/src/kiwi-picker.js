import { downloadKiwiPage } from './kiwi-download.js';
import { copyText } from './clipboard.js';
import { fetchKiwiStatus, secureKiwiPage, kiwiUrl, kiwiEndpoint, logKiwiFailure, loadKiwiDirectory, kiwiDirectories, normalizeKiwiReceivers, kiwiStatus } from './kiwi-directory.js';
import { kt } from './kiwi-i18n.js';
import { kiwiContinents } from './kiwi-continents.js';
import { kiwiCountry, kiwiPlace, kiwiPlaceLabel, browserKiwiSelection, normalizeKiwiSelection } from './kiwi-countries.js';
import { language } from './i18n.js';

const maxReceivers = 4000;
const parallelChecks = 12, listTimeout = 3000, manualTimeout = 10000;

// Eine fehlgeschlagene HTTP-Anfrage kann auch CORS, DNS oder einen
// abgeschalteten Empfaenger bedeuten. Nur eindeutige Signale sind rot.
function accessWarning(scope, checks, blockedOrigins, blockedSocket) {
    if (blockedSocket) return 'socketBlocked';
    const failed = new Set();
    let readable = false;
    for (const { url } of scope) {
        const result = checks.get(url);
        if (!result) continue;
        if (blockedOrigins.size && blockedOrigins.has(new URL(url).origin)) return 'policyBlocked';
        if (result.blocked) return 'accessBlocked';
        if (!url.startsWith('http:')) continue;
        if (result.status === 'httpCheck') failed.add(new URL(url).hostname);
        if (result.readable) readable = true;
    }
    if (readable || !failed.size) return '';
    const http = scope.filter(row => row.url.startsWith('http:'));
    return failed.size >= 3 || http.every(row => checks.get(row.url)?.status === 'httpCheck') ? 'accessPossible' : '';
}

function createAccessDialog() {
    const help = document.createElement('dialog');
    help.className = 'kiwi-access-dialog'; help.id = 'kiwi-access-dialog';
    help.setAttribute('aria-labelledby', 'kiwi-access-title');
    help.innerHTML = `<form method="dialog" class="kiwi-heading"><h2 id="kiwi-access-title"></h2>
        <button type="submit" autofocus>×</button></form>
        <p class="kiwi-access-reason"></p><p class="kiwi-access-protocol"></p>
        <section><h3></h3><ol>
            <li><button type="button" class="kiwi-copy-settings"></button> <span class="kiwi-copy-status" role="status"></span></li>
            <li class="kiwi-step-tab"><span class="kiwi-tab-instructions"></span>
                <div class="kiwi-shortcuts"><strong>Mac</strong><span class="kiwi-keys-mac"></span>
                    <strong>Windows</strong><span class="kiwi-keys-win"></span></div></li>
            <li class="kiwi-step-site" hidden></li>
            <li class="kiwi-step-permission"></li>
            <li><button type="button" class="kiwi-step-reload"></button></li></ol>
        <p class="kiwi-access-risk"></p></section><p class="kiwi-access-alternative"></p>`;
    const field = selector => help.querySelector(selector);
    // Nur die Herkunft der geoeffneten App, ohne Pfad, Suchparameter oder Empfaengeradresse.
    const site = new URL(document.location?.href || document.baseURI);
    const settings = 'chrome://settings/content/siteDetails?site=' + encodeURIComponent(site.origin);
    const copy = field('.kiwi-copy-settings'), status = field('.kiwi-copy-status');
    field('button').setAttribute('aria-label', kt('close'));
    field('h2').textContent = kt('accessTitle');
    field('.kiwi-access-protocol').textContent = kt('accessProtocol');
    field('h3').textContent = kt('accessChrome').replace('{host}', site.host);
    copy.textContent = kt('copySettings');
    field('.kiwi-tab-instructions').textContent = kt('accessNewTab');
    field('.kiwi-keys-mac').textContent = kt('accessMac');
    field('.kiwi-keys-win').textContent = kt('accessWindows');
    field('.kiwi-step-site').textContent = kt('accessSite').replace('{host}', site.host);
    field('.kiwi-step-permission').textContent = kt('accessPermission');
    field('.kiwi-step-reload').textContent = kt('accessReload');
    field('.kiwi-access-risk').textContent = kt('accessRisk');
    field('.kiwi-access-alternative').textContent = kt('accessAlternative');
    function showCopyResult(result) {
        status.textContent = result ? kt(result) : '';
        field('.kiwi-step-tab').hidden = result === 'copyFailed';
        field('.kiwi-step-site').hidden = result !== 'copyFailed';
    }
    copy.addEventListener('click', async () => {
        copy.disabled = true;
        try {
            await copyText(settings);
            if (help.open) showCopyResult('settingsCopied');
        } catch {
            if (help.open) showCopyResult('copyFailed');
        } finally { copy.disabled = false; }
    });
    help.addEventListener('close', () => showCopyResult(''));
    document.body.append(help);
    return help;
}

export function initKiwiPicker({ saved, onAdd, report, loadDirectory = loadKiwiDirectory, initialSelection, onSelectionChange = () => {},
    onReload = () => window.location.reload(), languages, checkStatus = fetchKiwiStatus }) {
    const secure = secureKiwiPage();
    const dialog = document.createElement('dialog'); dialog.className = 'kiwi-dialog'; dialog.id = 'kiwi-dialog';
    // Nur statisches Markup; Verzeichnisdaten werden ausschliesslich als Text gesetzt.
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading"><h2></h2>
            <button type="button" class="kiwi-access" aria-haspopup="dialog" aria-controls="kiwi-access-dialog" hidden></button>
            <button value="close" type="submit">×</button></form>
        <div class="kiwi-region"><label class="kiwi-continent-label"><span></span><select class="kiwi-continent"></select></label>
            <label class="kiwi-country-label"><span></span><select class="kiwi-country"></select></label>
            <label class="kiwi-place-label"><span></span><select class="kiwi-place"></select></label>
            <span class="kiwi-count-space"><output class="kiwi-count" aria-live="polite"></output></span></div>
        <div class="kiwi-tools"><input type="search" class="kiwi-search"><label><span></span><input type="checkbox" role="switch" class="kiwi-available settings-switch" checked></label><button type="button" class="kiwi-refresh"></button></div>
        <form class="kiwi-manual"><input type="url" required placeholder="http://kiwisdr.example:8073/"><button type="submit"></button></form>
        <div class="kiwi-results">
            <p class="kiwi-loading" role="status"></p>
            <p class="kiwi-notice" role="status" aria-live="polite"></p>
            <div class="kiwi-table-scroll"><table><thead><tr><th></th><th></th><th></th><th></th><th>Status</th><th></th><th></th></tr></thead><tbody></tbody></table></div>
        </div>
        <div class="kiwi-footer"><p class="kiwi-directory-sources"></p><button class="kiwi-download" type="button" hidden></button></div>`;
    const $ = selector => dialog.querySelector(selector);
    const countText = (available, checked, total) => `${available} ${kt('available')} · ${checked} ${kt('checked')} · ${total} ${kt('inRegion')}`;
    // Den Umbruch der Regionszeile schon vor dem ersten Ergebnis festlegen.
    $('.kiwi-count-space').setAttribute('data-size', countText(maxReceivers, maxReceivers, maxReceivers));
    $('h2').textContent = kt('title'); dialog.setAttribute('aria-label', kt('title'));
    $('.kiwi-heading [value=close]').setAttribute('aria-label', kt('close'));
    $('.kiwi-continent-label span').textContent = kt('continent');
    $('.kiwi-country-label span').textContent = kt('country'); $('.kiwi-country').setAttribute('aria-label', kt('country')); $('.kiwi-continent').setAttribute('aria-label', kt('continent'));
    $('.kiwi-place-label span').textContent = kt('place'); $('.kiwi-place').setAttribute('aria-label', kt('place'));
    for (const code of ['', ...kiwiContinents, 'manual']) {
        const option = document.createElement('option'); option.value = code;
        option.textContent = kt(code ? 'continent_' + code : 'chooseContinent'); $('.kiwi-continent').append(option);
    }
    $('.kiwi-search').placeholder = kt('search'); $('.kiwi-search').setAttribute('aria-label', kt('search'));
    $('.kiwi-tools span').textContent = kt('available'); $('.kiwi-available').checked = true;
    const download = $('.kiwi-download');
    download.hidden = !secure;
    download.textContent = kt('download');
    download.addEventListener('click', async () => {
        download.disabled = true; download.textContent = kt('preparing');
        try { await downloadKiwiPage(); download.textContent = kt('openFile'); }
        catch (error) { console.warn('[OpenSDR:KiwiSDR]', error); download.textContent = kt('retryDownload'); }
        finally { download.disabled = false; }
    });
    $('.kiwi-refresh').textContent = '↻ ' + kt('refresh');
    $('.kiwi-refresh').setAttribute('aria-label', kt('refresh')); $('.kiwi-refresh').dataset.help = kt('reloadHelp');
    $('.kiwi-manual input').setAttribute('aria-label', kt('manual')); $('.kiwi-manual button').textContent = kt('check');
    const sortKeys = ['name', 'endpoint', 'range', 'slots', 'status', 'latency'];
    const headers = [...dialog.querySelectorAll('th')].slice(0, sortKeys.length);
    for (const [i, header] of headers.entries()) {
        header.setAttribute('scope', 'col');
        const button = document.createElement('button'); button.type = 'button';
        if (sortKeys[i] === 'latency') button.dataset.help = kt('latencyHelp');
        button.addEventListener('click', () => {
            direction = sortKey === i ? -direction : 1; sortKey = i;
            $('.kiwi-table-scroll').scrollTop = 0; render();
        });
        header.replaceChildren(button);
    }
    $('.kiwi-directory-sources').append(kt('sources') + ': ');
    for (const [index, source] of kiwiDirectories.entries()) {
        if (index) $('.kiwi-directory-sources').append(' · ');
        const link = document.createElement('a'); link.href = source.url; link.textContent = source.name; link.target = '_blank'; link.rel = 'noopener noreferrer';
        $('.kiwi-directory-sources').append(link);
    }
    document.body.append(dialog);
    const warning = $('.kiwi-access'), help = createAccessDialog();
    const blockedOrigins = new Set();
    let blockedSocket = false;
    warning.addEventListener('click', () => {
        if (!warning.hidden && !help.open) help.showModal();
    });
    function policyViolation(event) {
        if (!dialog.open || event.disposition !== 'enforce' || event.effectiveDirective !== 'connect-src') return;
        let origin;
        try { origin = new URL(event.blockedURI).origin; } catch { return; }
        if (!rows.some(row => checks.has(row.url) && new URL(row.url).origin === origin)) return;
        blockedOrigins.add(origin); render();
    }
    let rows = [], generation = 0, loadGeneration = 0, abort, directoryAbort, running = false, searchTimer, directoryInfo = '';
    const checks = new Map(), rendered = new Map();
    const collator = new Intl.Collator(language, { numeric: true, sensitivity: 'base' });
    let sortKey = 0, direction = 1;
    const manualRows = new Map();
    // Einmalig zum selben Fenster zurueckkehren, ohne URL oder Verlauf zu erweitern.
    const history = document.defaultView?.history;
    const resume = history?.state?.openSDRKiwiReload;
    if (resume) {
        try { history.replaceState(resume.previous, ''); }
        catch (error) { console.warn('[OpenSDR:KiwiSDR]', error); }
    }
    const initial = normalizeKiwiSelection(resume?.selection) || normalizeKiwiSelection(initialSelection) || browserKiwiSelection(languages);
    let lastManualUrl = '';
    if (initial.continent === 'manual' && resume?.manualUrl) {
        const [row] = normalizeKiwiReceivers([{ url: resume.manualUrl }]);
        if (row) {
            lastManualUrl = row.url;
            manualRows.set(row.url, row);
            rows = [{ ...row, country: kiwiCountry(row.gps) }];
            $('.kiwi-manual input').value = row.url;
        }
    }
    if (resume) $('.kiwi-available').checked = resume.available !== false;
    $('.kiwi-continent').value = initial.continent;
    let country = initial.country, place = initial.place;
    let placeNames = new Map(), placeOptions = '';
    const placeKey = value => kiwiPlaceLabel(value, country).toLowerCase();
    const names = new Intl.DisplayNames([language], { type: 'region' });
    const selection = () => ({ continent: selectedRegion(), country, place });
    const remember = () => onSelectionChange(selection());
    const shortlist = () => $('.kiwi-available').checked;
    const selectedRegion = () => $('.kiwi-continent').value;
    const reload = help.querySelector('.kiwi-step-reload');
    reload.addEventListener('click', () => {
        if (reload.disabled) return;
        reload.disabled = true;
        try {
            history.replaceState({ openSDRKiwiReload: {
                previous: history.state, selection: selection(), available: shortlist(),
                manualUrl: selectedRegion() === 'manual' ? lastManualUrl : ''
            } }, '');
        } catch (error) { console.warn('[OpenSDR:KiwiSDR]', error); }
        onReload();
    });
    const inContinent = row => selectedRegion() === 'manual' ? manualRows.has(row.url)
        : selectedRegion() && (row.continent || 'unknown') === selectedRegion();
    const inCountry = row => inContinent(row) && (!country || row.country === country);
    const inRegion = row => inCountry(row) && (!place || placeKey(row.loc) === placeKey(place));
    function places() {
        placeNames = new Map();
        const scope = rows.filter(inCountry);
        for (const row of scope.filter(row => shortlist() ? checks.get(row.url)?.status === 'available' : reachable(row))) {
            const label = kiwiPlace(row.loc), key = placeKey(label);
            if (key && !placeNames.has(key)) placeNames.set(key, label);
        }
        let pendingPlace = '';
        if (place && !placeKey(place)) { place = ''; if (dialog.open) remember(); }
        if (place && !placeNames.has(placeKey(place))) {
            // Gespeicherten Ort bis zum Ende seiner Pruefung erhalten. Danach
            // auf Alle zurueckfallen, wenn kein passender Empfaenger uebrig ist.
            const pending = !dialog.open || directoryInfo === null || scope.some(row => placeKey(row.loc) === placeKey(place) && !checks.get(row.url)?.checkedAt);
            if (pending) { pendingPlace = placeKey(place); placeNames.set(pendingPlace, place); }
            else { place = ''; remember(); }
        }
        const options = [...placeNames].map(([key, label]) => [key, kiwiPlaceLabel(label, country)]).sort((a, b) => collator.compare(a[1], b[1]));
        const signature = JSON.stringify([options, pendingPlace]);
        if (signature !== placeOptions) {
            placeOptions = signature;
            $('.kiwi-place').replaceChildren(...[['', kt('all')], ...options].map(([key, label]) => {
                const option = document.createElement('option'); option.value = key; option.textContent = label;
                option.disabled = !!key && key === pendingPlace; return option;
            }));
        }
        $('.kiwi-place').value = placeKey(place);
        $('.kiwi-place').disabled = !selectedRegion() || selectedRegion() === 'manual' || !placeNames.size;
    }
    function countries() {
        const codes = [...new Set(rows.filter(inContinent).map(row => row.country))];
        if (country && !codes.includes(country)) codes.push(country);
        const label = code => code === 'unknown' ? kt('continent_unknown') : names.of(code);
        codes.sort((a, b) => label(a).localeCompare(label(b), language));
        $('.kiwi-country').replaceChildren(...['', ...codes].map(code => {
            const option = document.createElement('option'); option.value = code; option.textContent = code ? label(code) : kt('all'); return option;
        }));
        $('.kiwi-country').value = country; $('.kiwi-country').disabled = !selectedRegion() || selectedRegion() === 'manual';
        places();
    }
    const note = text => { $('.kiwi-notice').textContent = text; };
    const match = row => {
        const query = $('.kiwi-search').value.toLocaleLowerCase().trim();
        return !query || (row.name + ' ' + row.loc + ' ' + row.url).toLocaleLowerCase().includes(query)
            || kiwiEndpoint(row.url).toLocaleLowerCase().includes(query);
    };
    const reachable = row => !['unreachable', 'offline'].includes(checks.get(row.url)?.status);
    const candidates = () => rows.filter(row => inRegion(row) && reachable(row) && match(row));
    const available = () => candidates().filter(row => checks.get(row.url)?.status === 'available');
    const pool = () => shortlist() ? available() : candidates();
    const statusKey = row => checks.get(row.url)?.status || 'unchecked';
    function compare(a, b) {
        let value = 0;
        if (sortKey === 0) value = collator.compare(a.name, b.name) || collator.compare(a.loc, b.loc);
        if (sortKey === 1) value = collator.compare(kiwiEndpoint(a.url), kiwiEndpoint(b.url));
        if (sortKey === 2) value = a.bands[0] - b.bands[0] || a.bands[1] - b.bands[1];
        if (sortKey === 3) {
            const first = checks.get(a.url), second = checks.get(b.url);
            // Fehlende Platzangaben in beiden Sortierrichtungen ans Ende setzen.
            if ((first?.free == null) !== (second?.free == null)) return first?.free == null ? 1 : -1;
            value = (first?.free ?? 0) - (second?.free ?? 0) || (first?.max ?? 0) - (second?.max ?? 0);
        }
        if (sortKey === 4) value = collator.compare(kt(statusKey(a)), kt(statusKey(b)));
        if (sortKey === 5) {
            const first = checks.get(a.url)?.latencyMs, second = checks.get(b.url)?.latencyMs;
            if ((first == null) !== (second == null)) return first == null ? 1 : -1;
            value = (first ?? 0) - (second ?? 0);
        }
        return direction * value || collator.compare(a.url, b.url);
    }
    function receiverRow(row, savedUrls) {
        let entry = rendered.get(row.url);
        if (!entry) {
            const tr = document.createElement('tr'), cells = Array.from({ length: 6 }, () => document.createElement('td'));
            const td = document.createElement('td'), add = document.createElement('button'); add.type = 'button'; add.textContent = '+';
            entry = { tr, cells, add, row }; rendered.set(row.url, entry);
            add.addEventListener('click', () => { dialog.close(); Promise.resolve(onAdd(entry.row)).catch(error => report(error.message || String(error), true)); });
            td.append(add);
            tr.append(...cells, td);
        }
        const result = checks.get(row.url), exists = savedUrls.has(row.url);
        if (entry.row === row && entry.result === result && entry.exists === exists) return entry.tr;
        entry.row = row; entry.result = result; entry.exists = exists;
        const values = [row.name + (row.loc ? '\n' + row.loc : ''), kiwiEndpoint(row.url), `${(row.bands[0] / 1e6).toFixed(2)}–${(row.bands[1] / 1e6).toFixed(2)} MHz`,
            result?.free == null ? '—' : `${result.free} / ${result.max}`, kt(statusKey(row)),
            result?.latencyMs == null ? '—' : Math.round(result.latencyMs).toLocaleString(language) + ' ms'];
        values.forEach((value, i) => { if (entry.cells[i].textContent !== value) entry.cells[i].textContent = value; });
        // Bis 100 ms gruen, ab 1000 ms rot; dazwischen stetig ueber Gelb.
        const latencyHue = 120 * (1 - Math.min(1, Math.max(0, ((result?.latencyMs ?? 100) - 100) / 900)));
        entry.cells[5].setAttribute('style', result?.latencyMs == null ? '' : `color: hsl(${latencyHue}, 75%, 70%)`);
        entry.cells[0].dataset.help = row.url;
        entry.add.hidden = result?.status === 'httpCheck';
        entry.add.disabled = exists || result?.status !== 'available'; entry.add.dataset.help = kt(exists ? 'added' : 'add');
        entry.add.setAttribute('aria-label', entry.add.dataset.help + ': ' + row.name);
        return entry.tr;
    }
    const emptyRow = document.createElement('tr'), emptyCell = document.createElement('td'); emptyCell.colSpan = 7; emptyRow.append(emptyCell);
    function render() {
        places();
        for (const selector of ['.kiwi-tools', '.kiwi-table-scroll']) $(selector).hidden = !selectedRegion();
        $('.kiwi-loading').textContent = !selectedRegion() ? kt('chooseContinent') : directoryInfo === null ? kt('loading') : directoryInfo;
        const scope = rows.filter(inRegion);
        const reason = accessWarning(scope, checks, blockedOrigins, blockedSocket);
        warning.hidden = !reason;
        if (reason) {
            const possible = reason === 'accessPossible';
            warning.dataset.level = possible ? 'possible' : 'blocked';
            warning.textContent = '⚠ ' + kt(possible ? 'checkAccess' : 'blockedAccess');
            help.querySelector('.kiwi-access-reason').textContent = kt(reason);
            help.querySelector('section').hidden = reason === 'policyBlocked' || !secure;
            help.querySelector('.kiwi-access-protocol').hidden = reason === 'policyBlocked' || !secure;
        }
        $('.kiwi-count').textContent = selectedRegion() ? countText(scope.filter(row => checks.get(row.url)?.status === 'available').length,
            scope.filter(row => checks.get(row.url)?.checkedAt).length, scope.length) : '';
        headers.forEach((header, i) => {
            header.setAttribute('aria-sort', i === sortKey ? direction === 1 ? 'ascending' : 'descending' : 'none');
            header.firstChild.textContent = kt(sortKeys[i]) + (i === sortKey ? direction === 1 ? ' ▲' : ' ▼' : ' ↕');
            header.firstChild.setAttribute('aria-label', kt(sortKeys[i]) + ': ' + kt(i === sortKey && direction === 1 ? 'sortDescending' : 'sortAscending'));
        });
        const visible = pool().sort(compare);
        emptyCell.textContent = kt(running ? 'pending' : 'empty');
        const savedUrls = new Set(saved().map(item => item.url));
        const nodes = visible.length ? visible.map(row => receiverRow(row, savedUrls)) : [emptyRow], body = $('tbody');
        // Bestehende Zeilen behalten Fokus und Scrollposition; Statusaenderungen
        // bauen keine hunderte Empfaenger umfassende Tabelle erneut auf.
        let cursor = body.firstChild;
        for (const node of nodes) {
            if (node !== cursor) body.insertBefore(node, cursor || null);
            cursor = node.nextSibling;
        }
        while (cursor) { const next = cursor.nextSibling; cursor.remove(); cursor = next; }
        const urls = new Set(rows.map(row => row.url));
        for (const url of rendered.keys()) if (!urls.has(url)) rendered.delete(url);
    }
    let renderTimer;
    function stopChecks() {
        generation++; abort?.abort(); running = false;
        clearTimeout(renderTimer); renderTimer = null;
        for (const [url, result] of checks) if (result.status === 'pending') checks.delete(url);
    }
    function scheduleRender() {
        if (renderTimer != null) return;
        // Auch bei vielen schnellen Antworten die Liste nur gebuendelt aktualisieren.
        renderTimer = setTimeout(() => { renderTimer = null; render(); }, 100);
    }
    async function checkAll() {
        if (!dialog.open || !selectedRegion() || running) return;
        abort = new AbortController(); const signal = abort.signal, run = ++generation;
        const timeout = selectedRegion() === 'manual' ? manualTimeout : listTimeout;
        let queue, source, selectedPlace, index;
        // Ein frisches Verzeichnis kann waehrend der Pruefung die Startliste
        // ersetzen. Bereits laufende und gepruefte Adressen nicht erneut einreihen.
        const next = () => {
            if (source !== rows || selectedPlace !== place) {
                source = rows; selectedPlace = place;
                queue = rows.filter(row => inRegion(row) && !checks.has(row.url)); index = 0;
            }
            return queue[index++];
        };
        running = true; note(kt('checking'));
        await Promise.all(Array.from({ length: parallelChecks }, async () => {
            while (!signal.aborted) {
                const row = next(); if (!row) break;
                checks.set(row.url, { status: 'pending' }); scheduleRender();
                let result;
                try {
                    const reply = await checkStatus(row.url, AbortSignal.any([signal, AbortSignal.timeout(timeout)]));
                    result = { ...kiwiStatus(reply), readable: true };
                } catch (error) {
                    if (signal.aborted) return;
                    const cause = error.cause || error;
                    result = { status: error.message === 'httpCheck' ? 'httpCheck' : 'unreachable',
                        blocked: cause.name === 'SecurityError', checkedAt: Date.now(), reason: cause.message };
                }
                if (run !== generation) return;
                if (['unreachable', 'offline', 'httpCheck'].includes(result.status)) logKiwiFailure(row.url, kt(result.status), { reason: result.reason || result.status });
                checks.set(row.url, result); scheduleRender();
            }
        }));
        if (run !== generation) return;
        clearTimeout(renderTimer); renderTimer = null;
        running = false; render(); note('');
        // Wenn ein gespeicherter Ort keine Treffer hat, faellt die Anzeige
        // auf alle Orte zurueck. Auch diese Empfaenger noch pruefen.
        if (rows.some(row => inRegion(row) && !checks.has(row.url))) checkAll();
    }
    async function load() {
        directoryAbort?.abort(); directoryAbort = new AbortController();
        const signal = directoryAbort.signal, run = ++loadGeneration;
        stopChecks(); checks.clear(); blockedOrigins.clear();
        if (!selectedRegion()) { running = false; render(); note(''); return; }
        if (selectedRegion() === 'manual') { directoryInfo = ''; render(); checkAll(); return; }
        directoryInfo = null; $('.kiwi-loading').textContent = kt('loading'); render();
        const update = data => {
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            // Frische Standortdaten ergaenzen auch vor der Kontinentauswahl
            // gespeicherte Quellen, deren alte Metadaten noch kein GPS hatten.
            rows = normalizeKiwiReceivers([...data.receivers, ...saved(), ...manualRows.values()], maxReceivers).map(row => ({ ...row, country: kiwiCountry(row.gps) }));
            countries();
            rows.sort((a, b) => a.name.localeCompare(b.name));
            directoryInfo = data.bundled ? kt('snapshot') + ' ' + new Date(data.date).toLocaleDateString() + '. ' : data.stale ? kt('stale') + ' ' : '';
            render(); checkAll();
        };
        try {
            const data = await loadDirectory({ signal, onUpdate: update });
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            if (data.unavailable) {
                rows = normalizeKiwiReceivers([...rows, ...saved()], maxReceivers).map(row => ({ ...row, country: kiwiCountry(row.gps) }));
                countries();
                directoryInfo = (directoryInfo || '') + kt('directory') + ' '; render(); checkAll();
            }
        } catch (error) { if (!signal.aborted) { $('.kiwi-loading').textContent = kt('directory'); console.warn('[OpenSDR:KiwiSDR]', error); } }
    }
    $('.kiwi-continent').addEventListener('change', () => { country = ''; place = ''; countries(); remember(); $('.kiwi-search').value = ''; load(); });
    $('.kiwi-country').addEventListener('change', () => { country = $('.kiwi-country').value; place = ''; places(); remember(); stopChecks(); render(); checkAll(); });
    $('.kiwi-place').addEventListener('change', () => { place = placeNames.get($('.kiwi-place').value) || ''; remember(); stopChecks(); render(); checkAll(); });
    $('.kiwi-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { render(); }, 250); });
    $('.kiwi-available').addEventListener('change', () => { render(); checkAll(); });
    $('.kiwi-refresh').addEventListener('click', () => { blockedSocket = false; load(); });
    $('.kiwi-manual').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const url = kiwiUrl($('.kiwi-manual input').value);
            if (!normalizeKiwiReceivers([{ url }]).length) throw new Error('invalid');
            if (secure && url.startsWith('http:')) $('.kiwi-available').checked = false;
            directoryAbort?.abort(); loadGeneration++;
            checks.delete(url); blockedOrigins.delete(new URL(url).origin);
            lastManualUrl = url;
            manualRows.set(url, { url, name: new URL(url).host });
            rows = normalizeKiwiReceivers([manualRows.get(url), ...rows], maxReceivers).map(row => ({ ...row, country: kiwiCountry(row.gps) }));
            stopChecks(); country = ''; place = ''; $('.kiwi-continent').value = 'manual'; countries(); remember(); directoryInfo = '';
            $('.kiwi-search').value = url; render(); checkAll();
        } catch { note(kt('invalid')); }
    });
    dialog.addEventListener('close', () => {
        stopChecks(); loadGeneration++; directoryAbort?.abort(); clearTimeout(searchTimer);
        document.removeEventListener('securitypolicyviolation', policyViolation);
        if (help.open) help.close();
    });
    countries();
    return {
        selection,
        reopenAfterReload: Boolean(resume),
        open() {
            if (dialog.open) return;
            document.addEventListener('securitypolicyviolation', policyViolation);
            dialog.showModal(); remember(); $('.kiwi-continent').focus(); load();
        },
        close() { dialog.close(); },
        setSocketBlocked(value) { blockedSocket = value; if (dialog.open) render(); },
        get checking() { return running; }
    };
}
