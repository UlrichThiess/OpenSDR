import { kt } from './kiwi-i18n.js';
import { language, t, locale } from './i18n.js';
import { listTypes, combineStations, parseStationFile } from './world-stations.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    import:['Importieren…','Import…','Importer…','Importa…','Importar…','Importeren…','Importuj…','Importar…'],
    remove:['Entfernen','Remove','Retirer','Rimuovi','Quitar','Verwijderen','Usuń','Remover'],
    empty:['Keine Datei','No file','Aucun fichier','Nessun file','Sin archivo','Geen bestand','Brak pliku','Sem ficheiro'],
    invalid:['Keine passenden Einträge','No matching entries','Aucune entrée compatible','Nessuna voce valida','No hay entradas válidas','Geen geldige rijen','Brak pasujących wpisów','Sem entradas válidas'],
    skipped:['übersprungen','skipped','ignorées','ignorate','omitidas','overgeslagen','pominięto','ignoradas'],
    temporary:['Nur für diese Sitzung','For this session only','Pour cette session uniquement','Solo per questa sessione','Solo para esta sesión','Alleen voor deze sessie','Tylko w tej sesji','Só nesta sessão'],
    failed:['Speichern fehlgeschlagen','Save failed','Échec de l’enregistrement','Salvataggio non riuscito','Error al guardar','Opslaan mislukt','Błąd zapisu','Falha ao guardar'],
    note:['Eigene CSV-Dateien bleiben im Browser. Ein neuer Import ersetzt die jeweilige Liste.',
        'CSV files stay in this browser. Importing replaces the corresponding list.',
        'Les fichiers CSV restent dans ce navigateur. Un import remplace la liste correspondante.',
        'I file CSV restano nel browser. Ogni importazione sostituisce la lista corrispondente.',
        'Los CSV quedan en el navegador. La importación sustituye la lista correspondiente.',
        'CSV-bestanden blijven in de browser. Importeren vervangt de betreffende lijst.',
        'Pliki CSV pozostają w przeglądarce. Import zastępuje odpowiednią listę.',
        'Os ficheiros CSV ficam no navegador. A importação substitui a respetiva lista.']
};
const tr = key => labels[key][lang];

// Nur die Originaldatei lokal halten. Die Daten gelangen weder ins Repository
// noch in die Einstellungsdatei oder an die Netzwerkdienste der Weltkarte.
function database() {
    return new Promise((resolve,reject) => {
        const open = indexedDB.open('OpenSDR.stationFiles',1);
        open.onupgradeneeded = () => open.result.createObjectStore('files');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
    });
}
function storeFile(db,kind,value) {
    return new Promise((resolve,reject) => {
        const tx = db.transaction('files',value === undefined ? 'readonly' : 'readwrite');
        const entries = tx.objectStore('files');
        const req = value === undefined ? entries.get(kind) : value === null ? entries.delete(kind) : entries.put(value,kind);
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error);
    });
}

export function stationImports(button, base, update) {
    const lists = new Map(), dialog = document.createElement('dialog');
    const storage = database().catch(() => null);
    dialog.className = 'station-import';
    dialog.id = 'station-import';
    dialog.setAttribute('aria-labelledby','station-import-title');
    dialog.innerHTML = '<form method="dialog" class="kiwi-heading"><h2 id="station-import-title"></h2><button type="submit">×</button></form><p></p>';
    dialog.querySelector('h2').textContent = t('Senderlisten…').replace('…','');
    dialog.querySelector('button').setAttribute('aria-label',kt('close'));
    dialog.querySelector('p').textContent = tr('note');
    document.body.append(dialog);
    dialog.addEventListener('close', () => document.getElementById('settings-button').focus({preventScroll:true}));
    button.addEventListener('click', () => dialog.showModal());
    const refresh = () => update(combineStations(base,lists));
    const restore = Object.entries(listTypes).map(async ([kind,label]) => {
        const row = document.createElement('div');
        row.innerHTML = '<b></b><output></output><button type="button"></button><button type="button"></button><input type="file" accept=".csv,.tsv,.txt" hidden>';
        const [add,remove] = row.querySelectorAll('button'), input = row.querySelector('input'), status = row.querySelector('output');
        row.querySelector('b').textContent = label;
        add.textContent = tr('import');
        remove.textContent = tr('remove');
        for (const action of [add,remove]) action.setAttribute('aria-label',label+' · '+action.textContent);
        dialog.append(row);
        const busy = loading => {
            add.disabled = loading;
            remove.disabled = loading || !lists.has(kind);
        };
        function display(message = '') {
            const item = lists.get(kind);
            status.textContent = [item ? item.records.length.toLocaleString(locale) : tr('empty'),
                item?.skipped && item.skipped+' '+tr('skipped'),message].filter(Boolean).join(' · ');
        }
        busy(true);
        const db = await storage;
        try {
            const csv = db && await storeFile(db,kind);
            if (csv) lists.set(kind,parseStationFile(kind,csv));
            display();
        } catch { display(tr('invalid')); }
        busy(false);
        add.onclick = () => input.click();
        input.onchange = async () => {
            const file = input.files?.[0];
            input.value = '';
            if (!file) return;
            busy(true);
            try {
                const bytes = await file.arrayBuffer();
                let csv;
                try { csv = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
                catch { csv = new TextDecoder('windows-1252').decode(bytes); }
                const item = parseStationFile(kind,csv);
                if (db) {
                    try { await storeFile(db,kind,csv); }
                    catch { display(tr('failed')); return; }
                }
                lists.set(kind,item);
                display(db ? '' : tr('temporary'));
                refresh();
            } catch { display(tr('invalid')); }
            finally { busy(false); }
        };
        remove.onclick = async () => {
            busy(true);
            try {
                if (db) await storeFile(db,kind,null);
                lists.delete(kind);
                display();
                refresh();
            } catch { display(tr('failed')); }
            finally { busy(false); }
        };
    });
    Promise.all(restore).then(() => { if (lists.size) refresh(); });
}
