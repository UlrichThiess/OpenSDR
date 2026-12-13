import { fetchKiwi, kiwiUrl, kiwiEndpoint, logKiwiFailure, loadKiwiDirectory, kiwiDirectories, normalizeKiwiReceivers, kiwiStatus } from './kiwi-directory.js';
import { kt } from './kiwi-i18n.js';
import { kiwiContinents } from './kiwi-continents.js';
import { kiwiCountry, browserKiwiSelection, normalizeKiwiSelection } from './kiwi-countries.js';
import { language } from './i18n.js';

export function initKiwiPicker({ saved, onAdd, report, loadDirectory = loadKiwiDirectory, initialSelection, onSelectionChange = () => {}, languages }) {
    const dialog = document.createElement('dialog'); dialog.className = 'kiwi-dialog'; dialog.id = 'kiwi-dialog';
    // Nur statisches Markup; Verzeichnisdaten werden ausschliesslich als Text gesetzt.
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading"><h2></h2><button value="close" type="submit">×</button></form>
        <div class="kiwi-region"><label class="kiwi-continent-label"><span></span><select class="kiwi-continent"></select></label>
            <label class="kiwi-country-label"><span></span><select class="kiwi-country"></select></label><output class="kiwi-count" aria-live="polite"></output></div>
        <div class="kiwi-tools"><input type="search" class="kiwi-search"><label><input type="checkbox" class="kiwi-all"> <span></span></label><button type="button" class="kiwi-refresh"></button></div>
        <form class="kiwi-manual"><input type="url" required placeholder="http://kiwisdr.example:8073/"><button type="submit"></button></form>
        <p class="kiwi-loading" role="status"></p>
        <p class="kiwi-notice" role="status" aria-live="polite"></p>
        <div class="kiwi-table-scroll"><table><thead><tr><th></th><th></th><th></th><th></th><th>Status</th><th></th></tr></thead><tbody></tbody></table></div>
        <div class="kiwi-pages"><button type="button" class="kiwi-prev">←</button><output></output><button type="button" class="kiwi-next">→</button></div>
        <p class="kiwi-directory-sources"></p>`;
    const $ = selector => dialog.querySelector(selector);
    $('h2').textContent = kt('title'); dialog.setAttribute('aria-label', kt('title'));
    $('.kiwi-heading button').setAttribute('aria-label', kt('close'));
    $('.kiwi-continent-label span').textContent = kt('continent');
    $('.kiwi-country-label span').textContent = kt('country'); $('.kiwi-country').setAttribute('aria-label', kt('country')); $('.kiwi-continent').setAttribute('aria-label', kt('continent'));
    for (const code of ['', ...kiwiContinents, 'manual']) {
        const option = document.createElement('option'); option.value = code;
        option.textContent = kt(code ? 'continent_' + code : 'chooseContinent'); $('.kiwi-continent').append(option);
    }
    $('.kiwi-search').placeholder = kt('search'); $('.kiwi-search').setAttribute('aria-label', kt('search'));
    $('.kiwi-tools span').textContent = kt('allReceivers'); $('.kiwi-refresh').textContent = '↻ ' + kt('refresh');
    $('.kiwi-refresh').setAttribute('aria-label', kt('refresh')); $('.kiwi-refresh').title = kt('reloadHelp');
    $('.kiwi-manual input').setAttribute('aria-label', kt('manual')); $('.kiwi-manual button').textContent = kt('check');
    for (const [i, key] of ['name', 'endpoint', 'range', 'slots'].entries()) dialog.querySelectorAll('th')[i].textContent = kt(key);
    $('.kiwi-directory-sources').append(kt('sources') + ': ');
    for (const [index, source] of kiwiDirectories.entries()) {
        if (index) $('.kiwi-directory-sources').append(' · ');
        const link = document.createElement('a'); link.href = source.url; link.textContent = source.name; link.target = '_blank'; link.rel = 'noopener noreferrer';
        $('.kiwi-directory-sources').append(link);
    }
    document.body.append(dialog);
    let rows = [], page = 0, generation = 0, loadGeneration = 0, abort, directoryAbort, running = false, message = '', searchTimer, relayMissing = false, directoryInfo = '';
    const checks = new Map(), pageSize = 20;
    const manualRows = new Map();
    const initial = normalizeKiwiSelection(initialSelection) || browserKiwiSelection(languages);
    $('.kiwi-continent').value = initial.continent;
    let country = initial.country;
    const names = new Intl.DisplayNames([language], { type: 'region' });
    const selection = () => ({ continent: selectedRegion(), country });
    const remember = () => onSelectionChange(selection());
    const shortlist = () => !$('.kiwi-all').checked && !relayMissing;
    const selectedRegion = () => $('.kiwi-continent').value;
    const inContinent = row => selectedRegion() === 'manual' ? manualRows.has(row.url)
        : selectedRegion() && (row.continent || 'unknown') === selectedRegion();
    const inRegion = row => inContinent(row) && (!country || row.country === country);
    function countries() {
        const codes = [...new Set(rows.filter(inContinent).map(row => row.country))];
        if (country && !codes.includes(country)) codes.push(country);
        const label = code => code === 'unknown' ? kt('continent_unknown') : names.of(code);
        codes.sort((a, b) => label(a).localeCompare(label(b), language));
        $('.kiwi-country').replaceChildren(...['', ...codes].map(code => {
            const option = document.createElement('option'); option.value = code; option.textContent = code ? label(code) : kt('all'); return option;
        }));
        $('.kiwi-country').value = country; $('.kiwi-country').disabled = !selectedRegion() || selectedRegion() === 'manual';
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
    const currentPage = () => pool().slice(page * pageSize, (page + 1) * pageSize);
    function render() {
        for (const selector of ['.kiwi-tools', '.kiwi-table-scroll']) $(selector).hidden = !selectedRegion();
        $('.kiwi-loading').textContent = !selectedRegion() ? kt('chooseContinent') : directoryInfo === null ? kt('loading') : directoryInfo;
        const scope = rows.filter(inRegion);
        $('.kiwi-count').textContent = selectedRegion() ? scope.filter(row => checks.get(row.url)?.status === 'available').length + ' ' + kt('available') + ' · '
            + scope.filter(row => checks.get(row.url)?.checkedAt).length + ' ' + kt('checked') + ' · ' + scope.length + ' ' + kt('inRegion') : '';
        const all = pool(), pages = Math.max(1, Math.ceil(all.length / pageSize));
        page = Math.max(0, Math.min(page, pages - 1));
        $('.kiwi-pages output').textContent = `${page + 1} / ${pages} · ${all.length}`;
        $('.kiwi-prev').disabled = page === 0; $('.kiwi-next').disabled = page + 1 >= pages;
        $('.kiwi-pages').hidden = !selectedRegion() || pages <= 1;
        const visible = currentPage();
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
    function stopChecks() {
        generation++; abort?.abort(); running = false;
        for (const [url, result] of checks) if (result.status === 'pending') checks.delete(url);
    }
    async function checkAll() {
        if (!dialog.open || !selectedRegion() || running) return;
        if (relayMissing) { render(); note(kt('relay')); return; }
        abort = new AbortController(); const signal = abort.signal, run = ++generation;
        const attempted = new Set();
        const next = () => rows.find(row => inRegion(row) && !attempted.has(row.url) && !checks.get(row.url)?.checkedAt);
        running = true; note(message || kt('checking'));
        // Alle Empfaenger der geografischen Auswahl pruefen; Seiten und Textsuche
        // beeinflussen nur die Anzeige. Schliessen/Regionswechsel bricht sofort ab.
        await Promise.all(Array.from({ length: 3 }, async () => {
            while (!signal.aborted && !relayMissing) {
                const row = next(); if (!row) break;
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
            if (relayMissing) for (const row of rows.filter(inRegion)) checks.set(row.url, { status: 'relayStatus' });
            running = false; render(); note(message);
        }
    }
    async function load() {
        directoryAbort?.abort(); directoryAbort = new AbortController();
        const signal = directoryAbort.signal, run = ++loadGeneration;
        stopChecks(); checks.clear(); relayMissing = false; message = ''; page = 0;
        if (!selectedRegion()) { running = false; render(); note(''); return; }
        if (selectedRegion() === 'manual') { directoryInfo = ''; render(); checkAll(); return; }
        directoryInfo = null; $('.kiwi-loading').textContent = kt('loading'); render();
        const update = data => {
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            // Frische Standortdaten ergaenzen auch vor der Kontinentauswahl
            // gespeicherte Quellen, deren alte Metadaten noch kein GPS hatten.
            rows = normalizeKiwiReceivers([...data.receivers, ...saved(), ...manualRows.values()], 4000).map(row => ({ ...row, country: kiwiCountry(row.gps) }));
            countries();
            rows.sort((a, b) => a.name.localeCompare(b.name));
            directoryInfo = data.bundled ? kt('snapshot') + ' ' + new Date(data.date).toLocaleDateString() + '. ' : data.stale ? kt('stale') + ' ' : '';
            render(); checkAll();
        };
        try {
            const data = await loadDirectory({ signal, onUpdate: update });
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            if (data.unavailable) {
                rows = normalizeKiwiReceivers([...rows, ...saved()], 4000).map(row => ({ ...row, country: kiwiCountry(row.gps) }));
                countries();
                directoryInfo = (directoryInfo || '') + kt('directory') + ' '; render(); checkAll();
            }
        } catch (error) { if (!signal.aborted) { $('.kiwi-loading').textContent = kt('directory'); console.warn('[OpenSDR:KiwiSDR]', error); } }
    }
    $('.kiwi-continent').addEventListener('change', () => { country = ''; countries(); remember(); $('.kiwi-search').value = ''; load(); });
    $('.kiwi-country').addEventListener('change', () => { country = $('.kiwi-country').value; remember(); page = 0; stopChecks(); render(); checkAll(); });
    $('.kiwi-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { page = 0; render(); }, 250); });
    $('.kiwi-all').addEventListener('change', () => { page = 0; render(); });
    $('.kiwi-prev').addEventListener('click', () => { page--; render(); });
    $('.kiwi-next').addEventListener('click', () => { page++; render(); });
    $('.kiwi-refresh').addEventListener('click', load);
    $('.kiwi-manual').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const url = kiwiUrl($('.kiwi-manual input').value);
            directoryAbort?.abort(); loadGeneration++;
            checks.delete(url);
            manualRows.set(url, { url, name: new URL(url).host });
            rows = normalizeKiwiReceivers([manualRows.get(url), ...rows], 4000).map(row => ({ ...row, country: kiwiCountry(row.gps) }));
            stopChecks(); country = ''; $('.kiwi-continent').value = 'manual'; countries(); remember(); directoryInfo = ''; relayMissing = false;
            $('.kiwi-search').value = url; page = 0; message = ''; render(); checkAll();
        } catch { note(kt('invalid')); }
    });
    dialog.addEventListener('close', () => { generation++; loadGeneration++; abort?.abort(); directoryAbort?.abort(); clearTimeout(searchTimer); running = false; });
    countries();
    return { selection, open() { if (dialog.open) return; dialog.showModal(); remember(); $('.kiwi-continent').focus(); load(); }, close() { dialog.close(); }, get checking() { return running; } };
}
