import { locale, tr } from './i18n.js';

export function initRadioTextHistory(list, { now = Date.now, limit = 100, formatTime = null } = {}) {
    const formatter = new Intl.DateTimeFormat(locale, {
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23', timeZoneName: 'short'
    });
    const timestamp = formatTime || (value => formatter.format(value));
    let pi = '', latest = '', latestId = null;
    const clear = () => {
        pi = ''; latest = ''; latestId = null;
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
            if (!data.textComplete || !text) return;
            const entryId = data.entryId ?? null;
            if (text === latest && entryId === latestId) return;
            if (entryId !== null && entryId === latestId) {
                // Titel und Interpret desselben Musikstuecks ergaenzen,
                // ohne einen zweiten Eintrag oder eine neue Uhrzeit.
                list.children[0].textContent = text;
                latest = text;
                return;
            }
            const item = list.ownerDocument.createElement('li');
            item.textContent = text;
            item.title = timestamp(now());
            if (!latest) list.replaceChildren(item); else list.prepend(item);
            latest = text; latestId = entryId;
            while (list.children.length > limit) list.lastElementChild.remove();
            // Neue Texte stehen oben; aeltere bleiben darunter scrollbar.
            list.scrollTop = 0;
        }
    };
}

export function initRdsView({ current, music, weather, traffic }, options = {}) {
    const views = {
        current: initRadioTextHistory(current, { ...options, limit: 1 }),
        music: initRadioTextHistory(music, options),
        weather: initRadioTextHistory(weather, options),
        traffic: initRadioTextHistory(traffic, options)
    };
    let pi = '', song = null;
    const clear = () => { pi = ''; song = null; Object.values(views).forEach(view => view.clear()); };
    return {
        clear,
        update(data) {
            if (pi !== data.pi) { clear(); pi = data.pi; }
            views.current.update(data);
            const plus = data.rtPlus;
            if (!plus) return;
            if (plus.running && (plus.title || plus.artist)) {
                if (song?.id !== plus.itemId) song = { id: plus.itemId };
                if (plus.title) song.title = plus.title;
                if (plus.artist) song.artist = plus.artist;
                const text = [song.title && tr`Musiktitel: ${song.title}`, song.artist && tr`Interpret: ${song.artist}`].filter(Boolean).join('\n');
                views.music.update({ pi, text, textComplete: true, entryId: song.id });
            }
            for (const field of ['weather', 'traffic']) {
                if (plus[field]) views[field].update({ pi, text: plus[field], textComplete: true });
            }
        }
    };
}
