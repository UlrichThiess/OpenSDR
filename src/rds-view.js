import { locale } from './i18n.js';

export function initRadioTextHistory(list, { now = Date.now, limit = 100, formatTime = null } = {}) {
    const formatter = new Intl.DateTimeFormat(locale, {
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23', timeZoneName: 'short'
    });
    const timestamp = formatTime || (value => formatter.format(value));
    let pi = '', latest = '';
    const clear = () => {
        pi = ''; latest = '';
        const empty = list.ownerDocument.createElement('li');
        empty.textContent = '—';
        list.replaceChildren(empty);
        list.scrollTop = 0;
    };
    clear();
    return {
        clear,
        update(data) {
            if (data.pi !== pi) { clear(); pi = data.pi; }
            const text = data.text?.trim();
            if (!data.textComplete || !text || text === latest) return;
            const item = list.ownerDocument.createElement('li');
            item.textContent = text;
            item.title = timestamp(now());
            if (!latest) list.replaceChildren(item); else list.prepend(item);
            latest = text;
            while (list.children.length > limit) list.lastElementChild.remove();
            // Neue Texte stehen oben; aeltere bleiben darunter scrollbar.
            list.scrollTop = 0;
        }
    };
}
