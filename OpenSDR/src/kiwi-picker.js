import { fetchKiwi, kiwiUrl, loadKiwiDirectory, kiwiDirectories, normalizeKiwiReceivers, kiwiStatus } from './kiwi-directory.js';
import { kt } from './kiwi-i18n.js';

export function initKiwiPicker({ saved, onAdd, report }) {
    const dialog = document.createElement('dialog'); dialog.className = 'kiwi-dialog'; dialog.id = 'kiwi-dialog';
    // Nur statisches Markup; Verzeichnisdaten werden ausschliesslich als Text gesetzt.
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading"><h2></h2><button value="close" type="submit">×</button></form>
        <div class="kiwi-tools"><input type="search" class="kiwi-search"><label><input type="checkbox" class="kiwi-available"> <span></span></label><button type="button" class="kiwi-refresh"></button></div>
        <form class="kiwi-manual"><input type="url" required placeholder="http://kiwisdr.example:8073/"><button type="submit"></button></form>
        <p class="kiwi-directory-sources"></p><p class="kiwi-loading" role="status"></p>
        <p class="kiwi-notice" role="status" aria-live="polite"></p>
        <div class="kiwi-table-scroll"><table><thead><tr><th></th><th></th><th></th><th>Status</th><th></th></tr></thead><tbody></tbody></table></div>
        <div class="kiwi-pages"><button type="button" class="kiwi-prev">←</button><output></output><button type="button" class="kiwi-next">→</button></div><p class="kiwi-footnote"></p>`;
    const $ = selector => dialog.querySelector(selector);
    $('h2').textContent = kt('title'); dialog.setAttribute('aria-label', kt('title'));
    $('.kiwi-heading button').setAttribute('aria-label', kt('close'));
    $('.kiwi-search').placeholder = kt('search'); $('.kiwi-search').setAttribute('aria-label', kt('search'));
    $('.kiwi-tools span').textContent = kt('availableOnly'); $('.kiwi-refresh').textContent = kt('refresh');
    $('.kiwi-manual input').setAttribute('aria-label', kt('manual')); $('.kiwi-manual button').textContent = kt('check');
    for (const [i, key] of ['name', 'range', 'slots'].entries()) dialog.querySelectorAll('th')[i].textContent = kt(key);
    $('.kiwi-footnote').textContent = kt('moment') + ' ' + kt('privacy');
    $('.kiwi-directory-sources').append(kt('sources') + ': ');
    for (const [index, source] of kiwiDirectories.entries()) {
        if (index) $('.kiwi-directory-sources').append(' · ');
        const link = document.createElement('a'); link.href = source.url; link.textContent = source.name; link.target = '_blank'; link.rel = 'noopener noreferrer';
        $('.kiwi-directory-sources').append(link);
    }
    document.body.append(dialog);
    let rows = [], page = 0, generation = 0, loadGeneration = 0, abort, directoryAbort, running = false, message = '', searchTimer, relayMissing = false;
    const checks = new Map(), pageSize = 20;
    const note = text => { $('.kiwi-notice').textContent = text; };
    const match = row => (row.name + ' ' + row.loc + ' ' + row.url).toLocaleLowerCase().includes($('.kiwi-search').value.toLocaleLowerCase().trim());
    const candidates = () => rows.filter(match);
    const currentPage = () => candidates().slice(page * pageSize, (page + 1) * pageSize);
    function render() {
        const all = candidates(), pages = Math.max(1, Math.ceil(all.length / pageSize));
        page = Math.max(0, Math.min(page, pages - 1));
        $('.kiwi-pages output').textContent = `${page + 1} / ${pages} · ${all.length}`;
        $('.kiwi-prev').disabled = page === 0; $('.kiwi-next').disabled = page + 1 >= pages;
        const visible = currentPage().filter(row => !$('.kiwi-available').checked || checks.get(row.url)?.status === 'available');
        $('tbody').replaceChildren(...visible.map(row => {
            const result = checks.get(row.url), tr = document.createElement('tr');
            for (const text of [row.name + (row.loc ? '\n' + row.loc : ''), `${(row.bands[0] / 1e6).toFixed(2)}–${(row.bands[1] / 1e6).toFixed(2)} MHz`,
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
        if (!visible.length) { const row = document.createElement('tr'), cell = document.createElement('td'); cell.colSpan = 5; cell.textContent = kt('empty'); row.append(cell); $('tbody').append(row); }
    }
    async function checkVisible(force = false) {
        if (!dialog.open) return;
        abort?.abort(); abort = new AbortController(); const signal = abort.signal, run = ++generation;
        const queue = currentPage().filter(row => force || !checks.get(row.url)?.checkedAt || Date.now() - checks.get(row.url).checkedAt > 30000);
        if (relayMissing) {
            running = false;
            for (const row of currentPage()) checks.set(row.url, { status: 'relayStatus' });
            render(); note(kt('relay')); return;
        }
        running = true; note(message || kt('checking'));
        await Promise.all(Array.from({ length: 3 }, async () => {
            while (queue.length && !signal.aborted && !relayMissing) {
                const row = queue.shift(); checks.set(row.url, { status: 'pending' }); render();
                let result;
                try { result = kiwiStatus(await fetchKiwi('status', { url: row.url }, AbortSignal.any([signal, AbortSignal.timeout(10000)]))); }
                catch (error) { if (signal.aborted) return; result = { status: 'unreachable', checkedAt: Date.now() }; if (error.message === 'relay') { relayMissing = true; message = kt('relay'); result.status = 'relayStatus'; } }
                if (run !== generation) return;
                checks.set(row.url, result); render();
            }
        }));
        if (run === generation) {
            if (relayMissing) for (const row of currentPage()) checks.set(row.url, { status: 'relayStatus' });
            running = false; render(); note(message || kt('moment'));
        }
    }
    async function load() {
        directoryAbort?.abort(); directoryAbort = new AbortController();
        const signal = directoryAbort.signal, run = ++loadGeneration;
        abort?.abort(); generation++; checks.clear(); relayMissing = false; message = ''; page = 0;
        $('.kiwi-available').checked = false;
        $('.kiwi-loading').textContent = kt('loading'); render();
        const update = data => {
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            rows = normalizeKiwiReceivers([...saved(), ...data.receivers], 4000);
            rows.sort((a, b) => a.name.localeCompare(b.name));
            $('.kiwi-loading').textContent = (data.bundled ? kt('snapshot') + ' ' + new Date(data.date).toLocaleDateString() + '. ' : data.stale ? kt('stale') + ' ' : '') + rows.length + ' ' + kt('receivers');
            render(); checkVisible();
        };
        try {
            const data = await loadKiwiDirectory({ signal, onUpdate: update });
            if (!dialog.open || signal.aborted || run !== loadGeneration) return;
            if (data.unavailable) {
                rows = normalizeKiwiReceivers([...saved(), ...rows], 4000);
                $('.kiwi-loading').textContent += ' ' + kt('directory'); render(); checkVisible();
            }
        } catch (error) { if (!signal.aborted) { $('.kiwi-loading').textContent = kt('directory'); console.warn('[OpenSDR:KiwiSDR]', error); } }
    }
    $('.kiwi-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { page = 0; render(); checkVisible(); }, 250); });
    $('.kiwi-available').addEventListener('change', render);
    $('.kiwi-prev').addEventListener('click', () => { page--; render(); checkVisible(); });
    $('.kiwi-next').addEventListener('click', () => { page++; render(); checkVisible(); });
    $('.kiwi-refresh').addEventListener('click', load);
    $('.kiwi-manual').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const url = kiwiUrl($('.kiwi-manual input').value);
            rows = normalizeKiwiReceivers([{ url, name: new URL(url).host }, ...rows], 4000);
            $('.kiwi-search').value = ''; $('.kiwi-available').checked = false; page = 0; message = ''; render(); checkVisible(true);
        } catch { note(kt('invalid')); }
    });
    dialog.addEventListener('close', () => { generation++; loadGeneration++; abort?.abort(); directoryAbort?.abort(); clearTimeout(searchTimer); running = false; });
    return { open() { if (dialog.open) return; dialog.showModal(); $('.kiwi-search').focus(); load(); }, close() { dialog.close(); }, get checking() { return running; } };
}
