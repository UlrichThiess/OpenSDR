import { fetchKiwi, kiwiUrl, normalizeKiwiReceivers, kiwiStatus } from './kiwi-directory.js';
import { kt } from './kiwi-i18n.js';

export function initKiwiPicker({ saved, onAdd, report }) {
    const dialog = document.createElement('dialog'); dialog.className = 'kiwi-dialog'; dialog.id = 'kiwi-dialog';
    // Nur statisches Markup; Verzeichnisdaten werden ausschliesslich als Text gesetzt.
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading"><h2></h2><button value="close" type="submit">×</button></form>
        <div class="kiwi-tools"><input type="search" class="kiwi-search"><label><input type="checkbox" class="kiwi-available"> <span></span></label><button type="button" class="kiwi-refresh"></button></div>
        <form class="kiwi-manual"><input type="url" required placeholder="http://kiwisdr.example:8073/"><button type="submit"></button></form>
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
    document.body.append(dialog);
    let rows = [], loadedAt = 0, page = 0, generation = 0, abort, running = false, message = '', searchTimer;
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
        abort?.abort(); abort = new AbortController(); const signal = abort.signal, run = ++generation;
        const queue = currentPage().filter(row => force || !checks.get(row.url)?.checkedAt || Date.now() - checks.get(row.url).checkedAt > 30000);
        running = true; note(message || kt('checking'));
        await Promise.all(Array.from({ length: 3 }, async () => {
            while (queue.length && !signal.aborted) {
                const row = queue.shift(); checks.set(row.url, { status: 'pending' }); render();
                let result;
                try { result = kiwiStatus(await fetchKiwi('status', { url: row.url }, AbortSignal.any([signal, AbortSignal.timeout(10000)]))); }
                catch (error) { if (signal.aborted) return; result = { status: 'unreachable', checkedAt: Date.now() }; if (error.message === 'relay') message = kt('relay'); }
                if (run !== generation) return;
                checks.set(row.url, result); render();
            }
        }));
        if (run === generation) { running = false; note(message || kt('moment')); }
    }
    async function load() {
        const run = ++generation; abort?.abort(); abort = new AbortController(); const signal = abort.signal;
        note(kt('pending'));
        try {
            if (Date.now() - loadedAt > 900000 || !rows.length) {
                const data = await fetchKiwi('directory', {}, AbortSignal.any([signal, AbortSignal.timeout(25000)]));
                if (run !== generation) return;
                rows = normalizeKiwiReceivers([...saved(), ...data.receivers], 4000);
                rows.sort((a, b) => a.name.localeCompare(b.name)); loadedAt = Date.now(); message = data.stale ? kt('stale') : '';
            }
        } catch (error) {
            if (signal.aborted || run !== generation) return;
            message = kt(error.message === 'relay' ? 'relay' : 'directory'); rows = normalizeKiwiReceivers([...saved(), ...rows], 4000);
        }
        if (!dialog.open || run !== generation) return;
        render(); await checkVisible();
    }
    $('.kiwi-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { page = 0; render(); checkVisible(); }, 250); });
    $('.kiwi-available').addEventListener('change', render);
    $('.kiwi-prev').addEventListener('click', () => { page--; render(); checkVisible(); });
    $('.kiwi-next').addEventListener('click', () => { page++; render(); checkVisible(); });
    $('.kiwi-refresh').addEventListener('click', () => { message = ''; if (!rows.length) load(); else checkVisible(true); });
    $('.kiwi-manual').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const url = kiwiUrl($('.kiwi-manual input').value);
            rows = normalizeKiwiReceivers([{ url, name: new URL(url).host }, ...rows], 4000);
            $('.kiwi-search').value = ''; $('.kiwi-available').checked = false; page = 0; message = ''; render(); checkVisible(true);
        } catch { note(kt('invalid')); }
    });
    dialog.addEventListener('close', () => { generation++; abort?.abort(); clearTimeout(searchTimer); running = false; });
    return { open() { if (dialog.open) return; dialog.showModal(); $('.kiwi-search').focus(); load(); }, close() { dialog.close(); }, get checking() { return running; } };
}
