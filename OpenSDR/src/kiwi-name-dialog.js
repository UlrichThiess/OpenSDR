import { t } from './i18n.js';
import { kt } from './kiwi-i18n.js';
import { kiwiShortName } from './source-menu.js';

export function initKiwiNameDialog() {
    const dialog = document.createElement('dialog'); dialog.id = 'kiwi-name-dialog'; dialog.className = 'favorite-dialog';
    dialog.setAttribute('aria-labelledby', 'kiwi-name-title');
    dialog.innerHTML = `<form method="dialog"><h2 id="kiwi-name-title"></h2>
        <label for="kiwi-name"></label><input id="kiwi-name" type="text" required autocomplete="off">
        <div class="favorite-actions"><button class="button button-primary" type="submit" value="save"></button><button class="button button-quiet" type="submit" value="cancel" formnovalidate></button></div></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form'), name = dialog.querySelector('input');
    dialog.querySelector('label').textContent = kt('shortName');
    dialog.querySelector('[value=save]').textContent = t('Speichern');
    dialog.querySelector('[value=cancel]').textContent = t('Abbrechen');
    let resolve, result = null, focus;
    name.addEventListener('input', () => name.setCustomValidity(''));
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (event.submitter?.value === 'cancel') { dialog.close(); return; }
        const value = name.value.trim().replace(/[\x00-\x1f<>]/g, '');
        const error = !value ? kt('nameRequired') : kiwiShortName(value) !== value ? kt('nameLength') : '';
        name.setCustomValidity(error);
        if (error) { name.reportValidity(); return; }
        result = value; dialog.close();
    });
    dialog.addEventListener('close', () => {
        const complete = resolve; resolve = undefined;
        focus?.focus({ preventScroll: true }); complete?.(result);
    });
    return { open(value, editing = false) {
        if (dialog.open) return Promise.resolve(null);
        result = null; focus = document.activeElement;
        dialog.querySelector('h2').textContent = kt(editing ? 'rename' : 'addName');
        name.value = kiwiShortName(value); name.setCustomValidity('');
        const promise = new Promise(done => { resolve = done; });
        dialog.showModal(); name.focus(); name.select();
        return promise;
    } };
}
