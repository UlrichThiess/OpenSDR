import { fetchKiwi, kiwiUrl, kiwiEndpoint, logKiwiFailure, loadKiwiDirectory, kiwiDirectories, normalizeKiwiReceivers, kiwiStatus } from './kiwi-directory.js';
import { kt } from './kiwi-i18n.js';
import { kiwiContinents } from './kiwi-continents.js';

export function initKiwiPicker({ saved, onAdd, report, loadDirectory = loadKiwiDirectory }) {
    const dialog = document.createElement('dialog'); dialog.className = 'kiwi-dialog'; dialog.id = 'kiwi-dialog';
    // Nur statisches Markup; Verzeichnisdaten werden ausschliesslich als Text gesetzt.
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading"><h2></h2><button value="close" type="submit">×</button></form>
        <label class="kiwi-region"><span></span><select class="kiwi-continent"></select></label>
        <div class="kiwi-tools"><input type="search" class="kiwi-search"><label><input type="checkbox" class="kiwi-all"> <span></span></label><button type="button" class="kiwi-refresh"></button></div>
        <form class="kiwi-manual"><input type="url" required placeholder="http://kiwisdr.example:8073/"><button type="submit"></button></form>
        <p class="kiwi-directory-sources"></p><p class="kiwi-loading" role="status"></p>
        <p class="kiwi-notice" role="status" aria-live="polite"></p>
        <div class="kiwi-table-scroll"><table><thead><tr><th></th><th></th><th></th><th></th><th>Status</th><th></th></tr></thead><tbody></tbody></table></div>
        <div class="kiwi-pages"><button type="button" class="kiwi-prev">←</button><output></output><button type="button" class="kiwi-next">→</button></div>
        <button type="button" class="kiwi-more"></button><p class="kiwi-footnote"></p>`;
    const $ = selector => dialog.querySelector(selector);
    $('h2').textContent = kt('title'); dialog.setAttribute('aria-label', kt('title'));
    $('.kiwi-heading button').setAttribute('aria-label', kt('close'));
    $('.kiwi-region span').textContent = kt('continent'); $('.kiwi-continent').setAttribute('aria-label', kt('continent'));
    for (const code of ['', ...kiwiContinents, 'manual']) {
        const option = document.createElement('option'); option.value = code;
        option.textContent = kt(code ? 'continent_' + code : 'chooseContinent'); $('.kiwi-continent').append(option);
    }
    $('.kiwi-search').placeholder = kt('search'); $('.kiwi-search').setAttribute('aria-label', kt('search'));
    $('.kiwi-tools span').textContent = kt('allReceivers'); $('.kiwi-refresh').textContent = '↻ ' + kt('refresh');
    $('.kiwi-more').textContent = kt('more');
    $('.kiwi-refresh').setAttribute('aria-label', kt('refresh')); $('.kiwi-refresh').title = kt('reloadHelp');
    $('.kiwi-manual input').setAttribute('aria-label', kt('manual')); $('.kiwi-manual button').textContent = kt('check');
    for (const [i, key] of ['name', 'endpoint', 'range', 'slots'].entries()) dialog.querySelectorAll('th')[i].textContent = kt(key);
    $('.kiwi-footnote').textContent = kt('moment') + ' ' + kt('privacy');
    $('.kiwi-directory-sources').append(kt('sources') + ': ');
    for (const [index, source] of kiwiDirectories.entries()) {
        if (index) $('.kiwi-directory-sources').append(' · ');
        const link = document.createElement('a'); link.href = source.url; link.textContent = source.name; link.target = '_blank'; link.rel = 'noopener noreferrer';
        $('.kiwi-directory-sources').append(link);
    }
    document.body.append(dialog);
    let rows = [], page = 0, generation = 0, loadGeneration = 0, abort, directoryAbort, running = false, message = '', searchTimer, relayMissing = false, directoryInfo = '';
    const checks = new Map(), pageSize = 20;
    let shortlistLimit = pageSize, scanRemaining = 60;
    const manualRows = new Map();
    const shortlist = () => !$('.kiwi-all').checked && !relayMissing;
    const selectedRegion = () => $('.kiwi-continent').value;
    const inRegion = row => selectedRegion() === 'manual' ? manualRows.has(row.url)
        : selectedRegion() && (row.continent || 'unknown') === selectedRegion();
    const note = text => { $('.kiwi-notice').textContent = text; };
    const match = row => {
        const query = $('.kiwi-search').value.toLocaleLowerCase().trim();
        return !query || (row.name + ' ' + row.loc + ' ' + row.url).toLocaleLowerCase().includes(query)
            || kiwiEndpoint(row.url).toLocaleLowerCase().includes(query);
    };
    const reachable = row => !['unreachable', 'offline'].includes(checks.get(row.url)?.status);
    const candidates = () => rows.filter(row => inRegion(row) && reachable(row) && match(row));
    const available = () => candidates().filter(row => checks.get(row.url)?.status === 'available');
    const currentPage = () => candidates().slice(page * pageSize, (page + 1) * pageSize);
    function render() {
        for (const selector of ['.kiwi-tools', '.kiwi-table-scroll', '.kiwi-footnote']) $(selector).hidden = !selectedRegion();
        if (!selectedRegion()) $('.kiwi-loading').textContent = kt('chooseContinent');
        else if (directoryInfo !== null) $('.kiwi-loading').textContent = directoryInfo + (shortlist()
            ? Math.min(shortlistLimit, available().length) + ' ' + kt('available') + ' · '
                + rows.filter(row => inRegion(row) && checks.get(row.url)?.checkedAt).length + ' ' + kt('checked') + ' · ' + rows.filter(inRegion).length + ' ' + kt('inRegion')
            : rows.filter(row => inRegion(row) && reachable(row)).length + ' ' + kt('receivers'));
        const all = candidates(), pages = Math.max(1, Math.ceil(all.length / pageSize));
        page = Math.max(0, Math.min(page, pages - 1));
        $('.kiwi-pages output').textContent = `${page + 1} / ${pages} · ${all.length}`;
        $('.kiwi-prev').disabled = page === 0; $('.kiwi-next').disabled = page + 1 >= pages;
        $('.kiwi-pages').hidden = !selectedRegion() || shortlist(); $('.kiwi-more').hidden = !selectedRegion() || !shortlist();
        $('.kiwi-more').disabled = running || (available().length <= shortlistLimit && all.every(row => checks.get(row.url)?.checkedAt));
        const visible = shortlist() ? available().slice(0, shortlistLimit) : currentPage();
        $('tbody').replaceChildren(...visible.map(row => {
            const result = checks.get(row.url), tr = document.createElement('tr');
            for (const text of [row.name + (row.loc ? '\n' + row.loc : ''), kiwiEndpoint(row.url), `${(row.bands[0] / 1e6).toFixed(2)}–${(row.bands[1] / 1e6).toFixed(2)} MHz`,
                result?.free == null ? '—' : `${result.free} / ${result.max}`, kt(result?.status || 'unchecked')]) {
                const td = document.createElement('td'); td.textContent = text; tr.append(td);
            }
            tr.firstChild.title = row.url;
            const td = document.createElement('td'), add = document.createElement('button'); add.type = 'button'; add.textContent = '+';
            const exists = saved().some(item => item.url === row.url);
            add.disabled = exists || result?.status !== 'available'; add.title = kt(exists ? 'added' : 'add'); add.setAttribute('aria-label', add.title + ': ' + row.name);
            add.addEventListener('click', () => { dialog.close(); Promise.resolve(onAdd(row)).catch(error => report(error.message || String(error), true)); });
            td.append(add); tr.append(td); return tr;
        }));
        if (!visible.length) { const row = document.createElement('tr'), cell = document.createElement('td'); cell.colSpan = 6; cell.textContent = kt(running ? 'pending' : 'empty'); row.append(cell); $('tbody').append(row); }
    }
    async function checkVisible(force = false) {
        if (!dialog.open || !selectedRegion()) return;
        abort?.abort(); abort = new AbortController(); const signal = abort.signal, run = ++generation;
        const attempted = new Set();
        // Kurzauswahl: verfuegbare Empfaenger sammeln, pro Runde hoechstens 60
        // Adressen pruefen. Weitere Pruefungen nur auf ausdruecklichen Klick.
        const next = () => {
            if (shortlist() && (available().length >= shortlistLimit || scanRemaining <= 0)) return;
            return (shortlist() ? candidates() : currentPage()).find(row => !attempted.has(row.url)
                && (force || !checks.get(row.url)?.checkedAt || (!shortlist() && Date.now() - checks.get(row.url).checkedAt > 30000)));
        };
        if (relayMissing) {
            running = false;
            for (const row of currentPage()) checks.set(row.url, { status: 'relayStatus' });
            render(); note(kt('relay')); return;
        }
        running = true; note(message || kt('checking'));
        await Promise.all(Array.from({ length: 3 }, async () => {
            while (!signal.aborted && !relayMissing) {
                const row = next(); if (!row) break;
                if (shortlist()) scanRemaining--;
                attempted.add(row.url); checks.set(row.url, { status: 'pending' }); render();
                let result;
                try { result = kiwiStatus(await fetchKiwi('status', { url: row.url }, AbortSignal.any([signal, AbortSignal.timeout(10000)]))); }
                catch (error) { if (signal.aborted) return; result = { status: 'unreachable', checkedAt: Date.now(), reason: error.detail || error.message }; if (error.message === 'relay') { relayMissing = true; message = kt('relay'); result.status = 'relayStatus'; } }
                if (run !== generation) return;
                if (['unreachable', 'offline'].includes(result.status)) logKiwiFailure(row.url, kt(result.status), { reason: result.reason || result.status });
                checks.set(row.url, result); render();
            }
        }));
        if (run === generation) {
            if (relayMissing) for (const row of currentPage()) checks.set(row.url, { status: 'relayStatus' });
            running = false; render();
            note(message || (shortlist() && available().length < shortlistLimit && candidates().some(row => !checks.get(row.url)?.checkedAt) ? kt('batchLimit') : kt('moment')));
        }
    }
    async function load() {
        directoryAbort?.abort(); directoryAbort = new AbortController();
        const signal = directoryAbort.signal, run = ++loadGeneration;
        abort?.abort(); generation++; checks.clear(); relayMissing = false; message = ''; page = 0; shortlistLimit = pageSize; scanRemaining = 60;
        if (!selectedRegion()) { running = false; render(); note(''); return; }
        if (selectedRegion() === 'manual') { directoryInfo = ''; render(); checkVisible(); return; }
        directoryInfo = null; $('.kiwi-loading').textContent = kt('loading'); render();
        const update = data => {
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            // Frische Standortdaten ergaenzen auch vor der Kontinentauswahl
            // gespeicherte Quellen, deren alte Metadaten noch kein GPS hatten.
            rows = normalizeKiwiReceivers([...data.receivers, ...saved(), ...manualRows.values()], 4000);
            rows.sort((a, b) => a.name.localeCompare(b.name));
            directoryInfo = data.bundled ? kt('snapshot') + ' ' + new Date(data.date).toLocaleDateString() + '. ' : data.stale ? kt('stale') + ' ' : '';
            render(); checkVisible();
        };
        try {
            const data = await loadDirectory({ signal, onUpdate: update });
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            if (data.unavailable) {
                rows = normalizeKiwiReceivers([...rows, ...saved()], 4000);
                directoryInfo = (directoryInfo || '') + kt('directory') + ' '; render(); checkVisible();
            }
        } catch (error) { if (!signal.aborted) { $('.kiwi-loading').textContent = kt('directory'); console.warn('[OpenSDR:KiwiSDR]', error); } }
    }
    $('.kiwi-continent').addEventListener('change', () => { $('.kiwi-search').value = ''; load(); });
    $('.kiwi-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { page = 0; shortlistLimit = pageSize; scanRemaining = 60; render(); checkVisible(); }, 250); });
    $('.kiwi-all').addEventListener('change', () => { page = 0; scanRemaining = 60; render(); checkVisible(); });
    $('.kiwi-more').addEventListener('click', () => { shortlistLimit = Math.min(shortlistLimit, available().length) + pageSize; scanRemaining = 60; checkVisible(); });
    $('.kiwi-prev').addEventListener('click', () => { page--; render(); checkVisible(); });
    $('.kiwi-next').addEventListener('click', () => { page++; render(); checkVisible(); });
    $('.kiwi-refresh').addEventListener('click', load);
    $('.kiwi-manual').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const url = kiwiUrl($('.kiwi-manual input').value);
            directoryAbort?.abort(); loadGeneration++;
            checks.delete(url);
            manualRows.set(url, { url, name: new URL(url).host });
            rows = normalizeKiwiReceivers([manualRows.get(url), ...rows], 4000);
            scanRemaining = 60;
            $('.kiwi-continent').value = 'manual'; directoryInfo = ''; relayMissing = false;
            $('.kiwi-search').value = url; page = 0; message = ''; render(); checkVisible(true);
        } catch { note(kt('invalid')); }
    });
    dialog.addEventListener('close', () => { generation++; loadGeneration++; abort?.abort(); directoryAbort?.abort(); clearTimeout(searchTimer); running = false; });
    return { open() { if (dialog.open) return; $('.kiwi-continent').value = ''; dialog.showModal(); $('.kiwi-continent').focus(); load(); }, close() { dialog.close(); }, get checking() { return running; } };
}
